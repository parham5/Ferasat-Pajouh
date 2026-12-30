import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openMenu, signIn, student } from "./helpers";

for (const locale of ["fa", "en"] as const) {
  const fa = locale === "fa";
  const prefix = fa ? "" : "/en";
  const login = prefix + "/login";
  const home = prefix + "/student";
  const heading = fa ? "داشبورد من" : "My dashboard";

  test.describe("authentication " + locale, () => {
    test("registers, signs out, checks guest redirect and signs back in", async ({ page }) => {
      const digits = String(randomInt(100000000, 999999999));
      const rem = [...digits].reduce((sum, d, i) => sum + Number(d) * (10 - i), 0) % 11;
      const mobile = "09" + digits;
      const password = process.env.SEED_STUDENT_PASSWORD! + "registration";
      await page.goto(prefix + "/register");
      await expect(page.locator("h1")).toHaveText(fa ? "ثبت‌نام زبان‌آموز" : "Student registration");
      for (const [name, value] of Object.entries({
        firstName: "Reza",
        lastName: "Nouri",
        mobile,
        nationalId: digits + (rem < 2 ? rem : 11 - rem),
        password,
        confirmPassword: password,
      }))
        await page.locator('input[name="' + name + '"]').fill(value);
      await page.check('input[name="acceptTerms"]');
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(home);
      await expect(page.locator("h1")).toHaveText(heading);
      await openMenu(page);
      await page.getByRole("button", { name: fa ? "خروج" : "Sign out", exact: true }).click();
      await expect(page).toHaveURL(login);
      const target = home + "/classes";
      await page.goto(target);
      await expect(page).toHaveURL(login + "?next=" + encodeURIComponent(target));
      await signIn(page, { mobile, password });
      await expect(page).toHaveURL(target);
      await expect(page.locator("h1")).toHaveText(fa ? "کلاس‌ها و دوره‌ها" : "Classes & courses");
    });

    test("signs in by mobile and loads the student dashboard", async ({ page }) => {
      await page.goto(login);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", fa ? "rtl" : "ltr");
      await expect(page.locator("h1")).toHaveText(fa ? "ورود به حساب" : "Sign in");
      await signIn(page, student);
      await expect(page).toHaveURL(home);
      await expect(page.locator("h1")).toHaveText(heading);
      await expect(page.getByText(fa ? "امتیاز تجربه (XP)" : "Experience (XP)", { exact: true })).toBeVisible();
      await expect(page.getByText(fa ? "سکه" : "Coins", { exact: true }).first()).toBeVisible();
    });

    test("rejects incorrect passwords and unknown accounts identically", async ({ page }) => {
      for (const mobile of ["09140000004", "0914" + randomInt(1000000, 9999999)]) {
        await page.goto(login);
        const response = page.waitForResponse("**/api/v1/auth/login");
        await signIn(page, { mobile, password: "WrongPassword" });
        expect((await response).status()).toBe(401);
        await expect(
          page.getByText(fa ? "شمارهٔ همراه/کد ملی یا گذرواژه درست نیست." : "The identifier or password is not correct.", {
            exact: true,
          }),
        ).toBeVisible();
        await expect(page).toHaveURL(login);
      }
    });

    test("accepts a redundant locale prefix on login", async ({ page }) => {
      const response = await page.goto(prefix + "/" + locale + "/login?next=abc");
      expect(response?.request().redirectedFrom()).toBeTruthy();
      await expect(page).toHaveURL(login + "?next=abc");
      await expect(page).toHaveTitle(fa ? /ورود به حساب/ : /Sign in/);
      const origin = new URL(page.url()).origin;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", origin + login);
      for (const [lang, path] of [
        ["fa", "/login"],
        ["en", "/en/login"],
      ]) {
        await expect(page.locator('link[hreflang="' + lang + '"]')).toHaveAttribute("href", origin + path);
      }
      await expect(page.locator("h1")).toHaveText(fa ? "ورود به حساب" : "Sign in");
    });
  });
}
