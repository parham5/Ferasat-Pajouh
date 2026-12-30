import { prisma } from "@/lib/db";
import { ApiError, audit } from "@/lib/api/core";

export async function listConversationsFor(userId: string, opts: { all?: boolean } = {}) {
  const where = opts.all ? {} : { participants: { some: { userId } } };
  const conversations = await prisma.conversation.findMany({
    where,
    orderBy: { lastMessageAt: "desc" },
    include: {
      class: { select: { id: true, code: true } },
      participants: { include: { user: { select: { id: true, role: true, firstName: true, lastName: true } } } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, include: { sender: { select: { firstName: true, lastName: true } } } },
    },
  });
  const rows = [];
  for (const c of conversations) {
    const part = c.participants.find((p) => p.userId === userId);
    const unread = await prisma.message.count({
      where: { conversationId: c.id, senderId: { not: userId }, ...(part?.lastReadAt ? { createdAt: { gt: part.lastReadAt } } : {}) },
    });
    rows.push({ ...c, unread });
  }
  return rows;
}

export async function conversationMessages(conversationId: string, userId: string, allowAny = false) {
  const part = await prisma.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId } } });
  if (!part && !allowAny) throw new ApiError(403, "NOT_PARTICIPANT");
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 300,
    include: { sender: { select: { id: true, role: true, firstName: true, lastName: true } }, file: { select: { id: true, originalName: true, mime: true, size: true } } },
  });
  // Only acknowledge the newest message actually returned to this reader.
  const latest = messages[0]?.createdAt;
  if (part && latest && (!part.lastReadAt || part.lastReadAt < latest)) {
    await prisma.$transaction(async tx => {
      const updated = await tx.conversationParticipant.updateMany({
        where: { conversationId, userId, OR: [{ lastReadAt: null }, { lastReadAt: { lt: latest } }] },
        data: { lastReadAt: latest },
      });
      if (updated.count) {
        await tx.$executeRaw`SELECT pg_notify('fp_inbox', p."userId") FROM "ConversationParticipant" p
          WHERE p."conversationId" = ${conversationId} AND p."userId" <> ${userId}
          AND EXISTS (SELECT 1 FROM "Message" m WHERE m."conversationId" = p."conversationId"
          AND m."senderId" = p."userId" AND m."createdAt" <= ${latest} AND m."createdAt" > ${part.lastReadAt ?? new Date(0)})`;
      }
    });
  }
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { class: { select: { id: true, code: true } }, participants: { include: { user: { select: { id: true, role: true, firstName: true, lastName: true } } } } },
  });
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  return {
    conversation,
    messages: messages.reverse().map(message => ({
      ...message,
      mine: message.senderId === userId,
      read: message.senderId === userId && conversation.participants.some(
        p => p.userId !== userId && p.lastReadAt && p.lastReadAt >= message.createdAt,
      ),
    })),
  };
}

export async function sendConversationMessage(input: { conversationId: string; senderId: string; senderRole: "STUDENT" | "TEACHER" | "ADMIN"; body: string; fileId?: string | null; ip?: string }) {
  const conversation = await prisma.conversation.findUnique({ where: { id: input.conversationId }, include: { participants: true } });
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  let isParticipant = conversation.participants.some((p) => p.userId === input.senderId);
  if (!isParticipant && input.senderRole === "ADMIN") {
    // Administrators may join an existing conversation to answer a support or oversight request.
    await prisma.conversationParticipant.createMany({ data: [{ conversationId: conversation.id, userId: input.senderId }], skipDuplicates: true });
    isParticipant = true;
  }
  if (!isParticipant) throw new ApiError(403, "NOT_PARTICIPANT");
  if (input.fileId) {
    const file = await prisma.fileAsset.findUnique({ where: { id: input.fileId } });
    if (!file) throw new ApiError(404, "FILE_NOT_FOUND");
    if (file.ownerId !== input.senderId) throw new ApiError(403, "ATTACHMENT_NOT_OWNED");
  }
  const message = await prisma.$transaction(async (tx) => {
    const row = await tx.message.create({
      data: { conversationId: conversation.id, senderId: input.senderId, body: input.body, fileId: input.fileId || null },
      include: { sender: { select: { id: true, firstName: true, lastName: true, role: true } }, file: { select: { id: true, originalName: true, mime: true, size: true } } },
    });
    await tx.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: new Date() } });
    await tx.conversationParticipant.updateMany({ where: { conversationId: conversation.id, userId: input.senderId }, data: { lastReadAt: new Date() } });
    const recipients = conversation.participants.map((p) => p.userId).filter((id) => id !== input.senderId);
    for (const recipient of recipients) {
      const target = await tx.user.findUnique({ where: { id: recipient }, select: { role: true } });
      const path = target?.role === "STUDENT" ? "/student/messages" : target?.role === "TEACHER" ? "/teacher/messages" : "/admin/messages";
      await tx.notification.create({
        data: {
          userId: recipient,
          type: "MESSAGE",
          titleFa: "پیام تازه",
          titleEn: "New message",
          bodyFa: `پیام تازه‌ای در «${conversation.title ?? "گفت‌وگو"}» دارید.`,
          bodyEn: `You have a new message in “${conversation.title ?? "a conversation"}”.`,
          link: `${path}?conversation=${conversation.id}`,
        },
      });
    }
    return row;
  });
  await audit({ actorId: input.senderId, actorRole: input.senderRole, action: "MESSAGE_SENT", entityType: "Message", entityId: message.id, metadata: { conversationId: conversation.id }, ip: input.ip });
  return message;
}

export async function notifyClassStudents(classId: string, input: { titleFa: string; titleEn: string; bodyFa: string; bodyEn: string; link: string; type?: "CLASS" | "EXAM" | "ASSIGNMENT" | "GRADE" | "SYSTEM" }) {
  const enrollments = await prisma.enrollment.findMany({ where: { classId, status: "ACTIVE" }, select: { studentId: true } });
  if (enrollments.length === 0) return 0;
  await prisma.notification.createMany({
    data: enrollments.map((e) => ({ userId: e.studentId, type: input.type ?? "CLASS", titleFa: input.titleFa, titleEn: input.titleEn, bodyFa: input.bodyFa, bodyEn: input.bodyEn, link: input.link })),
  });
  return enrollments.length;
}
