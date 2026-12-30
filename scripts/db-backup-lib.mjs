import fs from "node:fs";
import pg from "pg";

export const BACKUP_FORMAT = "ferasat-logical-backup-v1";
export const EXCLUDED_TABLES = new Set(["_prisma_migrations"]);

/** Loads .env only when DATABASE_URL is not already set (Node 24 process.loadEnvFile). */
export function loadLocalEnv() {
  if (!process.env.DATABASE_URL && fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(".env");
  }
}

export function requireDatabaseUrl() {
  loadLocalEnv();
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not set. Use --env-file=.env or set the variable.");
  return value;
}

export function databaseName(databaseUrl) {
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ""));
  if (!name) throw new Error("DATABASE_URL has no database name.");
  return name;
}

/** node-postgres ignores the Prisma-only ?schema= parameter; remove it for clarity. */
export function clientUrl(databaseUrl) {
  const url = new URL(databaseUrl);
  url.searchParams.delete("schema");
  return url.toString();
}

export function withDatabase(databaseUrl, name) {
  const url = new URL(databaseUrl);
  url.pathname = "/" + encodeURIComponent(name);
  url.searchParams.delete("schema");
  return url.toString();
}

export function quoteIdent(name) {
  return '"' + name.replaceAll('"', '""') + '"';
}

export async function listApplicationTables(client) {
  const result = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
  );
  return result.rows.map((row) => row.table_name).filter((name) => !EXCLUDED_TABLES.has(name));
}

export async function readTableRows(client, table) {
  const result = await client.query(`SELECT row_to_json(t) AS row FROM ${quoteIdent(table)} t`);
  return result.rows.map((row) => row.row);
}

export async function tableDigest(client, table) {
  const result = await client.query(
    `SELECT count(*)::int AS count, md5(coalesce(string_agg(row_to_json(t)::text, E'\\n' ORDER BY row_to_json(t)::text), '')) AS digest FROM ${quoteIdent(table)} t`,
  );
  return result.rows[0];
}

export async function readMigrations(client) {
  try {
    const result = await client.query(
      'SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name',
    );
    return result.rows;
  } catch (error) {
    if (error && error.code === "42P01") return [];
    throw error;
  }
}

export async function foreignKeyOrder(client, tables) {
  const result = await client.query(`
    SELECT child.relname AS child, parent.relname AS parent
    FROM pg_constraint c
    JOIN pg_class child ON child.oid = c.conrelid
    JOIN pg_class parent ON parent.oid = c.confrelid
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'
  `);
  const known = new Set(tables);
  const parents = new Map(tables.map((table) => [table, new Set()]));
  const children = new Map(tables.map((table) => [table, new Set()]));
  for (const row of result.rows) {
    if (!known.has(row.child) || !known.has(row.parent) || row.child === row.parent) continue;
    parents.get(row.child).add(row.parent);
    children.get(row.parent).add(row.child);
  }
  const remaining = new Set(tables);
  const ordered = [];
  while (remaining.size > 0) {
    const ready = [...remaining].filter((table) => [...parents.get(table)].every((parent) => !remaining.has(parent))).sort();
    if (ready.length === 0) return { ordered: [...ordered, ...[...remaining].sort()], cyclic: true };
    for (const table of ready) {
      ordered.push(table);
      remaining.delete(table);
    }
  }
  return { ordered, cyclic: false };
}

export function connect(databaseUrl) {
  const client = new pg.Client({ connectionString: clientUrl(databaseUrl) });
  return client;
}
