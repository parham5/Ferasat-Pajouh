#!/usr/bin/env node
/**
 * Logical data backup for Ferasat Pajouh.
 * Reads every public application table as JSON and writes one private backup file.
 * The schema itself is versioned by prisma/migrations; restore applies migrations first.
 *
 * Usage: node --env-file=.env scripts/db-backup.mjs [--output backups/file.json]
 */
import fs from "node:fs";
import path from "node:path";
import {
  BACKUP_FORMAT,
  connect,
  databaseName,
  listApplicationTables,
  readMigrations,
  readTableRows,
  requireDatabaseUrl,
} from "./db-backup-lib.mjs";

const databaseUrl = requireDatabaseUrl();
const dbName = databaseName(databaseUrl);
const outputIndex = process.argv.indexOf("--output");
const outputArg =
  outputIndex >= 0 && process.argv[outputIndex + 1]
    ? process.argv[outputIndex + 1]
    : path.join("backups", `${dbName}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);

const outputPath = path.resolve(outputArg);
fs.mkdirSync(path.dirname(outputPath), { recursive: true, mode: 0o700 });

const client = connect(databaseUrl);
let backup;
try {
  await client.connect();
  const tables = await listApplicationTables(client);
  const migrations = await readMigrations(client);
  const data = {
    format: BACKUP_FORMAT,
    createdAt: new Date().toISOString(),
    database: dbName,
    migrations,
    tables: {},
  };
  for (const table of tables) {
    data.tables[table] = await readTableRows(client, table);
  }
  backup = data;
} finally {
  await client.end().catch(() => {});
}

const temporaryPath = `${outputPath}.tmp`;
fs.writeFileSync(temporaryPath, JSON.stringify(backup), { mode: 0o600 });
fs.renameSync(temporaryPath, outputPath);

const rowCount = Object.values(backup.tables).reduce((sum, rows) => sum + rows.length, 0);
console.log(`Backup written: ${outputPath}`);
console.log(`Database: ${backup.database} · tables: ${Object.keys(backup.tables).length} · rows: ${rowCount} · migrations: ${backup.migrations.length}`);
console.log("This file contains personal and security data. Store it encrypted and restrict access.");
