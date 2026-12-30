import { getAcademicPolicy } from "@/lib/services/settings";
import type { Prisma } from "@prisma/client";
import { ApiError } from "./core";

// Serialize seat allocation and capacity edits on the same PostgreSQL row.
// Count in a second statement so a waiting transaction sees the previous commit.
export async function lockClass(tx: Prisma.TransactionClient, classId: string) {
  const [group] = await tx.$queryRaw<
    { capacity: number; status: string; courseId: string; teacherId: string }[]
  >`SELECT capacity, status, "courseId", "teacherId" FROM "ClassGroup" WHERE id = ${classId} FOR UPDATE`;
  if (!group) throw new ApiError(404, "CLASS_NOT_FOUND");
  const occupied = await tx.enrollment.count({
    where: { classId, status: "ACTIVE" },
  });
  return { ...group, occupied };
}

export async function reserveSeat(
  tx: Prisma.TransactionClient,
  cls: { id: string; teacherId: string; courseId: string; course: { languageCode: string } },
  studentId: string,
  exceptionNote?: string,
) {
  const group = await lockClass(tx, cls.id);
  if (!["PLANNED", "ACTIVE"].includes(group.status))
    throw new ApiError(409, "CLASS_NOT_OPEN");
  if (group.teacherId !== cls.teacherId || group.courseId !== cls.courseId)
    throw new ApiError(409, "CLASS_CHANGED");
  const existing = await tx.enrollment.findUnique({
    where: { studentId_classId: { studentId, classId: cls.id } },
  });
  if (existing && existing.status !== "WITHDRAWN")
    throw new ApiError(409, "ALREADY_ENROLLED");
  if (group.occupied >= group.capacity) throw new ApiError(409, "CLASS_FULL");
  const required = await tx.coursePrerequisite.findMany({ where: { courseId: cls.courseId } });
  const passed = required.length ? await tx.enrollment.findMany({
    where: { studentId, status: "COMPLETED", passed: true, class: { course: { languageCode: cls.course.languageCode } } },
    select: { class: { select: { course: { select: { levelCode: true } } } } },
  }) : [];
  const levels = new Set(passed.map((row) => row.class.course.levelCode));
  const missingPrereqs = required.map((row) => row.requiredCode).filter((code) => !levels.has(code));
  if (missingPrereqs.length) {
    if (!exceptionNote) throw new ApiError(409, "PREREQUISITE_NOT_MET", { missing: missingPrereqs });
    if (!(await getAcademicPolicy()).allowAdminException) throw new ApiError(403, "EXCEPTIONS_DISABLED");
  }
  return { existing, missingPrereqs };
}
