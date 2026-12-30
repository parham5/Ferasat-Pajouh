#!/usr/bin/env node
/**
 * Verifies the backup/restore procedure end to end on isolated disposable databases only.
 * Creates two unique fp_check_* databases, migrates and seeds the source, backs it up,
 * restores into the empty target, compares every table row count and content digest, then
 * drops only the two databases it created.
 *
 * Usage: node --env-file=.env scripts/db-verify-backup.mjs
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  connect,
  listApplicationTables,
  quoteIdent,
  readMigrations,
  requireDatabaseUrl,
  tableDigest,
  withDatabase,
} from "./db-backup-lib.mjs";

const baseUrl = requireDatabaseUrl();
if (!["localhost","127.0.0.1","[::1]"].includes(new URL(baseUrl).hostname)) throw new Error("Run the verification drill on loopback only.");
process.env.RESTORE_ALLOW_OVERWRITE="no";
const keep=process.argv.includes("--keep");
const suffix = randomBytes(5).toString("hex");
const sourceName = `fp_check_bk_src_${suffix}`;
const targetName = `fp_check_bk_dst_${suffix}`;
const sourceUrl = withDatabase(baseUrl, sourceName);
const targetUrl = withDatabase(baseUrl, targetName);
const backupFile = path.resolve("cache", `verify-backup-${suffix}.json`);
const uploadsDir = path.resolve("cache", `verify-backup-uploads-${suffix}`);
fs.mkdirSync(path.dirname(backupFile), { recursive: true });

const admin = connect(withDatabase(baseUrl, "postgres"));
let sourceClient;
let targetClient;
let createdSource = false;
let createdTarget = false;

function runNode(args, env) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0) throw new Error(`Command failed (${result.status}): node ${args.join(" ")}`);
}

async function dropDatabase(name) {
  await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()", [name]);
  await admin.query(`DROP DATABASE IF EXISTS ${quoteIdent(name)}`);
}

try {
  await admin.connect();
  await admin.query(`CREATE DATABASE ${quoteIdent(sourceName)}`);
  createdSource = true;
  await admin.query(`CREATE DATABASE ${quoteIdent(targetName)}`);
  createdTarget = true;

  console.log(`Verifying backup/restore on isolated databases ${sourceName} -> ${targetName}`);
  runNode(["node_modules/prisma/build/index.js", "migrate", "deploy"], { DATABASE_URL: sourceUrl });
  runNode(["--import", "tsx", "scripts/seed.ts"], { DATABASE_URL: sourceUrl, UPLOAD_DIR: uploadsDir,
    SEED_ADMIN_PASSWORD: randomBytes(24).toString("hex")+"A1", SEED_TEACHER_PASSWORD: randomBytes(24).toString("hex")+"T1", SEED_STUDENT_PASSWORD: randomBytes(24).toString("hex")+"S1" });
  runNode(["node_modules/prisma/build/index.js", "migrate", "deploy"], { DATABASE_URL: targetUrl });
  runNode(["scripts/db-backup.mjs", "--output", backupFile], { DATABASE_URL: sourceUrl });
  runNode(["scripts/db-restore.mjs", backupFile], { DATABASE_URL: targetUrl, CONFIRM_RESTORE_DB: targetName });

  sourceClient = connect(sourceUrl);
  targetClient = connect(targetUrl);
  await sourceClient.connect();
  await targetClient.connect();

  const sourceTables = await listApplicationTables(sourceClient);
  const targetTables = await listApplicationTables(targetClient);
  if (JSON.stringify(sourceTables) !== JSON.stringify(targetTables)) {
    throw new Error("Restored table list does not match source table list.");
  }
  const sourceMigrations = await readMigrations(sourceClient);
  const targetMigrations = await readMigrations(targetClient);
  if (JSON.stringify(sourceMigrations) !== JSON.stringify(targetMigrations)) {
    throw new Error("Restored migration history does not match source migration history.");
  }

  let totalRows = 0;
  for (const table of sourceTables) {
    const source = await tableDigest(sourceClient, table);
    const target = await tableDigest(targetClient, table);
    if (source.count !== target.count || source.digest !== target.digest) {
      throw new Error(`Mismatch for table ${table}: source ${source.count}/${source.digest}, target ${target.count}/${target.digest}`);
    }
    totalRows += source.count;
  }
  console.log(`Backup verification passed: ${sourceTables.length} tables, ${totalRows} rows, ${sourceMigrations.length} migrations matched exactly.`);
  const triggers = await targetClient.query("SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('fp_inbox_insert','fp_end_device')");
  if(triggers.rowCount!==2) throw new Error("Restored database lacks notification lifecycle triggers.");
  // Extra safety: restoring into a non-empty target without overwrite must fail.
  const blocked = spawnSync(process.execPath, ["scripts/db-restore.mjs", backupFile], {
    stdio: "pipe",
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: targetUrl, CONFIRM_RESTORE_DB: targetName },
  });
  if (blocked.status === 0) throw new Error("Restore unexpectedly overwrote a non-empty database without RESTORE_ALLOW_OVERWRITE=yes.");
  console.log("Non-empty target refusal check passed.");
} finally {
  await sourceClient?.end().catch(() => {});
  await targetClient?.end().catch(() => {});
  if (!keep && createdSource) await dropDatabase(sourceName).catch((error) => console.error(`Cleanup failed for ${sourceName}:`, error.message));
  if (!keep && createdTarget) await dropDatabase(targetName).catch((error) => console.error(`Cleanup failed for ${targetName}:`, error.message));
  await admin.end().catch(() => {});
  if (!keep) fs.rmSync(backupFile, { force: true });
  if (!keep) fs.rmSync(uploadsDir, { recursive: true, force: true });
}
