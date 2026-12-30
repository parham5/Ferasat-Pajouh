#!/usr/bin/env node
/**
 * Restores a logical backup into a migrated, empty target database.
 * Safety: requires CONFIRM_RESTORE_DB=<database name>. Refuses non-empty targets unless
 * RESTORE_ALLOW_OVERWRITE=yes. Refuses the default demo database ferasat_pajouh unless
 * ALLOW_DEMO_DATABASE_RESTORE=yes. Apply reviewed migrations to the target first.
 *
 * Usage: CONFIRM_RESTORE_DB=<db> node --env-file=.env scripts/db-restore.mjs <backup.json>
 */
import fs from "node:fs";
import path from "node:path";
import {
  BACKUP_FORMAT,
  connect,
  databaseName,
  foreignKeyOrder,
  listApplicationTables,
  quoteIdent,
  requireDatabaseUrl,
} from "./db-backup-lib.mjs";

const fileArg = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!fileArg) throw new Error("Usage: node scripts/db-restore.mjs <backup.json>");
const backupPath = path.resolve(fileArg);
if (!fs.existsSync(backupPath)) throw new Error(`Backup file not found: ${backupPath}`);

const databaseUrl = requireDatabaseUrl();
const dbName = databaseName(databaseUrl);
if (process.env.CONFIRM_RESTORE_DB !== dbName) {
  throw new Error(`Refusing restore. Set CONFIRM_RESTORE_DB=${dbName} to confirm the target database.`);
}
if (dbName === "ferasat_pajouh" && process.env.ALLOW_DEMO_DATABASE_RESTORE !== "yes") {
  throw new Error("Refusing to overwrite the default demo database ferasat_pajouh. Use an isolated database or set ALLOW_DEMO_DATABASE_RESTORE=yes.");
}

const backup = JSON.parse(fs.readFileSync(backupPath, "utf8"));
if (!backup || backup.format !== BACKUP_FORMAT || typeof backup.tables !== "object" || backup.tables === null) {
  throw new Error(`Unsupported backup file format. Expected ${BACKUP_FORMAT}.`);
}

const client = connect(databaseUrl);
let totalRows = 0;
try {
  await client.connect();
  const targetTables = await listApplicationTables(client);
  const backupTables = Object.keys(backup.tables).sort();
  if (JSON.stringify(targetTables) !== JSON.stringify(backupTables)) {
    throw new Error(
      `Schema mismatch. Apply reviewed migrations to the target first. Missing in target: ${backupTables.filter((t) => !targetTables.includes(t)).join(", ") || "none"}; extra in target: ${targetTables.filter((t) => !backupTables.includes(t)).join(", ") || "none"}.`,
    );
  }

  const existingRows = [];
  for (const table of targetTables) {
    const result = await client.query(`SELECT count(*)::int AS count FROM ${quoteIdent(table)}`);
    if (result.rows[0].count > 0) existingRows.push(`${table}=${result.rows[0].count}`);
  }
  if (existingRows.length > 0 && process.env.RESTORE_ALLOW_OVERWRITE !== "yes") {
    throw new Error(`Target database is not empty (${existingRows.slice(0, 5).join(", ")}). Set RESTORE_ALLOW_OVERWRITE=yes to replace its data.`);
  }

  const { ordered, cyclic } = await foreignKeyOrder(client, targetTables);
  await client.query("BEGIN");
  try {
    if (existingRows.length > 0) {
      await client.query(`TRUNCATE TABLE ${targetTables.map(quoteIdent).join(", ")} RESTART IDENTITY CASCADE`);
    }
    if (cyclic) await client.query("SET LOCAL session_replication_role = replica");

    for (const table of ordered) {
      const rows = backup.tables[table];
      if (!Array.isArray(rows)) throw new Error(`Invalid rows for table ${table}.`);
      totalRows += rows.length;
      const chunkSize = 500;
      for (let offset = 0; offset < rows.length; offset += chunkSize) {
        const chunk = rows.slice(offset, offset + chunkSize);
        await client.query(
          `INSERT INTO ${quoteIdent(table)} SELECT * FROM json_populate_recordset(NULL::${quoteIdent(table)}, $1::json)`,
          [JSON.stringify(chunk)],
        );
      }
    }

    for (const table of targetTables) {
      const expected = backup.tables[table].length;
      const actual = (await client.query(`SELECT count(*)::int AS count FROM ${quoteIdent(table)}`)).rows[0].count;
      if (actual !== expected) throw new Error(`Row count mismatch after restore for ${table}: expected ${expected}, got ${actual}.`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
  console.log(`Restore complete: ${backupPath}`);
  console.log(`Target database: ${dbName} · tables: ${targetTables.length} · rows: ${totalRows} · overwritten: ${existingRows.length > 0 ? "yes" : "no"}`);
  if (cyclic) console.log("Note: foreign-key cycle required session_replication_role=replica during restore.");
} finally {
  await client.end().catch(() => {});
}
