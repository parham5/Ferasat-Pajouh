import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { NAV } from "../../components/portal/nav";
import fs from "node:fs";
const folder = process.env.GALLERY || "cache/screens";
fs.mkdirSync(folder, { recursive: true });
for (const [role, id] of [
  ["public", 0],
  ["student", 3],
  ["admin", 1],
  ["teacher", 2],
] as const) {
  test("inspect " + role, async ({ page, baseURL }) => {
    test.setTimeout(600000);
    if (id) {
      const res = await page.request.post("/api/v1/auth/login", {
        headers: { origin: baseURL! },
        data: {
          identifier: "0914000000" + id,
          password: process.env["SEED_" + role.toUpperCase() + "_PASSWORD"]!,
        },
      });
      await expect(res).toBeOK();
    }
    const paths = id
      ? NAV[role.toUpperCase() as keyof typeof NAV].map(
          (n) => "/" + role + (n.key ? "/" + n.key : ""),
        )
      : [
          "/login",
          "/register",
          "/finder",
          "/?graphics=light",
          "/virtual-academy",
          "/courses",
          "/about",
          "/academy",
          "/teachers",
          "/articles",
          "/news",
          "/gallery",
          "/faq",
          "/contact",
          "/consultation",
          "/placement",
          "/verify",
          "/privacy",
          "/terms",
          "/forgot-password",
          "/reset-password",
          "/offline",
          "/maintenance",
        ];
    page.on("pageerror", (err) => console.log("JS", page.url(), err.message));
    page.on("response", (r) => {
      if (r.status() >= 400)
        console.log("HTTP", page.url(), r.status(), r.url());
    });
    for (const [index, path] of paths.entries()) {
      if (process.env.QUICK && index > 4) break;
      const prefix = index % 2 ? "/en" : "";
      const width = [1440, 390, 768, 360, 1024, 1920][index % 6];
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto(prefix + path, {
        waitUntil: "domcontentloaded",
      });
      expect.soft(response?.ok(), path).toBeTruthy();
      // SSE deliberately keeps a connection open, so wait on application readiness.
      if(id){
        await expect(page.locator("#portal-main")).toBeVisible();
        await expect(page.locator("aside button").last()).toBeEnabled();
        // Determinate progress bars display onboarding and XP, even when fully loaded.
        await expect(page.locator("#portal-main [aria-busy=true], #portal-main [role=progressbar]:not([aria-valuenow]), #portal-main [role=status] :is(.spin,.animate-spin)")).toHaveCount(0);
        if (index === 0) await expect(page.locator("#portal-main .card").first()).toBeVisible();
      }else await page.waitForLoadState("networkidle",{timeout:5500}).catch(()=>{});
      if (path === "/virtual-academy") await page.waitForTimeout(5000);
      await page.evaluate(() => document.fonts.ready);
      const stats = await page.evaluate(() => [
        document.querySelector("h1")?.textContent,
        document.documentElement.scrollWidth - innerWidth,
        Math.round(
          performance
            .getEntriesByType("resource")
            .reduce(
              (sum, r) => sum + (r as PerformanceResourceTiming).transferSize,
              0,
            ),
        ),
        Math.round(
          (
            performance.getEntriesByType(
              "navigation",
            )[0] as PerformanceNavigationTiming
          ).responseStart,
        ),
      ]);
      console.log(prefix + path, width, JSON.stringify(stats));
      expect.soft(stats[1], prefix + path).toBe(0);
      await page.screenshot({
        path: folder + "/" + role + "-" + index + ".jpg",
        quality: 82,
      });
      if (index === 0 || (!id && index === 1)) {
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        fs.writeFileSync(
          folder + "/" + role + index + ".json",
          JSON.stringify(audit.violations),
        );
        console.log(
          "axe",
          role,
          index,
          audit.violations.map((v) => [v.id, v.nodes.length]),
        );
        expect.soft(audit.violations.map((v) => v.id), prefix + path).toEqual([]);
      }
    }
  });
}
