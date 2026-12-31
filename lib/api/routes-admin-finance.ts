import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, audit, json, parseWith, rateLimit, route } from "@/lib/api/core";
import { addAdjustment, applyDiscountToInvoice, cancelInvoice, computeInvoiceState, createInvoice, recordPayment, reversePayment, FinanceError } from "@/lib/services/finance";
import { conversationMessages, listConversationsFor, sendConversationMessage } from "@/lib/api/messaging";
import { parseDateInput } from "@/lib/api/date-utils";

const adminOnly = ["ADMIN"] as const;

function rethrowFinance(error: unknown): never {
  if (error instanceof FinanceError) throw new ApiError(error.status, error.code);
  throw error;
}

async function financeSnapshot() {
  const [invoices, discounts, payments, students, terms, classes] = await Promise.all([
    prisma.invoice.findMany({ include: { student: { select: { id: true, firstName: true, lastName: true, mobile: true } }, term: { select: { id: true, nameFa: true, nameEn: true } }, payments: { orderBy: { paidAt: "desc" } }, adjustments: { orderBy: { createdAt: "desc" } }, redemption: { include: { code: { select: { code: true } } } } }, orderBy: { createdAt: "desc" }, take: 400 }),
    prisma.discountCode.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { redemptions: true } } } }),
    prisma.payment.findMany({ orderBy: { paidAt: "desc" }, take: 300, include: { invoice: { select: { number: true, title: true } }, student: { select: { firstName: true, lastName: true } } } }),
    prisma.user.findMany({ where: { role: "STUDENT" }, select: { id: true, firstName: true, lastName: true, mobile: true }, orderBy: { lastName: "asc" } }),
    prisma.academicTerm.findMany({ select: { id: true, nameFa: true, nameEn: true }, orderBy: { startDate: "desc" } }),
    prisma.classGroup.findMany({ select: { id: true, code: true, courseId: true, course: { select: { titleFa: true, titleEn: true, tuitionRial: true } } }, orderBy: { startDate: "desc" }, take: 100 }),
  ]);
  const rows = invoices.map((inv) => ({ ...inv, ...computeInvoiceState(inv) }));
  const active = rows.filter((r) => r.status !== "CANCELLED");
  const totals = {
    billed: active.reduce((s, r) => s + r.net, 0),
    paid: active.reduce((s, r) => s + r.paid, 0),
    outstanding: active.reduce((s, r) => s + r.outstanding, 0),
    overdue: active.filter((r) => r.outstanding > 0 && r.dueDate < new Date()).reduce((s, r) => s + r.outstanding, 0),
  };
  return { invoices: rows, discounts, payments, students, terms, classes, totals };
}

route("GET", "admin/finance", {
  auth: [...adminOnly],
  handler: async () => json(await financeSnapshot()),
});

route("POST", "admin/invoices", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(
      z.object({
        studentId: z.string().min(1).max(60),
        title: z.string().trim().min(2).max(160),
        amount: z.number().int().min(1).max(2_147_483_647),
        dueDate: z.string().min(4),
        termId: z.string().max(60).optional().or(z.literal("")),
        notes: z.string().trim().max(1000).optional().or(z.literal("")),
        discountCode: z.string().trim().max(40).optional().or(z.literal("")),
      }),
      body,
    );
    const dueDate = parseDateInput(input.dueDate);
    if (!dueDate) throw new ApiError(400, "VALIDATION_ERROR", { dueDate: "INVALID_DATE" });
    try {
      const result = await prisma.$transaction(async (tx) => {
        const result = await createInvoice(tx, { studentId: input.studentId, title: input.title, amount: input.amount, dueDate, termId: input.termId || null, notes: input.notes || null, discountCode: input.discountCode || null, createdBy: user!.id });
        await tx.notification.create({ data: { userId: input.studentId, type: "FINANCE", titleFa: "صورتحساب تازه صادر شد", titleEn: "New invoice issued", bodyFa: `${input.title} — مبلغ ${result.net.toLocaleString("fa-IR")} ریال`, bodyEn: `${input.title} — ${result.net.toLocaleString("en-US")} Rial`, link: "/student/finance" } });
        await tx.auditLog.create({ data: { actorId: user!.id, actorRole: user!.role, action: "FINANCE_INVOICE_CREATED", entityType: "Invoice", entityId: result.invoice.id, metadata: { amount: input.amount, discountCode: input.discountCode || null }, ip } });
        return result;
      });
      return json(result, 201);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/invoices/:id/discount", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ code: z.string().trim().min(2).max(40) }), body);
    try {
      const result = await prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: params.id } });
        const updated = await applyDiscountToInvoice(tx, invoice.id, input.code, invoice.studentId);
        if(updated.status==="PAID") await (await import("./registration")).settleRequest(tx,invoice.id,user!.id,ip);
        return { invoice: updated };
      },{timeout:30000});
      await audit({ actorId: user!.id, actorRole: user!.role, action: "FINANCE_DISCOUNT_APPLIED", entityType: "Invoice", entityId: params.id, metadata: { code: input.code.toUpperCase() }, ip });
      return json(result);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/invoices/:id/adjustments", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ amount: z.number().int().min(-2_147_483_647).max(2_147_483_647), reason: z.string().trim().min(3).max(500) }), body);
    try {
      const result = await addAdjustment({ ip, invoiceId: params.id, amount: input.amount, reason: input.reason, actorId: user!.id });
      return json(result);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/invoices/:id/cancel", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ reason: z.string().trim().max(500).optional().or(z.literal("")) }), body ?? {});
    try {
      const result = await cancelInvoice({ ip, invoiceId: params.id, actorId: user!.id, reason: input.reason || undefined });
      return json(result);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/invoices/:id/payments", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        amount: z.number().int().min(1).max(2_147_483_647),
        method: z.enum(["CASH", "POS_CARD", "BANK_TRANSFER"]),
        idempotencyKey: z.string().min(8).max(100),
        paidAt: z.string().optional(),
        note: z.string().trim().max(500).optional().or(z.literal("")),
      }),
      body,
    );
    const paidAt = input.paidAt ? parseDateInput(input.paidAt) : undefined;
    if (input.paidAt && !paidAt) throw new ApiError(400, "VALIDATION_ERROR", { paidAt: "INVALID_DATE" });
    try {
      const result = await recordPayment({ ip, invoiceId: params.id, amount: input.amount, method: input.method, idempotencyKey: input.idempotencyKey, actorId: user!.id, paidAt: paidAt ?? undefined, note: input.note || null });
      return json({ payment: result.payment, duplicate: result.duplicate, status: result.status, net: result.net, paid: result.paid, outstanding: result.outstanding }, result.duplicate ? 200 : 201);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/payments/:id/reverse", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ reason: z.string().trim().min(3).max(500) }), body);
    try {
      const result = await reversePayment({ ip, paymentId: params.id, reason: input.reason, actorId: user!.id });
      return json(result);
    } catch (error) {
      rethrowFinance(error);
    }
  },
});

route("POST", "admin/discounts", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(
      z.object({
        code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/),
        description: z.string().trim().max(300).optional().or(z.literal("")),
        type: z.enum(["PERCENT", "FIXED"]),
        value: z.number().int().min(1).max(2_147_483_647),
        maxUses: z.number().int().min(1).max(100000).nullable().optional(),
        expiresAt: z.string().nullable().optional().or(z.literal("")),
        isActive: z.boolean().default(true),
      }),
      body,
    );
    if (input.type === "PERCENT" && input.value > 100) throw new ApiError(400, "VALIDATION_ERROR", { value: "PERCENT_OVER_100" });
    const expiresAt = input.expiresAt ? parseDateInput(input.expiresAt) : null;
    if (input.expiresAt && !expiresAt) throw new ApiError(400, "VALIDATION_ERROR", { expiresAt: "INVALID_DATE" });
    const discount = await prisma.discountCode.create({ data: { code: input.code.toUpperCase(), description: input.description || null, type: input.type, value: input.value, maxUses: input.maxUses ?? null, expiresAt, isActive: input.isActive } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "FINANCE_DISCOUNT_CREATED", entityType: "DiscountCode", entityId: discount.id, metadata: { code: discount.code }, ip });
    return json({ discount }, 201);
  },
});

route("PATCH", "admin/discounts/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ isActive: z.boolean().optional(), description: z.string().trim().max(300).optional().or(z.literal("")), maxUses: z.number().int().min(1).max(100000).nullable().optional() }), body);
    const discount = await prisma.discountCode.update({ where: { id: params.id }, data: { ...input, ...(input.description !== undefined ? { description: input.description || null } : {}) } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "FINANCE_DISCOUNT_UPDATED", entityType: "DiscountCode", entityId: discount.id, metadata: { isActive: discount.isActive }, ip });
    return json({ discount });
  },
});

// ---------- Support tickets ----------

route("GET", "admin/tickets", {
  auth: [...adminOnly],
  handler: async ({ query }) => {
    const status = query.get("status");
    const where = status && ["OPEN", "ANSWERED", "CLOSED"].includes(status) ? { status: status as "OPEN" | "ANSWERED" | "CLOSED" } : {};
    const tickets = await prisma.supportTicket.findMany({ where, orderBy: { updatedAt: "desc" }, take: 200, include: { user: { select: { id: true, firstName: true, lastName: true, role: true, mobile: true } }, replies: { orderBy: { createdAt: "asc" }, include: { author: { select: { firstName: true, lastName: true, role: true } } } } } });
    return json({ tickets });
  },
});

route("POST", "admin/tickets/:id/replies", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ body: z.string().trim().min(1).max(3000), status: z.enum(["OPEN", "ANSWERED", "CLOSED"]).optional() }), body);
    const ticket = await prisma.supportTicket.findUnique({ where: { id: params.id } });
    if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND");
    const [reply] = await prisma.$transaction([
      prisma.ticketReply.create({ data: { ticketId: ticket.id, authorId: user!.id, body: input.body } }),
      prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: input.status ?? "ANSWERED" } }),
      prisma.notification.create({ data: { userId: ticket.userId, type: "SYSTEM", titleFa: "پاسخ پشتیبانی برای درخواست شما", titleEn: "Support replied to your ticket", bodyFa: input.body.slice(0, 300), bodyEn: input.body.slice(0, 300), link: "/student/support" } }),
    ]);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SUPPORT_TICKET_REPLIED", entityType: "SupportTicket", entityId: ticket.id, ip });
    return json({ reply }, 201);
  },
});

route("PATCH", "admin/tickets/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ status: z.enum(["OPEN", "ANSWERED", "CLOSED"]).optional(), priority: z.enum(["LOW", "NORMAL", "HIGH"]).optional() }), body);
    const ticket = await prisma.supportTicket.update({ where: { id: params.id }, data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SUPPORT_TICKET_UPDATED", entityType: "SupportTicket", entityId: ticket.id, metadata: input, ip });
    return json({ ticket });
  },
});

// ---------- Conversations oversight & support ----------

route("GET", "admin/conversations", {
  auth: [...adminOnly],
  handler: async ({ user }) => {
    const conversations = await listConversationsFor(user!.id, { all: true });
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, firstName: true, lastName: true } });
    return json({ conversations, admins });
  },
});

route("POST", "admin/conversations/start", {
  auth: [...adminOnly],
  handler: async ({ user, body }) => {
    const input = parseWith(z.object({ studentId: z.string().min(1).max(60), body: z.string().trim().min(1).max(4000) }), body);
    const student = await prisma.user.findFirst({ where: { id: input.studentId, role: "STUDENT" } });
    if (!student) throw new ApiError(404, "STUDENT_NOT_FOUND");
    let conversation = await prisma.conversation.findFirst({ where: { type: "DIRECT", AND: [{ participants: { some: { userId: input.studentId } } }, { participants: { some: { userId: user!.id } } }] } });
    if (!conversation) conversation = await prisma.conversation.create({ data: { type: "DIRECT", title: "Academy support", participants: { create: [{ userId: input.studentId }, { userId: user!.id }] } } });
    else await prisma.conversationParticipant.createMany({ data: [{ conversationId: conversation.id, userId: user!.id }, { conversationId: conversation.id, userId: input.studentId }], skipDuplicates: true });
    const message = await sendConversationMessage({ conversationId: conversation.id, senderId: user!.id, senderRole: "ADMIN", body: input.body });
    return json({ conversationId: conversation.id, message }, 201);
  },
});

route("GET", "admin/conversations/:id/messages", {
  auth: [...adminOnly],
  handler: async ({ user, params }) => {
    await prisma.conversationParticipant.createMany({ data: [{ conversationId: params.id, userId: user!.id }], skipDuplicates: true });
    return json(await conversationMessages(params.id, user!.id, true));
  },
});

route("POST", "admin/conversations/:id/messages", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    await rateLimit(`message:${user!.id}`, 120, 600);
    const input = parseWith(z.object({ body: z.string().trim().min(1).max(4000), fileId: z.string().min(1).max(60).optional().nullable() }), body);
    const message = await sendConversationMessage({ conversationId: params.id, senderId: user!.id, senderRole: "ADMIN", body: input.body, fileId: input.fileId, ip });
    return json({ message }, 201);
  },
});

// ---------- Gamification administration ----------

route("GET", "admin/gamification", {
  auth: [...adminOnly],
  handler: async () => {
    const [missions, achievements, items, events, surveys, leaderboard, statsAggregate] = await Promise.all([
      prisma.mission.findMany({ orderBy: [{ period: "asc" }, { createdAt: "asc" }] }),
      prisma.achievement.findMany({ orderBy: { threshold: "asc" } }),
      prisma.gameItem.findMany({ orderBy: [{ kind: "asc" }, { priceCoins: "asc" }] }),
      prisma.seasonalEvent.findMany({ orderBy: { startsAt: "desc" } }),
      prisma.survey.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { responses: true } } } }),
      prisma.studentProfile.findMany({ orderBy: { xp: "desc" }, take: 20, include: { user: { select: { id: true, firstName: true, lastName: true } } } }),
      prisma.studentProfile.aggregate({ _sum: { xp: true, coins: true }, _avg: { xp: true }, _count: true }),
    ]);
    const distribution = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(async (level) => ({ level, count: await prisma.studentProfile.count({ where: { level } }) })));
    return json({ missions, achievements, items, events, surveys, leaderboard, stats: { totalStudents: statsAggregate._count, xpSum: statsAggregate._sum.xp ?? 0, coinsSum: statsAggregate._sum.coins ?? 0, avgXp: Math.round(statsAggregate._avg.xp ?? 0), distribution } });
  },
});

route("POST", "admin/missions", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/), titleFa: z.string().trim().min(2).max(120), titleEn: z.string().trim().min(2).max(120), descriptionFa: z.string().trim().min(2).max(500), descriptionEn: z.string().trim().min(2).max(500), period: z.enum(["DAILY", "WEEKLY", "SEASONAL", "ONBOARDING"]), eventType: z.string().trim().min(2).max(40), target: z.number().int().min(1).max(1000), rewardXp: z.number().int().min(0).max(10000), rewardCoins: z.number().int().min(0).max(10000), isActive: z.boolean().default(true) }), body);
    const mission = await prisma.mission.create({ data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_MISSION_CREATED", entityType: "Mission", entityId: mission.id, ip });
    return json({ mission }, 201);
  },
});

route("PATCH", "admin/missions/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(z.object({ titleFa: z.string().trim().min(2).max(120).optional(), titleEn: z.string().trim().min(2).max(120).optional(), descriptionFa: z.string().trim().min(2).max(500).optional(), descriptionEn: z.string().trim().min(2).max(500).optional(), target: z.number().int().min(1).max(1000).optional(), rewardXp: z.number().int().min(0).max(10000).optional(), rewardCoins: z.number().int().min(0).max(10000).optional(), isActive: z.boolean().optional() }), body);
    const mission = await prisma.mission.update({ where: { id: params.id }, data: input });
    return json({ mission });
  },
});

route("POST", "admin/achievements", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/), titleFa: z.string().trim().min(2).max(120), titleEn: z.string().trim().min(2).max(120), descriptionFa: z.string().trim().min(2).max(500), descriptionEn: z.string().trim().min(2).max(500), icon: z.string().trim().max(30).default("star"), xpReward: z.number().int().min(0).max(100000), coinReward: z.number().int().min(0).max(100000), isHidden: z.boolean().default(false), conditionType: z.string().trim().min(2).max(40), threshold: z.number().int().min(1).max(100000), isActive: z.boolean().default(true) }), body);
    const achievement = await prisma.achievement.create({ data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_ACHIEVEMENT_CREATED", entityType: "Achievement", entityId: achievement.id, ip });
    return json({ achievement }, 201);
  },
});

route("PATCH", "admin/achievements/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(z.object({ titleFa: z.string().trim().min(2).max(120).optional(), titleEn: z.string().trim().min(2).max(120).optional(), descriptionFa: z.string().trim().min(2).max(500).optional(), descriptionEn: z.string().trim().min(2).max(500).optional(), xpReward: z.number().int().min(0).max(100000).optional(), coinReward: z.number().int().min(0).max(100000).optional(), isHidden: z.boolean().optional(), isActive: z.boolean().optional(), threshold: z.number().int().min(1).max(100000).optional() }), body);
    const achievement = await prisma.achievement.update({ where: { id: params.id }, data: input });
    return json({ achievement });
  },
});

route("POST", "admin/items", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ slug: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/), nameFa: z.string().trim().min(2).max(100), nameEn: z.string().trim().min(2).max(100), descriptionFa: z.string().trim().max(500).optional().or(z.literal("")), descriptionEn: z.string().trim().max(500).optional().or(z.literal("")), kind: z.enum(["AVATAR_ITEM", "THEME", "FRAME", "TITLE", "CHEST"]), slot: z.enum(["HAIR", "OUTFIT", "ACCESSORY", "HAT", "BACKGROUND", "FRAME", "THEME", "TITLE", "CHEST"]), rarity: z.enum(["COMMON", "RARE", "EPIC", "LEGENDARY"]).default("COMMON"), priceCoins: z.number().int().min(0).max(1_000_000).nullable().optional(), cssValue: z.string().trim().max(200).optional().or(z.literal("")), icon: z.string().trim().max(30).optional().or(z.literal("")), isActive: z.boolean().default(true) }), body);
    const item = await prisma.gameItem.create({ data: { ...input, descriptionFa: input.descriptionFa || null, descriptionEn: input.descriptionEn || null, cssValue: input.cssValue || null, icon: input.icon || null, priceCoins: input.priceCoins ?? null } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_ITEM_CREATED", entityType: "GameItem", entityId: item.id, ip });
    return json({ item }, 201);
  },
});

route("PATCH", "admin/items/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(z.object({ nameFa: z.string().trim().min(2).max(100).optional(), nameEn: z.string().trim().min(2).max(100).optional(), priceCoins: z.number().int().min(0).max(1_000_000).nullable().optional(), isActive: z.boolean().optional(), rarity: z.enum(["COMMON", "RARE", "EPIC", "LEGENDARY"]).optional() }), body);
    const item = await prisma.gameItem.update({ where: { id: params.id }, data: input });
    return json({ item });
  },
});

route("POST", "admin/events", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ slug: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/), titleFa: z.string().trim().min(2).max(120), titleEn: z.string().trim().min(2).max(120), descriptionFa: z.string().trim().min(2).max(1000), descriptionEn: z.string().trim().min(2).max(1000), theme: z.enum(["spring", "summer", "autumn", "winter", "yaldā", "nowruz"]).default("spring"), startsAt: z.string().min(4), endsAt: z.string().min(4), isActive: z.boolean().default(true) }), body);
    const startsAt = parseDateInput(input.startsAt);
    const endsAt = parseDateInput(input.endsAt);
    if (!startsAt || !endsAt || endsAt <= startsAt) throw new ApiError(400, "VALIDATION_ERROR", { endsAt: "MUST_BE_AFTER_START" });
    const event = await prisma.seasonalEvent.create({ data: { slug: input.slug, titleFa: input.titleFa, titleEn: input.titleEn, descriptionFa: input.descriptionFa, descriptionEn: input.descriptionEn, theme: input.theme, startsAt, endsAt, isActive: input.isActive } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_EVENT_CREATED", entityType: "SeasonalEvent", entityId: event.id, ip });
    return json({ event }, 201);
  },
});

route("PATCH", "admin/events/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(z.object({ isActive: z.boolean().optional(), titleFa: z.string().trim().min(2).max(120).optional(), titleEn: z.string().trim().min(2).max(120).optional() }), body);
    const event = await prisma.seasonalEvent.update({ where: { id: params.id }, data: input });
    return json({ event });
  },
});

// ---------- Direct notifications from administration ----------

route("POST", "admin/notifications", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ target: z.string().trim().min(1).max(120), type: z.enum(["SYSTEM", "CLASS", "EXAM", "ASSIGNMENT", "GRADE", "FINANCE", "ACHIEVEMENT", "SOCIAL"]).default("SYSTEM"), titleFa: z.string().trim().min(2).max(160), titleEn: z.string().trim().min(2).max(160), bodyFa: z.string().trim().min(2).max(2000), bodyEn: z.string().trim().min(2).max(2000), link: z.string().trim().max(300).optional().or(z.literal("")) }), body);
    let userIds: string[] = [];
    if (input.target === "ALL") userIds = (await prisma.user.findMany({ where: { status: "ACTIVE" }, select: { id: true } })).map((u) => u.id);
    else if (input.target === "STUDENTS") userIds = (await prisma.user.findMany({ where: { role: "STUDENT", status: "ACTIVE" }, select: { id: true } })).map((u) => u.id);
    else if (input.target === "TEACHERS") userIds = (await prisma.user.findMany({ where: { role: "TEACHER", status: "ACTIVE" }, select: { id: true } })).map((u) => u.id);
    else if (input.target.startsWith("CLASS:")) userIds = (await prisma.enrollment.findMany({ where: { classId: input.target.slice(6), status: "ACTIVE" }, select: { studentId: true } })).map((e) => e.studentId);
    else if (input.target.startsWith("USER:")) {
      const exists = await prisma.user.findUnique({ where: { id: input.target.slice(5) }, select: { id: true } });
      if (exists) userIds = [exists.id];
    } else throw new ApiError(400, "INVALID_TARGET");
    if (userIds.length === 0) throw new ApiError(400, "NO_RECIPIENTS");
    const link = input.link ? (input.link.startsWith("/") && !input.link.startsWith("//") ? input.link : null) : null;
    const result = await prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, type: input.type, titleFa: input.titleFa, titleEn: input.titleEn, bodyFa: input.bodyFa, bodyEn: input.bodyEn, link })) });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ADMIN_NOTIFICATION_SENT", entityType: "Notification", metadata: { target: input.target, count: result.count }, ip });
    return json({ count: result.count }, 201);
  },
});
