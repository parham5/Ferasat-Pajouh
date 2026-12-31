import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("admin manages prerequisites, reference levels and course completion", async ({ request, baseURL }) => {
  test.setTimeout(60000);
  const headers = { origin: baseURL! };
  const post = async (path: string, data: object) => {
    const response = await request.post("/api/v1/" + path, { headers, data });
    await expect(response).toBeOK();
    return response.json();
  };
  const patch = async (path: string, data: object) => {
    const response = await request.patch("/api/v1/" + path, { headers, data });
    await expect(response).toBeOK();
    return response.json();
  };
  await post("auth/login", { identifier: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! });
  const academic = async () => await (await request.get("/api/v1/admin/academic")).json();
  const before = await academic();
  const { teacherId, termId } = before.classes.find(
    (c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01",
  );
  const slug = "e2e-" + randomUUID();
  const created = await post("admin/courses", {
    languageCode: "en",
    levelCode: "B1",
    ageGroup: "ADULTS",
    format: "GROUP",
    slug,
    titleFa: "دورهٔ آزمایشی",
    titleEn: "Test course",
    summaryFa: "خلاصهٔ آزمایشی دوره",
    summaryEn: "Test course summary",
    capacity: 6,
    isPublished: false,
    prerequisiteLevels: ["A1", "A2"],
  });
  const courseDbId = created.course.id;
  const codesOf = async () => {
    const data = await academic();
    const row = data.courses.find((c: { id: string }) => c.id === courseDbId);
    return row.prerequisites.map((p: { requiredCode: string }) => p.requiredCode).sort();
  };
  expect(await codesOf()).toEqual(["A1", "A2"]);
  await patch("admin/courses/" + courseDbId, { prerequisiteLevels: ["A2"] });
  expect(await codesOf()).toEqual(["A2"]);

  const language = before.languages.find((l: { code: string }) => l.code === "tr");
  await patch("admin/languages/tr", { nameFa: language.nameFa, nameEn: language.nameEn, isActive: language.isActive });
  const level = before.levels.find((l: { code: string }) => l.code === "A1");
  const updatedLevel = await patch("admin/levels/A1", {
    nameFa: level.nameFa,
    nameEn: level.nameEn,
    canFa: level.canFa,
    canEn: level.canEn,
  });
  expect(updatedLevel.level.code).toBe("A1");

  const classCode = "E2E-" + randomUUID();
  const classCreated = await post("admin/classes", {
    code: classCode,
    teacherId,
    courseId:courseDbId,
    termId,
    capacity: 5,
    mode: "GROUP",
    startDate: "2027-01-01",
    endDate: "2027-03-01",
  });
  const studentId=before.students.find((s:{id:string})=>!before.enrollments.some((e:{studentId:string;passed:boolean})=>e.studentId===s.id && e.passed)).id;
  const blocked=await request.post("/api/v1/admin/classes/"+classCreated.class.id+"/enrollments",{headers,data:{studentId}});
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).error).toBe("PREREQUISITE_NOT_MET");
  const enrollment = await post("admin/classes/" + classCreated.class.id + "/enrollments", {
    studentId,
    amountRial: 250000, installmentReason: "Two agreed demonstration payments", exceptionNote: "Approved demonstration placement",
  });
  await post("admin/enrollments/" + enrollment.enrollment.id + "/complete", {
    finalGrade: 85,
    issueCertificate: false,
  });
  const issue=()=>request.post("/api/v1/admin/certificates",{headers,data:{studentId,classId:classCreated.class.id}});
  const issued=await Promise.all([issue(),issue()]);
  expect(issued.map(r=>r.status()).sort()).toEqual([201,409]);
  const {certificate}=await issued.find(r=>r.status()===201)!.json();
  const verify=async()=> (await (await request.get("/api/v1/public/certificates/"+certificate.verificationCode)).json()).certificate;
  expect((await verify()).status).toBe("VALID");
  const prefix="admin/certificates/"+certificate.id;
  await post(prefix+"/revoke",{reason:"Correction"});
  expect((await verify()).status).toBe("REVOKED");
  const replacement=await post(prefix+"/reissue",{reason:"Corrected"});
  expect(replacement.certificate.version).toBe(2);
  expect((await verify()).status).toBe("SUPERSEDED");
  const after = await academic();
  expect(after.enrollments.find((e: { id: string }) => e.id === enrollment.enrollment.id)).toMatchObject({
    status: "COMPLETED",
    finalGrade: 85,
    passed: true,
  });
});
