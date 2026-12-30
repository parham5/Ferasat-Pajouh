import webPush from "web-push";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { existsSync } from "node:fs";

if (existsSync(".env") && !process.env.FERASAT_PGPASSWORD) {
  const { parseEnv } = await import("node:util");
  const { readFileSync } = await import("node:fs");
  const local = parseEnv(readFileSync(".env", "utf8"));
  for (const name of ["FERASAT_PGPASSWORD", "FERASAT_PGPORT"]) if (local[name]) process.env[name] ??= local[name];
}
if (!process.env.FERASAT_PGPASSWORD) throw new Error("Missing local database password");
const origin = "http://localhost:3187";
const args = process.argv.slice(2);
const projects = args.some((a) => a.startsWith("--project="))
  ? args.filter((a) => a.startsWith("--project=")).map((a) => a.slice(10))
  : ["desktop", "mobile"];
let failed = false;
for (const project of projects) {
  if (!["desktop", "mobile"].includes(project)) throw new Error("Unknown browser profile");
  const name = "fp_check_" + randomUUID().replaceAll("-", "");
  const port = Number(process.env.FERASAT_PGPORT || 54329);
  const password = encodeURIComponent(process.env.FERASAT_PGPASSWORD);
  const vapid = webPush.generateVAPIDKeys();
  const env = {
    ...process.env,
    SEED_ADMIN_PASSWORD: randomUUID() + 'A1',
    SEED_STUDENT_PASSWORD: randomUUID() + 'S1',
    SEED_TEACHER_PASSWORD: randomUUID() + 'T1',
    // The isolated loopback server simulates a sanitizing reverse proxy.
    TRUST_PROXY: "1",
    FERASAT_DEMO: "1",
    VAPID_CONTACT: "mailto:test@example.invalid",
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_PUBLIC_KEY: vapid.publicKey,
    FERASAT_PGDB: name,
    DATABASE_URL: "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/" + name + "?schema=public",
    UPLOAD_DIR: path.resolve("cache", name),
    APP_URL: origin,
    E2E_BASE_URL: origin,
    E2E_SERVER_COMMAND: "npm run start -- -p 3187 -H 127.0.0.1",
  };
  function run(file, ...argv) {
    const result = spawnSync(process.execPath, [file, ...argv], { env, stdio: "inherit" });
    if (result.status !== 0) throw new Error(file + " failed");
  }
  run("scripts/pg-server.mjs", "start");
  run("node_modules/prisma/build/index.js", "migrate", "deploy");
  run("--import", "tsx", "scripts/seed.ts");
  if (project === projects[0] && (!args.includes("--built") || !existsSync(".next/BUILD_ID"))) {
    run("node_modules/next/dist/bin/next", "build", ...(args.includes("--webpack") ? ["--webpack"] : []));
  }
  run("--import", "tsx", "scripts/worker.ts", "--once");
  if (args.includes("--worker-only")){
    run("node_modules/vitest/vitest.mjs","run","--config","tests/integration/worker.config.ts");
    continue;
  }
  try {
    run(
      "node_modules/@playwright/test/cli.js",
      "test",
      "--project=" + project,
      "--output=test-results/" + project,
      ...args.filter((a) => !a.startsWith("--project=") && !["--built", "--webpack"].includes(a)),
    );
  } catch {
    failed = true;
  }
}
if (failed) process.exitCode = 1;
