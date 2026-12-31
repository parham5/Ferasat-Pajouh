import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("one seat admits only one of two concurrent enrollments", async ({
  request,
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
  const { classes, students: roster, enrollments } = await academic();
  const { teacherId, courseId, termId } = classes.find(
    (c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01",
  );
  const students=roster.filter((s:{id:string})=>!enrollments.some((e:{studentId:string;status:string;classId:string})=>e.studentId===s.id && e.status==="ACTIVE" && classes.some((c:{id:string;courseId:string})=>c.id===e.classId && c.courseId===courseId)));
  expect(students.length).toBeGreaterThanOrEqual(2);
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
  const responses = await Promise.all(
    [0, 1].map((i) =>
      request.post("/api/v1/admin/classes/" + id + "/enrollments", {
        headers,
        data: {
          studentId: students[i].id,
          amountRial: 250000, installmentReason: "Two agreed demonstration payments", exceptionNote: "Approved demonstration placement",
        },
      }),
    ),
  );
  expect(responses.map((r) => r.status()).sort()).toEqual([201, 409]);
  expect(
    (await (await academic()).classes.find((c: { id: string }) => c.id === id))
      ._count.enrollments,
  ).toBe(1);
});

test("request approval enforces prerequisites and issues one linked invoice", async ({ request, page, baseURL }) => {
  const headers = { origin: baseURL!, "x-forwarded-for": "192.0.2.21" };
  const post = async (api: typeof request, path: string, data: object) => {
    const response = await api.post("/api/v1/" + path, { headers, data });
    await expect(response).toBeOK();
    return response.json();
  };
  const student = page.request;
  await post(student, "auth/login", { identifier: "09140000105", password: process.env.SEED_STUDENT_PASSWORD! });
  await post(request, "auth/login", { identifier: "09140000001", password: process.env.SEED_ADMIN_PASSWORD! });
  const { classes, courses } = await (await request.get("/api/v1/admin/academic")).json();
  const { teacherId, termId } = classes.find((c: { code: string }) => c.code === "EN-A2-ADULTS-GRP-01");
  const courseId = courses.find((c: { levelCode: string; isPublished: boolean; prerequisites: unknown[] }) =>
    c.isPublished && c.levelCode === "C1" && c.prerequisites.length).id;
  const { class: group } = await post(request, "admin/classes", {
    courseId, teacherId, termId, code: randomUUID(), capacity: 4, mode: "GROUP",
    startDate: "2027-01-01", endDate: "2027-03-01",
  });
  const registration = await post(student, "student/requests/registration", { courseId, classId: group.id });
  const path = "admin/requests/registration/" + registration.request.id + "/decide";
  const data = { action: "APPROVE", createInvoice: true, amountRial: 250000 };
  const blocked = await request.post("/api/v1/" + path, { headers, data });
  expect((await blocked.json()).error).toBe("PREREQUISITE_NOT_MET");
  const issued = await post(request, path, { ...data, exceptionNote: "Verified placement result" });
  expect(issued.request.status).toBe("AWAITING_PAYMENT");
  expect(issued.enrollment).toBeUndefined();
  expect((await request.post("/api/v1/" + path, { headers, data:{action:"INSTALLMENT"} })).status()).toBe(400);
  const approval=await post(request,path,{action:"INSTALLMENT",installmentReason:"Two agreed demonstration payments"});
  expect(approval.request.status).toBe("CONFIRMED");
  expect((await request.post("/api/v1/" + path, { headers, data })).status()).toBe(409);
  const { invoices } = await (await request.get("/api/v1/admin/finance")).json();
  expect(invoices.filter((i: { enrollmentId: string }) => i.enrollmentId === approval.enrollment.id))
    .toEqual([expect.objectContaining({ id: approval.invoiceId, outstanding: 250000 })]);
  await expect(await request.delete("/api/v1/admin/enrollments/" + approval.enrollment.id, { headers })).toBeOK();
  const { conversations } = await (await student.get("/api/v1/student/conversations")).json();
  expect(conversations.some((c: { classId: string }) => c.classId === group.id)).toBe(false);
  const service = await post(student, "student/requests/service", { kind: "PRIVATE_CLASS", details: "Demo request" });
  const decide = "admin/requests/service/" + service.request.id + "/decide";
  await post(request, decide, { action: "APPROVE" });
  expect((await post(request, decide, { action: "COMPLETE" })).request.status).toBe("DONE");
});
