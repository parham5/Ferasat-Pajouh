import { test, expect, chromium } from "@playwright/test";
const folder = process.env.GALLERY || "cache/screens";
for (const mode of ["fallback","standard","cinematic"]) {
  const enabled=mode!=="fallback";
  test(
    enabled ? mode+" passage renders" : "no WebGL uses lightweight passage",
    async ({ baseURL }) => {
      test.setTimeout(150000);
      const browser = await chromium.launch({
        channel: "chrome",
        args: [enabled ? "--enable-unsafe-swiftshader" : "--disable-webgl"],
      });
      try {
        const page = await browser.newPage({
          baseURL,
          viewport: { width: 1280, height: 800 },
        });
        await page.goto("/?graphics="+(enabled?mode:"standard"));
        const canvas = page.getByTestId("passage-canvas");
        await expect(
          page.locator("link[rel=manifest]").first(),
        ).toHaveAttribute("href", /manifest.webmanifest/);
        if (enabled) {
          await expect(canvas).toHaveAttribute("data-ready", "true", {
            timeout: 90000,
          });
          await expect(canvas).toHaveAttribute("data-quality",mode);
          const renderer=await canvas.locator("canvas").first().evaluate((element)=>{
            const gl=(element as HTMLCanvasElement).getContext("webgl2");
            const info=gl?.getExtension("WEBGL_debug_renderer_info");
            return gl?.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
          });
          console.log(mode,"renderer",renderer);
          expect(renderer).toBeTruthy();
          const fps = await page.evaluate(async () => {
            const start = performance.now();
            for (let i = 0; i < 30; i++)
              await new Promise(requestAnimationFrame);
            return 30000 / (performance.now() - start);
          });
          console.log(
            mode+" browser animation callbacks/sec",
            fps.toFixed(1),
          );
        } else {
          await page.waitForLoadState("networkidle");
          expect(
            await page.evaluate(
              () => !!document.createElement("canvas").getContext("webgl2"),
            ),
          ).toBe(false);
          await expect(canvas).toHaveCount(0);
          await expect(page.locator(".plate").first()).toHaveJSProperty(
            "complete",
            true,
          );
          expect(
            await page
              .locator(".plate")
              .first()
              .evaluate((n) => (n as HTMLImageElement).naturalWidth),
          ).toBeGreaterThan(0);
        }
        await page.screenshot({
          path: folder + (enabled ? "/"+mode+".jpg" : "/fallback.jpg"),
        });
      } finally {
        await browser.close();
      }
    },
  );
}
