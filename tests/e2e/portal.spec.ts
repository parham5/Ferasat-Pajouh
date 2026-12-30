import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openMenu, signIn, student } from "./helpers";

const teacher = { mobile: "09140000002", password: process.env.SEED_TEACHER_PASSWORD! };
const admin = { mobile: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! };

test("teacher publishes a quiz, student saves an answer and passes", async ({ page, request, baseURL }) => {
  // The isolated request context keeps the teacher session separate from the student browser.
  async function post(path: string, data: object) {
    const response = await request.post("/api/v1/" + path, { headers: { origin: new URL(baseURL!).origin }, data });
    await expect(response).toBeOK();
    return response.json();
  }
  await post("auth/login", { identifier: teacher.mobile, password: teacher.password });
  const { question } = await post("teacher/questions", {
    languageCode: "en",
    levelCode: "A2",
    skill: "GRAMMAR",
    type: "MCQ",
    difficulty: "EASY",
    prompt: "She ___ to school every day.",
    options: { choices: ["go", "goes", "going", "gone"] },
    correctAnswer: "goes",
    points: 10,
  });
  const response = await request.get("/api/v1/teacher/classes");
  await expect(response).toBeOK();
  const group = (await response.json()).classes.find((c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01");
  const title = "E2E Grammar Check " + randomUUID();
  const { exam } = await post("teacher/exams", {
    title,
    languageCode: "en",
    levelCode: "A2",
    kind: "QUIZ",
    mode: "FIXED",
    classId: group.id,
    durationMinutes: 10,
    passScore: 60,
    questions: [{ questionId: question.id, points: 10 }],
    showResults: "IMMEDIATELY",
  });
  const published = await post("teacher/exams/" + exam.id + "/publish", { isPublished: true });
  expect(published.exam.isPublished).toBe(true);

  await page.goto("/login");
  await signIn(page, student);
  // Login displays a success state before the full document navigation.
  await page.waitForURL("/student", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL("/student");
  await page.getByRole("link", { name: "همهٔ آزمون‌ها", exact: true }).click();
  await expect(page).toHaveURL("/student/exams");
  const card = page.getByRole("article").filter({ hasText: title });
  await card.getByRole("button", { name: "شروع آزمون" }).click();
  await expect(page).toHaveURL(/\/student\/exams\/attempt\/[^/]+$/);
  await expect(page.getByText("سؤال ۱ از ۱", { exact: false })).toBeVisible();
  await page.getByRole("radio", { name: "goes", exact: true }).check();
  await expect(page.getByText("ذخیره شد", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "پایان و تحویل آزمون" }).click();
  await expect(page.getByText("قبول", { exact: true })).toBeVisible();
  await expect(page.locator("p").filter({ hasText: /^۱۰ \/ ۱۰$/ })).toBeVisible();
});

for (const [role, account, heading, section, label] of [
  ["teacher", teacher, "داشبورد من", "classes", "کلاس‌های من"],
  ["admin", admin, "داشبورد مدیریت", "requests", "درخواست‌ها و سرنخ‌ها"],
] as const) {
  test(role + " dashboard and " + section, async ({ page }) => {
    await page.goto("/login");
    await signIn(page, account);
    await expect(page).toHaveURL("/" + role);
    await expect(page.locator("h1")).toHaveText(heading);
    await openMenu(page);
    await page.locator('nav a[href="/' + role + "/" + section + '"]:visible').click();
    await expect(page).toHaveURL("/" + role + "/" + section);
    await expect(page.locator("h1")).toHaveText(label);
  });
}
