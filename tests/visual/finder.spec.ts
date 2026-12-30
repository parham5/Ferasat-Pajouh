import { expect, test } from "@playwright/test";
import { COPY, copySelection } from "../../content/copy";

test("Course Finder shares the selected filters and handles clipboard denial", async ({ page }) => {
  test.setTimeout(90000);
  const folder = process.env.GALLERY || "cache/screens";
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => { throw new Error("Permission denied"); } },
    });
  });
  for (const locale of ["fa", "en"] as const) {
    await page.setViewportSize({ width: locale === "fa" ? 390 : 1440, height: 900 });
    await page.goto(locale === "fa" ? "/finder" : "/en/finder");
    const level = page.getByRole("button", { name: "B1", exact: true });
    await level.click();
    await expect(level).toHaveAttribute("aria-pressed", "true");
    const copy = page.getByRole("button", { name: copySelection[locale], exact: true });
    const actions = copy.locator("..");
    await expect(actions.locator('a[href^="tel:"]')).toBeVisible();
    await expect(actions.locator('a[href^="sms:"]')).toHaveAttribute("href", /B1/);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: folder + "/finder-" + locale + ".jpg", quality: 90 });
    await copy.click();
    await expect(actions.getByRole("alert")).toContainText(COPY[locale].desk.copyFailed);
    await expect(actions.getByRole("alert")).toContainText("B1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});
