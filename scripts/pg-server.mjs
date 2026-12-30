#!/usr/bin/env node
/**
 * Local PostgreSQL lifecycle for Ferasat Pajouh (Windows-friendly, zero paid services).
 * The PostgreSQL binaries ship with the open-source `embedded-postgres` npm package.
 * They are copied to an ASCII-only local runtime directory because PostgreSQL tools
 * on Windows cannot execute from paths containing non-ASCII characters.
 *
 * Commands: start | stop | status | reset | psql
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";

if (fs.existsSync(".env") && !process.env.FERASAT_PGPASSWORD) process.loadEnvFile();
const ROOT = process.cwd();
const PORT = Number(process.env.FERASAT_PGPORT || 54329);
const DB_NAME = process.env.FERASAT_PGDB || "ferasat_pajouh";
const USER = "postgres";
const PASSWORD = process.env.FERASAT_PGPASSWORD;
if (!PASSWORD) throw new Error("Set FERASAT_PGPASSWORD in .env");
const BASE = process.env.FERASAT_PGHOME || path.join(process.env.LOCALAPPDATA || os.homedir(), "FerasatPajouh");
const BIN = path.join(BASE, "pg", "bin");
const DATA = process.env.FERASAT_PGDATA || path.join(BASE, "pgdata");
const LOGS = path.join(BASE, "logs");
const SOURCE = path.join(ROOT, "node_modules", "@embedded-postgres", "windows-x64", "native");
const RUNTIME = path.join(BASE, "pg");
const MARKER = path.join(RUNTIME, ".ferasat-pg-version");
const VERSION = "19.0.0-beta.20";

const exe = (name) => path.join(BIN, process.platform === "win32" ? `${name}.exe` : name);

function log(message) {
  console.log(`[pg] ${message}`);
}

function ensureBinaries() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error("PostgreSQL binaries not found. Run `npm install` first.");
  }
  if (fs.existsSync(MARKER) && fs.readFileSync(MARKER, "utf8").trim() === VERSION) return;
  log("Copying local PostgreSQL binaries to " + BIN);
  fs.mkdirSync(RUNTIME, { recursive: true });
  const copyTree = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      const src = path.join(from, entry.name);
      const dst = path.join(to, entry.name);
      if (entry.isDirectory()) copyTree(src, dst);
      else if (entry.isFile() && !entry.name.startsWith("pg-symlinks")) fs.copyFileSync(src, dst);
    }
  };
  for (const folder of ["bin", "lib", "share"]) copyTree(path.join(SOURCE, folder), path.join(RUNTIME, folder));
  fs.writeFileSync(MARKER, VERSION);
}

function run(name, args, options = {}) {
  const result = spawnSync(exe(name), args, {
    encoding: "utf8",
    env: { ...process.env, PGPASSWORD: PASSWORD, LC_MESSAGES: "C", ...options.env },
    ...options,
  });
  return result;
}

function isRunning() {
  if (!fs.existsSync(path.join(DATA, "PG_VERSION"))) return false;
  const r = run("pg_ctl", ["-D", DATA, "status"]);
  return r.status === 0;
}

function ensureInitialised() {
  fs.mkdirSync(LOGS, { recursive: true });
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  if (fs.existsSync(path.join(DATA, "PG_VERSION"))) return false;
  log("Initialising PostgreSQL cluster at " + DATA);
  const pwfile = path.join(BASE, "pg-password.tmp");
  fs.writeFileSync(pwfile, PASSWORD + "\n", { mode: 0o600 });
  try {
    const result = run("initdb", [
      `--pgdata=${DATA}`,
      `--username=${USER}`,
      `--pwfile=${pwfile}`,
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      "--locale=C",
    ]);
    if (result.status !== 0) {
      throw new Error(`initdb failed: ${result.stderr || result.stdout}`);
    }
  } finally {
    fs.rmSync(pwfile, { force: true });
  }
  return true;
}

async function ensureDatabase() {
  const client = new pg.Client({ host: "127.0.0.1", port: PORT, user: USER, password: PASSWORD, database: "postgres" });
  await client.connect();
  try {
    const check = await client.query("SELECT 1 FROM pg_database WHERE datname=$1", [DB_NAME]);
    if (check.rowCount === 0) {
      log(`Creating database ${DB_NAME}`);
      await client.query(`CREATE DATABASE "${DB_NAME.replaceAll('"', '""')}"`);
    }
  } finally {
    await client.end();
  }
}

async function start() {
  ensureBinaries();
  const fresh = ensureInitialised();
  if (isRunning()) {
    log(`Already running on port ${PORT}.`);
    await ensureDatabase();
    return;
  }
  // Remove a stale pid file left by a hard shutdown, but only when the server is not running.
  fs.rmSync(path.join(DATA, "postmaster.pid"), { force: true });
  log(`Starting PostgreSQL on 127.0.0.1:${PORT}`);
  const logFile = path.join(LOGS, "postgres.log");
  // stdio must not be piped here: the background postgres process inherits the handles,
  // which would keep Node waiting for EOF long after pg_ctl itself has exited.
  const result = run("pg_ctl", ["-D", DATA, "-l", logFile, "-o", `-p ${PORT} -h 127.0.0.1`, "-w", "start"], { stdio: "ignore" });
  if (result.status !== 0) {
    const tail = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8").split(/\r?\n/).slice(-12).join("\n") : "";
    throw new Error(`PostgreSQL failed to start.\n${result.stderr}\n${tail}`);
  }
  await ensureDatabase();
  log(fresh ? "PostgreSQL cluster created and ready." : "PostgreSQL is ready.");
}

function stop() {
  ensureBinaries();
  if (!isRunning()) {
    log("Not running.");
    return;
  }
  log("Stopping PostgreSQL (fast shutdown)");
  const result = run("pg_ctl", ["-D", DATA, "-m", "fast", "-w", "stop"]);
  if (result.status !== 0) throw new Error(`pg_ctl stop failed: ${result.stderr || result.stdout}`);
}

function status() {
  ensureBinaries();
  const running = isRunning();
  console.log(JSON.stringify({ running, port: PORT, database: DB_NAME, dataDir: DATA }));
  process.exitCode = running ? 0 : 1;
}

async function reset() {
  if (process.env.CONFIRM_RESET_PGDATA !== path.resolve(DATA) || path.resolve(DATA) !== path.resolve(BASE,"pgdata")) throw new Error("Reset requires CONFIRM_RESET_PGDATA matching the default local cluster path.");
  stop();
  log("Removing local cluster (demo data only).");
  fs.rmSync(DATA, { recursive: true, force: true });
  await start();
}

const command = process.argv[2] || "status";
try {
  if (command === "start") await start();
  else if (command === "stop") stop();
  else if (command === "status") status();
  else if (command === "reset") await reset();
  else {
    console.error("Usage: node scripts/pg-server.mjs start|stop|status|reset");
    process.exitCode = 2;
  }
} catch (error) {
  console.error("[pg] " + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
