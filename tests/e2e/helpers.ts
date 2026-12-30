import type { Page } from "@playwright/test";

export const student = { mobile: "09140000003", password: process.env.SEED_STUDENT_PASSWORD! };

export async function signIn(page: Page, account: typeof student) {
  await page.fill('input[name="identifier"]', account.mobile);
  await page.fill('input[name="password"]', account.password);
  await page.click('button[type="submit"]');
}

export async function openMenu(page: Page) {
  const menu = page.getByRole("button", { name: /باز کردن منو|Open menu/ });
  if (await menu.isVisible()) await menu.click();
}
