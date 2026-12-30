import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { randomInt } from "node:crypto";

test.describe.configure({ timeout: 120_000 });

const PASSWORD = process.env.SEED_STUDENT_PASSWORD! + "registration";
const WIDGETS = ["upcoming", "week", "assignments", "exams", "grades", "progress", "cefr", "skills", "notifications", "achievements"];

async function registerFresh(request: APIRequestContext, origin: string) {
  const mobile = "093" + randomInt(10000000, 99999999);
  const res = await request.post("/api/v1/auth/register", {
    headers: { origin },
    data: { mobile, firstName: "Phase", lastName: "Learner", password: PASSWORD, acceptTerms: true, ageGroup: "ADULTS" },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { mobile, password: PASSWORD };
}

async function loginFresh(browser: import("@playwright/test").Browser, baseURL: string, account: { mobile: string; password: string }) {
  const context = await browser.newContext({ baseURL });
  const res = await context.request.post("/api/v1/auth/login", {
    headers: { origin: baseURL },
    data: { identifier: account.mobile, password: account.password },
  });
  expect(res.status()).toBe(200);
  const page = await context.newPage();
  return { context, page };
}

async function widgetOrder(page: Page) {
  return page.locator("section[data-widget]").evaluateAll((els) => els.map((el) => el.getAttribute("data-widget")));
}

test("dashboard personalisation persists across reload and sign-in, validates input and stays isolated", async ({ page, request, browser, baseURL }) => {
  const origin = baseURL!;
  const account = await registerFresh(page.request, origin);
  await page.goto("/en/student");
  await expect(page.locator("[data-onboarding]")).toBeVisible();
  const skip = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Skip the guide" }).click();
  expect((await skip).status()).toBe(200);
  await expect(page.locator("[data-onboarding]")).toHaveCount(0);
  await expect(page.locator("section[data-widget]")).toHaveCount(WIDGETS.length);

  await page.getByRole("button", { name: "Customise dashboard" }).click();
  const hidePut = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "Hide Recent grades", exact: true }).click();
  expect((await hidePut).status()).toBe(200);
  await expect(page.locator('section[data-widget="grades"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Recent grades" })).toBeVisible();

  const before = await widgetOrder(page);
  const movePut = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "Move Upcoming exams up", exact: true }).click();
  expect((await movePut).status()).toBe(200);
  const after = await widgetOrder(page);
  expect(after.indexOf("exams")).toBe(before.indexOf("exams") - 1);

  // Saved layout survives a reload.
  await page.reload();
  await expect(page.locator("section[data-widget]").first()).toBeVisible();
  await expect(page.locator("[data-onboarding]")).toHaveCount(0);
  await expect(page.locator('section[data-widget="grades"]')).toHaveCount(0);
  await expect.poll(() => widgetOrder(page)).toEqual(after);

  // Saved layout survives a new sign-in in a clean browser context.
  const second = await loginFresh(browser, origin, account);
  await second.page.goto("/en/student");
  await expect(second.page.locator("section[data-widget]").first()).toBeVisible();
  await expect(second.page.locator('section[data-widget="grades"]')).toHaveCount(0);
  await expect.poll(() => widgetOrder(second.page)).toEqual(after);
  await second.context.close();

  // Another student has the default layout and cannot see the first student's preferences.
  const otherAccount = await registerFresh(request, origin);
  const otherSummary = await (await request.get("/api/v1/student/summary")).json();
  expect(otherSummary.profile.dashboard).toEqual({ order: WIDGETS, hidden: [] });
  expect(otherSummary.profile.dashboard.hidden).not.toContain("grades");
  const other = await loginFresh(browser, origin, otherAccount);
  await other.page.goto("/en/student");
  await expect(other.page.locator("section[data-widget]").first()).toBeVisible();
  await expect(other.page.locator('section[data-widget="grades"]')).toBeVisible();
  // Changing the second student's layout does not change the first student's saved layout.
  const otherPut = await request.put("/api/v1/student/dashboard", { headers: { origin }, data: { order: WIDGETS, hidden: ["skills"] } });
  expect(otherPut.status()).toBe(200);
  await other.context.close();
  const firstSummary = await (await page.request.get("/api/v1/student/summary")).json();
  expect(firstSummary.profile.dashboard.hidden).toEqual(["grades"]);

  // Invalid layouts are rejected and do not overwrite the stored layout.
  const headers = { origin };
  const badPayloads = [
    { order: [...WIDGETS.slice(0, -1), "attendance"], hidden: [] },
    { order: [...WIDGETS.slice(0, -1), "upcoming"], hidden: [] },
    { order: WIDGETS.slice(1), hidden: [] },
    { order: WIDGETS, hidden: ["not-a-widget"] },
    { order: WIDGETS, hidden: "grades" },
    {},
  ];
  for (const data of badPayloads) {
    const res = await page.request.put("/api/v1/student/dashboard", { headers, data });
    expect(res.status(), JSON.stringify(data)).toBe(400);
    expect((await res.json()).error).toBe("INVALID_LAYOUT");
  }
  const stillStored = await (await page.request.get("/api/v1/student/summary")).json();
  expect(stillStored.profile.dashboard.hidden).toEqual(["grades"]);

  // Restore a hidden widget, then reset to the default layout.
  await page.getByRole("button", { name: "Customise dashboard" }).click();
  const restorePut = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "Show Recent grades", exact: true }).click();
  expect((await restorePut).status()).toBe(200);
  await expect(page.locator('section[data-widget="grades"]')).toBeVisible();

  const resetDelete = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "DELETE");
  await page.getByRole("button", { name: "Reset to default" }).click();
  expect((await resetDelete).status()).toBe(200);
  await expect.poll(() => widgetOrder(page)).toEqual(WIDGETS);
  await page.reload();
  await expect.poll(() => widgetOrder(page)).toEqual(WIDGETS);
  await expect(page.locator('section[data-widget="grades"]')).toBeVisible();
});

test("dashboard widgets can be hidden and restored with the keyboard", async ({ page, baseURL }) => {
  await registerFresh(page.request, baseURL!);
  await page.goto("/en/student");
  const skip = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding"));
  await page.getByRole("button", { name: "Skip the guide" }).click();
  await skip;
  await page.getByRole("button", { name: "Customise dashboard" }).click();
  const hideButton = page.getByRole("button", { name: "Hide Pending homework", exact: true });
  await hideButton.focus();
  await expect(hideButton).toBeFocused();
  const put = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.keyboard.press("Enter");
  expect((await put).status()).toBe(200);
  await expect(page.locator('section[data-widget="assignments"]')).toHaveCount(0);
  const showButton = page.getByRole("button", { name: "Show Pending homework", exact: true });
  await showButton.focus();
  const put2 = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.keyboard.press("Enter");
  expect((await put2).status()).toBe(200);
  await expect(page.locator('section[data-widget="assignments"]')).toBeVisible();
});

test("onboarding progress persists, resumes after reload, can be skipped and is not forced again", async ({ page, baseURL }) => {
  await registerFresh(page.request, baseURL!);
  await page.goto("/en/student");
  const guide = page.locator("[data-onboarding]");
  await expect(guide).toBeVisible();
  await expect(guide.getByText("Step 1 of 6")).toBeVisible();

  const step1 = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding") && r.request().method() === "POST");
  await guide.getByRole("button", { name: /Done \/ continue/ }).click();
  expect((await step1).status()).toBe(200);
  await expect(guide.getByText("Step 2 of 6")).toBeVisible();

  // Reload resumes at the first unfinished step.
  await page.reload();
  await expect(page.locator("[data-onboarding]").getByText("Step 2 of 6")).toBeVisible();

  // Skip one step and confirm the next step is shown.
  const skipStep = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding") && r.request().method() === "POST");
  await page.locator("[data-onboarding]").getByRole("button", { name: "Skip for now" }).click();
  expect((await skipStep).status()).toBe(200);
  await expect(page.locator("[data-onboarding]").getByText("Step 3 of 6")).toBeVisible();

  // Invalid steps are rejected by the server.
  const invalid = await page.request.post("/api/v1/student/onboarding", { headers: { origin: baseURL! }, data: { action: "step", step: "bogus" } });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error).toBe("INVALID_ONBOARDING_STEP");

  // Jump to the last step and finish.
  await page.locator("[data-onboarding]").getByRole("button", { name: /Preferences/ }).click();
  const finish = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding") && r.request().method() === "POST");
  await page.locator("[data-onboarding]").getByRole("button", { name: "Finish the guide" }).click();
  expect((await finish).status()).toBe(200);
  await expect(page.locator("[data-onboarding]")).toHaveCount(0);

  // Completed onboarding is not shown again after a reload.
  await page.reload();
  await expect(page.locator("section[data-widget]").first()).toBeVisible();
  await expect(page.locator("[data-onboarding]")).toHaveCount(0);

  // The settings page can replay the guide.
  await page.goto("/en/student/settings");
  const reset = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Show the getting-started guide again" }).click();
  expect((await reset).status()).toBe(200);
  await page.waitForURL(/\/en\/student\/?$/);
  await expect(page.locator("[data-onboarding]")).toBeVisible();
});

test("Persian dashboard and onboarding render right-to-left with Persian controls", async ({ page, baseURL }) => {
  await registerFresh(page.request, baseURL!);
  await page.goto("/fa/student");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  const guide = page.locator("[data-onboarding]");
  await expect(guide.getByRole("heading", { name: "به فراست‌پژوه خوش آمدید" })).toBeVisible();
  await expect(guide.getByText("گام ۱ از ۶")).toBeVisible();

  const skip = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding"));
  await guide.getByRole("button", { name: "رد کردن راهنما" }).click();
  await skip;
  await page.getByRole("button", { name: "شخصی‌سازی داشبورد" }).click();
  const put = page.waitForResponse((r) => r.url().includes("/api/v1/student/dashboard") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "پنهان‌کردن «نمرات اخیر»", exact: true }).click();
  expect((await put).status()).toBe(200);
  await expect(page.locator('section[data-widget="grades"]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator("section[data-widget]").first()).toBeVisible();
  await expect(page.locator('section[data-widget="grades"]')).toHaveCount(0);
  // No horizontal overflow on the dashboard.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBe(0);
});

test("new student dashboard shows honest empty states and all widgets", async ({ page, baseURL }) => {
  await registerFresh(page.request, baseURL!);
  await page.goto("/en/student");
  const skip = page.waitForResponse((r) => r.url().includes("/api/v1/student/onboarding"));
  await page.getByRole("button", { name: "Skip the guide" }).click();
  await skip;
  await expect(page.locator("section[data-widget]")).toHaveCount(WIDGETS.length);
  await expect(page.locator('section[data-widget="skills"]').getByText("Four-skill performance appears after your first report card is published.")).toBeVisible();
  await expect(page.locator('section[data-widget="cefr"]').getByText("CEFR index:")).toBeVisible();
  await expect(page.locator('section[data-widget="cefr"]').getByText("Current", { exact: true })).toBeVisible();
  await expect(page.locator('section[data-widget="grades"]').getByText("No grades recorded yet.")).toBeVisible();
  await expect(page.locator('section[data-widget="assignments"]').getByText("You have no open assignments.")).toBeVisible();
  await expect(page.locator('section[data-widget="upcoming"]').getByText("You have no scheduled sessions.")).toBeVisible();
  await expect(page.locator('section[data-widget="notifications"]').getByText("You have no new personal notifications.")).toBeVisible();
  await expect(page.locator('section[data-widget="achievements"]').getByText("No achievements unlocked yet.")).toBeVisible();
  await expect(page.locator('section[data-widget="week"]').getByText("You have no sessions in the next seven days.")).toBeVisible();
});
