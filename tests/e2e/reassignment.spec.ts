import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("a reassigned class revokes the original teacher’s exam access", async ({
  request,
  page,
  baseURL,
}) => {
  const headers = { origin: baseURL! };
  await expect(
    await request.post("/api/v1/auth/login", {
      headers,
      data: { identifier: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! },
    }),
  ).toBeOK();
  const academic = async () =>
    await (await request.get("/api/v1/admin/academic")).json();
  const { classes, teachers } = await academic();
  const { teacherId, courseId, termId } = classes.find(
    (c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01",
  );
  const created = await request.post("/api/v1/admin/classes", {
    headers,
    data: {
      code: randomUUID(),
      teacherId,
      courseId,
      termId,
      capacity: 1,
      mode: "GROUP",
      startDate: "2027-01-01",
      endDate: "2027-03-01",
    },
  });
  await expect(created).toBeOK();
  const id = (await created.json()).class.id;
  const replacement = teachers.find((t: { id: string }) => t.id !== teacherId);
  const teacher = { mobile: "09140000002", password: process.env.SEED_TEACHER_PASSWORD! };
  async function post(path: string, data: object) {
    const response = await page.request.post("/api/v1/" + path, {
      headers: { origin: new URL(baseURL!).origin },
      data,
    });
    await expect(response).toBeOK();
    return response.json();
  }
  await post("auth/login", {
    identifier: teacher.mobile,
    password: teacher.password,
  });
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
  const title = "E2E Grammar Check " + randomUUID();
  const { exam } = await post("teacher/exams", {
    title,
    languageCode: "en",
    levelCode: "A2",
    kind: "QUIZ",
    mode: "FIXED",
    classId: id,
    durationMinutes: 10,
    passScore: 60,
    questions: [{ questionId: question.id, points: 10 }],
    showResults: "IMMEDIATELY",
  });
  const path = "/api/v1/teacher/exams/" + exam.id;
  await expect(await page.request.get(path)).toBeOK();
  await expect(
    await request.patch("/api/v1/admin/classes/" + id, {
      headers,
      data: { teacherId: replacement.id },
    }),
  ).toBeOK();
  expect((await page.request.get(path)).status()).toBe(403);
  const list = await (await page.request.get("/api/v1/teacher/exams")).json();
  expect(list.exams.some((e: { id: string }) => e.id === exam.id)).toBe(false);
  expect(
    (
      await page.request.post(path + "/publish", {
        headers: { origin: new URL(baseURL!).origin },
        data: { isPublished: true },
      })
    ).status(),
  ).toBe(403);
  await post("auth/login", {
    identifier: "09140000004",
    password: teacher.password,
  });
  await expect(await page.request.get(path)).toBeOK();
  await post("teacher/exams/" + exam.id + "/publish", { isPublished: true });
});
