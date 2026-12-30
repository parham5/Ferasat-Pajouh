import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

type Tx = Prisma.TransactionClient | typeof prisma;

/** Every class has one authorized group conversation containing its teacher and enrolled students. */
export async function ensureClassConversation(classId: string, client: Tx = prisma) {
  const cls = await client.classGroup.findUnique({
    where: { id: classId },
    include: { course: true, enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } }, select: { studentId: true } } },
  });
  if (!cls) return null;
  const memberIds = Array.from(new Set([cls.teacherId, ...cls.enrollments.map((e) => e.studentId)]));
  const existing = await client.conversation.findUnique({ where: { classId } });
  if (existing) {
    await client.conversationParticipant.createMany({ data: memberIds.map((userId) => ({ conversationId: existing.id, userId })), skipDuplicates: true });
    return existing;
  }
  return client.conversation.create({
    data: {
      type: "GROUP",
      classId,
      title: `${cls.course.titleEn} — ${cls.code}`,
      participants: { create: memberIds.map((userId) => ({ userId })) },
    },
  });
}

/** Finds or creates the support conversation between a student and an administrator. */
export async function ensureSupportConversation(studentId: string, client: Tx = prisma) {
  const admin = await client.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!admin) return null;
  const existing = await client.conversation.findFirst({
    where: { type: "DIRECT", AND: [{ participants: { some: { userId: studentId } } }, { participants: { some: { userId: admin.id } } }] },
  });
  if (existing) return existing;
  return client.conversation.create({
    data: { type: "DIRECT", title: "Academy support", participants: { create: [{ userId: studentId }, { userId: admin.id }] } },
  });
}

/** Finds or creates a direct conversation between a student and one of their own teachers. */
export async function ensureTeacherConversation(studentId: string, teacherId: string, client: Tx = prisma) {
  const authorized = await client.enrollment.findFirst({
    where: { studentId, status: { in: ["ACTIVE", "COMPLETED"] }, class: { teacherId } },
    select: { id: true },
  });
  if (!authorized) return null;
  const existing = await client.conversation.findFirst({
    where: { type: "DIRECT", AND: [{ participants: { some: { userId: studentId } } }, { participants: { some: { userId: teacherId } } }] },
  });
  if (existing) return existing;
  return client.conversation.create({
    data: { type: "DIRECT", title: "Student–teacher", participants: { create: [{ userId: studentId }, { userId: teacherId }] } },
  });
}
