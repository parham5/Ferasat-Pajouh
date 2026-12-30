#!/usr/bin/env node
/**
 * render-plates.mjs
 *
 * Renders the lightweight poster stills of the Passage of Languages:
 * public/plates/stop-0-fa, stop-0-en and stop-1..7, each as -wide.webp and -tall.webp.
 *
 * It drives a real browser against the local dev server, locks the passage at each
 * stop with ?plate=N, forces the cinematic 3D scene with ?graphics=cinematic, waits
 * for the scene to be ready, and screenshots the canvas element.
 *
 * Usage:
 *   npm run dev        # in one terminal (dev server on http://localhost:3000)
 *   npm run assets:plates
 */
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, "public");
const PLATES = process.env.PLATE_DIR || path.join(PUBLIC, "plates");
const BASE = process.env.FERASAT_PLATES_BASE || "http://localhost:3000";
const CHROME = process.env.CHROME_EXECUTABLE_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const VIEWPORTS = {
  wide: { width: 1600, height: 900, deviceScaleFactor: 1 },
  tall: { width: 1200, height: 1600, deviceScaleFactor: 1 },
};

const stops = ["stop-0-fa", "stop-0-en", "stop-1", "stop-2", "stop-3", "stop-4", "stop-5", "stop-6", "stop-7"];
const localeOf = (name) => (name === "stop-0-en" ? "en" : "fa");
const routeOf = (locale) => (locale === "en" ? "/en" : "/");
const stopIndex = (name) => (name === "stop-0-fa" || name === "stop-0-en" ? 0 : Number(name.slice(-1)));

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  if (!fs.existsSync(CHROME)) {
    throw new Error(`Chrome not found at ${CHROME}. Set CHROME_EXECUTABLE_PATH or install Chrome.`);
  }
  fs.mkdirSync(PLATES, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });

  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

    // Confirm the dev server answers.
    const probe = await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null);
    if (!probe || probe.status() >= 400) {
      throw new Error(`Dev server not reachable at ${BASE} (start it with npm run dev). Last errors: ${errors.slice(-3).join(" | ")}`);
    }

    for (const name of stops) {
      const locale = localeOf(name);
      const stop = stopIndex(name);
      const url = `${BASE}${routeOf(locale)}?plate=${stop}&graphics=cinematic`;

      for (const variant of Object.keys(VIEWPORTS)) {
        const vp = VIEWPORTS[variant];
        await page.setViewportSize({ width: vp.width, height: vp.height, deviceScaleFactor: vp.deviceScaleFactor });
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

        // Wait until the 3D scene reports ready (textures uploaded, first frame drawn).
        try {
          await page.waitForSelector('[data-testid="passage-canvas"][data-ready="true"]', { state: "visible", timeout: 60000 });
        } catch (error) {
          console.warn(`skip ${name}-${variant}: scene did not become ready (${error.message})`);
          continue;
        }

        // Let dust, light shafts and water settle into a representative frame.
        await delay(2500);

        const canvas = page.locator('[data-testid="passage-canvas"]');
        const buffer = await canvas.screenshot({ type: "png", caret: "hide" });

        const out = path.join(PLATES, `${name}-${variant}.webp`);
        await sharp(buffer)
          .webp({ quality: 86, effort: 4, nearLossless: false })
          .toFile(out);
        console.log(`wrote ${out} (${Math.round(buffer.length / 1024)} kB)`);
      }
    }

    if (errors.length) {
      console.warn("Non-fatal errors during render:", errors.slice(0, 5).join(" | "));
    }
    console.log("Plate images rendered into public/plates/");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
