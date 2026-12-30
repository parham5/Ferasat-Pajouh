import { prisma } from "@/lib/db";

/** Report cards, grade reviews and certificates for administrator oversight. */
export async function evaluationList() {
  const [reportCards, reviews, certificates, students, classes, progressions] = await Promise.all([
    prisma.reportCard.findMany({ include: { student: { select: { id: true, firstName: true, lastName: true } }, class: { select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } } } } }, orderBy: { updatedAt: "desc" }, take: 300 }),
    prisma.gradeReviewRequest.findMany({ include: { reportCard: { select: { id: true, termLabelFa: true, termLabelEn: true, overall: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.certificate.findMany({ include: { student: { select: { id: true, firstName: true, lastName: true, nationalId: true } } }, orderBy: { issueDate: "desc" }, take: 300 }),
    prisma.user.findMany({ where: { role: "STUDENT" }, select: { id: true, firstName: true, lastName: true, mobile: true }, orderBy: { lastName: "asc" } }),
    prisma.classGroup.findMany({ select: { id: true, code: true, status: true, course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } }, _count: { select: { enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } } } } } }, orderBy: { startDate: "desc" } }),
    prisma.progressionRecord.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const attemptIds = reviews.filter((r) => r.attemptId).map((r) => r.attemptId as string);
  const attempts = attemptIds.length ? await prisma.examAttempt.findMany({ where: { id: { in: attemptIds } }, select: { id: true, examId: true, score: true, maxScore: true, exam: { select: { title: true, classId: true } } } }) : [];
  const attemptMap = new Map(attempts.map((a) => [a.id, a]));
  const studentMap = new Map(students.map((s) => [s.id, s]));
  return {
    reportCards,
    reviews: reviews.map((r) => ({ ...r, student: studentMap.get(r.studentId) ?? null, attempt: r.attemptId ? attemptMap.get(r.attemptId) ?? null : null })),
    certificates,
    students,
    classes,
    progressions,
  };
}

/** Generates the next sequential certificate number and an unguessable verification code. */
export function certificateIdentity(languageCode: string, levelCode: string, sequence: number) {
  const year = new Date().getFullYear();
  const certificateNumber = `FP-${year}-${languageCode.toUpperCase()}-${levelCode.toUpperCase()}-${String(sequence).padStart(4, "0")}`;
  const { randomBytes } = require("node:crypto") as typeof import("node:crypto");
  const verificationCode = `FP-${randomBytes(5).toString("hex").toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
  return { certificateNumber, verificationCode };
}
