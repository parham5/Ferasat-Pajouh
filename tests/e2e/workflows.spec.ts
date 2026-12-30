import { test, expect } from "@playwright/test";
import { randomInt, randomUUID } from "node:crypto";

test("admin approval issues a one-use reset and revokes existing sessions", async ({
  page,
  request,
  baseURL,
}) => {
  const headers = { origin: baseURL! };
  const identifier = "09" + randomInt(100000000, 999999999);
  const old = page.request;
  await expect(
    await old.post("/api/v1/auth/register", {
      headers,
      data: {
        mobile: identifier,
        firstName: "Test",
        lastName: "Recovery",
        password: process.env.SEED_STUDENT_PASSWORD! + "registration",
        acceptTerms: true,
      },
    }),
  ).toBeOK();
  await expect(
    await old.post("/api/v1/auth/recovery/request", {
      headers,
      data: { identifier },
    }),
  ).toBeOK();
  await expect(
    await request.post("/api/v1/auth/login", {
      headers,
      data: { identifier: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! },
    }),
  ).toBeOK();
  const list = async () =>
    (await (await request.get("/api/v1/admin/recoveries")).json()).recoveries;
  const recovery = (await list()).find(
    (r: { identifier: string }) => r.identifier === identifier,
  );
  const approved = await request.post(
    "/api/v1/admin/recoveries/" + recovery.id + "/approve",
    { headers, data: {} },
  );
  await expect(approved).toBeOK();
  const { token, path } = await approved.json();
  expect(path).toBe("/reset-password?token=" + token);
  expect((await list())[0]).not.toHaveProperty("tokenHash");
  const reset = () =>
    old.post("/api/v1/auth/recovery/complete", {
      headers,
      data: { token, newPassword: process.env.SEED_STUDENT_PASSWORD! + "changed" },
    });
  const responses = await Promise.all([reset(), reset()]);
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 400]);
  expect((await old.get("/api/v1/student/summary")).status()).toBe(401);
  await expect(
    await old.post("/api/v1/auth/login", {
      headers,
      data: { identifier, password: process.env.SEED_STUDENT_PASSWORD! + "changed" },
    }),
  ).toBeOK();
});

test("teacher reads submitted work, grades it and student sees feedback", async ({
  page,
  request,
  baseURL,
}) => {
  const headers = { origin: baseURL! };
  const teacher = page.request;
  await expect(
    await teacher.post("/api/v1/auth/login", {
      headers,
      data: { identifier: "09140000002", password: process.env.SEED_TEACHER_PASSWORD! },
    }),
  ).toBeOK();
  await expect(
    await request.post("/api/v1/auth/login", {
      headers,
      data: { identifier: "09140000003", password: process.env.SEED_STUDENT_PASSWORD! },
    }),
  ).toBeOK();
  const { classes } = await (
    await teacher.get("/api/v1/teacher/classes")
  ).json();
  const group = classes.find(
    (c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01",
  );
  const title = "Assignment " + randomUUID();
  const created = await teacher.post("/api/v1/teacher/assignments", {
    headers,
    data: {
      classId: group.id,
      title,
      description: "Write a sentence",
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      maxScore: 20,
      isPublished: true,
    },
  });
  await expect(created).toBeOK();
  const { assignment } = await created.json();
  const url = "/api/v1/student/assignments/" + assignment.id;
  const text = "I study in Tabriz.";
  const submit=()=>request.post(url + "/submit",{headers,data:{text}});
  const attempts=await Promise.all([submit(),submit()]);
  for(const response of attempts)await expect(response).toBeOK();
  expect(attempts.map(r=>r.status()).sort()).toEqual([200,201]);
  const game=await (await request.get("/api/v1/student/gamification")).json();
  expect(game.streak.activeToday).toBe(true);
  expect(game.xpLedger.filter((x:{reason:string})=>x.reason.includes(title))).toHaveLength(1);
  await page.goto("/en/teacher/assignments/" + assignment.id);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.locator('[name="grade"]').fill("17");
  await page.locator('[name="feedback"]').fill("Good work.");
  const graded = page.waitForResponse("**/submissions/*/grade");
  await page.getByRole("button", { name: "Save grade" }).click();
  expect((await graded).status()).toBe(200);
  expect((await submit()).status()).toBe(409);
  const data = await (await request.get(url)).json();
  expect(data.assignment.submissions[0]).toMatchObject({
    grade: 17,
    feedback: "Good work.",
    status: "GRADED",
  });
});
