import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

const dir = path.resolve("cache");
const marker = path.join(dir, "local-instance.json");
fs.mkdirSync(dir, { recursive: true });
if (process.argv[2] === "stop") {
  if (fs.existsSync(marker)) {
    const { id } = JSON.parse(fs.readFileSync(marker, "utf8"));
    if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid instance marker");
    fs.writeFileSync(path.join(dir, id + ".stop"), "stop");
    console.log("Shutdown requested for the project server and worker.");
  } else console.log("No managed server is running.");
  process.exit(0);
}
if (!fs.existsSync(".env")) throw Error("Copy .env.example to .env before local startup.");
const url = new URL(process.env.DATABASE_URL);
const port = Number(process.env.FERASAT_PGPORT || 54329);
const app = new URL(process.env.APP_URL);
if (
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  Number(url.port) !== port ||
  url.pathname !== "/" + (process.env.FERASAT_PGDB || "ferasat_pajouh") ||
  app.hostname !== "localhost" ||
  app.protocol !== "http:" ||
  !app.port
)
  throw Error("Local startup requires matching loopback database settings and http://localhost:PORT.");
process.env.FERASAT_DEMO = "1";
if (fs.existsSync(marker)) {
  const { pid } = JSON.parse(fs.readFileSync(marker, "utf8"));
  let live = true;
  try {
    process.kill(pid, 0);
  } catch (e) {
    if (e.code === "ESRCH") live = false;
  }
  if (live) throw Error("Managed instance is already running.");
  fs.unlinkSync(marker);
}
const id = randomUUID();
fs.writeFileSync(marker, JSON.stringify({ id, pid: process.pid }), { flag: "wx" });
const signal = path.join(dir, id + ".stop");
const children = [];
let closing = false;
function stop() {
  if (closing) return;
  closing = true;
  for (const child of children) if (child.exitCode === null && !child.killed) child.kill();
  if (fs.existsSync(marker)) fs.unlinkSync(marker);
  if (fs.existsSync(signal)) fs.unlinkSync(signal);
}
process.on("exit", stop);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
function run(...args) {
  if (spawnSync(process.execPath, args, { stdio: "inherit" }).status !== 0) throw Error("Startup failed: " + args[0]);
}
function launch(...args) {
  const child = spawn(process.execPath, args, { stdio: "inherit", windowsHide: true });
  children.push(child);
  child.once("exit", (code) => {
    if (!closing) {
      process.exitCode = code || 1;
      stop();
    }
  });
}
const probe = createServer();
await new Promise((resolve, reject) =>
  probe.once("error", reject).listen(+app.port, "127.0.0.1", () => probe.close(resolve)),
);
run("scripts/pg-server.mjs", "start");
run("node_modules/prisma/build/index.js", "migrate", "deploy");
run("node_modules/next/dist/bin/next", "build", ...(process.env.LOCAL_WEBPACK === "1" ? ["--webpack"] : []));
if (!fs.existsSync(signal)) {
  launch("node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", app.port);
  launch("--import", "tsx", "scripts/worker.ts");
}
let ready = false;
while (!closing) {
  if (fs.existsSync(signal)) {
    stop();
    break;
  }
  if (!ready) {
    ready = await fetch(app, { signal: AbortSignal.timeout(3000) })
      .then((r) => r.ok)
      .catch(() => false);
    if (ready && process.env.NO_BROWSER !== "1")
      spawn("explorer.exe", [app.origin], { windowsHide: true, stdio: "ignore" }).unref();
  }
  await delay(700);
}
