import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { SITE } from "../../lib/content/site";
import { test, expect, type Page } from "@playwright/test";

test("private summaries reject guests and other roles", async ({ request, baseURL }) => {
  const roles = ["admin", "teacher", "student"];
  const headers = { origin: baseURL! };
  const get = (role: string) => request.get("/api/v1/" + role + "/summary");
  for (const role of roles) expect((await get(role)).status()).toBe(401);
  for (const [index, role] of roles.entries()) {
    const response = await request.post("/api/v1/auth/login", {
      headers,
      data: {
        identifier: index === 2 ? "۰۰۱۰۰۰۰۰۰۳" : "0914000000" + (index + 1),
        password: process.env["SEED_" + role.toUpperCase() + "_PASSWORD"]!,
      },
    });
    await expect(response).toBeOK();
    for (const target of roles) {
      const result = await get(target);
      expect(result.status()).toBe(target === role ? 200 : 403);
      expect(result.headers()["cache-control"]).toContain("no-store");
    }
    await expect(await request.post("/api/v1/auth/logout", { headers, data: {} })).toBeOK();
    expect((await get(role)).status()).toBe(401);
  }
});

test("admin persists a classroom and records exactly one payment on retry", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const api = page.request;
  const post = async (path: string, data: object) => {
    const response = await api.post("/api/v1/" + path, { headers: { origin: baseURL! }, data });
    await expect(response).toBeOK();
    return response.json();
  };
  await post("auth/login", { identifier: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! });
  await page.goto("/en/admin/academic");
  await page.getByRole("button", { name: /^Classrooms/ }).click();
  await page.getByRole("button", { name: "New record" }).click();
  const dialog = page.getByRole("dialog");
  const name = "Room " + randomUUID().slice(0, 8);
  await dialog.locator('[name="name"]').fill(name);
  await dialog.locator('[name="capacity"]').fill("12");
  await dialog.locator('[name="isActive"]').check();
  await dialog.getByRole("button", { name: "New record" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^Classrooms/ }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  const { students } = await (await api.get("/api/v1/admin/finance")).json();
  const { invoice } = await post("admin/invoices", {
    studentId: students[0].id,
    title: name,
    amount: 150000,
    dueDate: "2030-01-01",
  });
  const pay = () =>
    post("admin/invoices/" + invoice.id + "/payments", { amount: 50000, method: "CASH", idempotencyKey: key });
  const key = randomUUID();
  const results = await Promise.all([pay(), pay()]);
  expect(results.map((x) => x.duplicate).sort()).toEqual([false, true]);
  expect(results[0].payment.id).toBe(results[1].payment.id);
  const finance = await (await api.get("/api/v1/admin/finance")).json();
  expect(finance.invoices.find((i: { id: string }) => i.id === invoice.id)).toMatchObject({
    outstanding: 100000,
    paid: 50000,
  });
  const paymentId = results[0].payment.id;
  const db = new PrismaClient();
  try {
    expect(await db.auditLog.count({ where: { entityId: paymentId, action: "FINANCE_PAYMENT_RECORDED" } })).toBe(1);
    const reverse = await post("admin/payments/" + paymentId + "/reverse", { reason: "Demo correction" });
    expect(reverse).toMatchObject({ paid: 0, outstanding: 150000 });
    expect(await db.auditLog.count({ where: { entityId: paymentId, action: "FINANCE_PAYMENT_REVERSED" } })).toBe(1);
    const path = "admin/invoices/" + invoice.id;
    const adjustment = await post(path + "/adjustments", { amount: -10000, reason: "Demo credit" });
    expect(adjustment.outstanding).toBe(140000);
    const code = randomUUID().slice(0, 12);
    await post("admin/discounts", { code, type: "PERCENT", value: 100, maxUses: 1 });
    await post(path + "/discount", { code });
    expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe("PAID");
    const refused = await api.post("/api/v1/" + path + "/payments", {
      headers: { origin: baseURL! }, data: { amount: 1, method: "CASH", idempotencyKey: randomUUID() },
    });
    expect(refused.status()).toBe(409);
    await post(path + "/cancel", { reason: "Test cancellation" });
    await post(path + "/cancel", { reason: "Test cancellation" });
    expect(await db.auditLog.count({ where: { entityId: invoice.id, action: "FINANCE_INVOICE_CANCELLED" } })).toBe(1);
  } finally {
    await db.$disconnect();
  }
});

test("production offline fallback is anonymous and language-specific", async ({ page, context }) => {
  await page.goto("/login");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.goto("/en/login");
  await page.evaluate(() => fetch("/api/v1/auth/me"));
  const paths = await page.evaluate(async () => {
    const entries = await Promise.all(
      (await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)),
    );
    return entries.flat().sort();
  });
  expect(paths).toEqual(["/en/offline", "/offline"]);
  await context.setOffline(true);
  for (const prefix of ["", "/en"]) {
    await page.goto(prefix + "/student");
    await expect(page.locator("html")).toHaveAttribute("lang", prefix ? "en" : "fa");
    await expect(page.getByText("OFFLINE", { exact: true })).toBeVisible();
  }
});

test("page responses use a nonce-based script CSP and API responses use the base policy", async ({ request, page }) => {
  const pageResponse = await request.get("/en");
  await expect(pageResponse).toBeOK();
  const csp = pageResponse.headers()["content-security-policy"];
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("img-src 'self' data: blob:");
  expect(csp).toContain("media-src 'self' blob:");
  expect(pageResponse.headers()["x-content-type-options"]).toBe("nosniff");

  const apiResponse = await request.get("/api/v1/public/courses");
  const apiCsp = apiResponse.headers()["content-security-policy"];
  expect(apiCsp).toContain("object-src 'none'");
  expect(apiCsp).not.toContain("script-src");

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

async function verifyLead(page: Page, endpoint: "contact" | "consultation" | "placement-appointment", success: string) {
  const name = page.locator('input[name="fullName"]');
  const fullName = await name.inputValue();
  const mobile = await page.locator('input[name="mobile"]').inputValue();
  const submit = page.getByRole("button", { name: "Submit", exact: true });
  async function send(status: number) {
    const pending = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/api/v1/public/" + endpoint));
    await submit.click();
    const response = await pending;
    expect(response.status()).toBe(status);
    return response;
  }

  // Pass native minlength while failing server validation after trimming.
  await name.fill(" X ");
  await send(400);
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await name.fill(fullName);
  const { id } = await (await send(201)).json();
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(success);
  await expect(name).toBeHidden();
  await expect(page.locator("form").getByRole("alert")).toBeHidden();

  expect(id).toEqual(expect.any(String));
  const db = new PrismaClient();
  try {
    const query = { where: { id } };
    const row = endpoint === "contact" ? await db.contactMessage.findUnique(query)
      : endpoint === "consultation" ? await db.consultationRequest.findUnique(query)
      : await db.placementAppointment.findUnique(query);
    expect(row).toMatchObject({ fullName, mobile, status: "NEW" });
  } finally {
    await db.$disconnect();
  }
}

test("public contact form is recorded as a new lead", async ({ page }) => {
  await page.goto("/en/contact");
  await page.locator('input[name="fullName"]').fill("Parham Contact");
  await page.locator('input[name="mobile"]').fill("09140000091");
  await page.locator('input[name="email"]').fill("parham@example.com");
  await page.locator('input[name="subject"]').fill("Question about courses");
  await page.locator('textarea[name="message"]').fill("Please tell me about English A1 classes.");
  await verifyLead(page, "contact", SITE.en.forms.contactSent);
});

test("public consultation request is recorded as a new lead", async ({ page }) => {
  await page.goto("/en/consultation");
  await page.locator('input[name="fullName"]').fill("Parham Consult");
  await page.locator('input[name="mobile"]').fill("09140000092");
  await page.locator('select[name="languageCode"]').selectOption("en");
  await page.locator('select[name="ageGroup"]').selectOption("ADULTS");
  await page.locator('textarea[name="message"]').fill("I need a consultation before registering.");
  await verifyLead(page, "consultation", SITE.en.forms.consultSent);
});

test("public placement appointment is recorded as a new lead", async ({ page }) => {
  await page.goto("/en/placement");
  await page.locator('input[name="fullName"]').fill("Parham Placement");
  await page.locator('input[name="mobile"]').fill("09140000093");
  await page.locator('select[name="languageCode"]').selectOption("en");
  await page.locator('select[name="ageGroup"]').selectOption("ADULTS");
  await page.locator('input[name="preferredDate"]').fill("2030-02-01");
  await page.locator('textarea[name="note"]').fill("Morning slot preferred.");
  await verifyLead(page, "placement-appointment", SITE.en.forms.placementSent);
});
