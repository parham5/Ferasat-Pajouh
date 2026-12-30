import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("speaking submission stays private until teacher grades and publishes", async ({ browser, page, baseURL }) => {
  test.setTimeout(80000);
  const teacher = await browser.newPage({ baseURL });
  try {
    const headers = { origin: baseURL! };
    const post = async (path: string, data: object, actor = teacher) => {
      const r = await actor.request.post("/api/v1/" + path, { headers, data });
      await expect(r).toBeOK();
      return r.json();
    };
    await post("auth/login", { identifier: "09140000002", password: process.env.SEED_TEACHER_PASSWORD! });
    await post("auth/login", { identifier: "09140000003", password: process.env.SEED_STUDENT_PASSWORD! }, page);
    const { classes } = await (await teacher.request.get("/api/v1/teacher/classes")).json();
    const group = classes.find((c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01");
    const { question } = await post("teacher/questions", {
      type: "SPEAKING",
      languageCode: "en",
      levelCode: "A2",
      skill: "SPEAKING",
      difficulty: "EASY",
      prompt: "Tell us about your day.",
      points: 10,
    });
    const { exam } = await post("teacher/exams", {
      title: "Speaking " + randomUUID(),
      classId: group.id,
      kind: "QUIZ",
      mode: "FIXED",
      durationMinutes: 10,
      passScore: 60,
      languageCode: "en",
      levelCode: "A2",
      questions: [{ questionId: question.id, points: 10 }],
      showResults: "MANUAL",
    });
    await post("teacher/exams/" + exam.id + "/publish", { isPublished: true });
    const { attempt } = await post("student/exams/" + exam.id + "/start", {}, page);
    const url = "/api/v1/student/attempts/" + attempt.id;
    const view = async () => (await page.request.get(url)).json();
    await page.goto("/en/student/exams/attempt/" + attempt.id);
    await page.locator('input[type="file"]').setInputFiles("tests/fixtures/demo-listening.wav");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const before = await view();
    expect(before.answers[0].autoScore).toBeUndefined();
    expect(before.answerReview).toBeNull();
    const file = "/api/files/" + before.answers[0].answer.fileId;
    expect((await teacher.request.get(file)).status()).toBe(404);
    await page.reload();
    await expect(page.locator("audio")).toHaveAttribute("src", file);
    page.once("dialog", (dialog) => dialog.accept());
    const submitted = page.waitForResponse("**/attempts/*/submit");
    await page.getByRole("button", { name: "Finish & submit" }).click();
    expect((await (await submitted).json()).score).toBeNull();
    await teacher.goto("/en/teacher/exams/" + exam.id);
    await teacher.getByRole("link", { name: "Review answers" }).click();
    await expect(teacher.locator("audio")).toHaveAttribute("src", file);
    const response = await teacher.request.get(file);
    await expect(response).toBeOK();
    expect(response.headers()["cache-control"]).toContain("no-store");
    const publishedCount = async () => (await (await page.request.get("/api/v1/student/roadmap")).json()).input.examsTaken;
    const priorCount = await publishedCount();
    await teacher.locator('[name="score"]').fill("8");
    await teacher.getByRole("button", { name: "Save", exact: true }).click();
    await expect(teacher.getByText("Saved", { exact: true })).toBeVisible();
    expect((await view()).attempt.score).toBeNull();
    expect(await publishedCount()).toBe(priorCount);
    await teacher.goto("/en/teacher/exams/" + exam.id);
    await teacher.getByRole("button", { name: "Publish results" }).click();
    await expect.poll(async () => (await view()).attempt.score).toBe(8);
    expect(await publishedCount()).toBe(priorCount + 1);
  } finally {
    await teacher.close();
  }
});
