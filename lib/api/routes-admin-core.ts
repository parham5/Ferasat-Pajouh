import { reserveSeat } from "./enrollment";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, hashToken } from "@/lib/auth/password";
import { ApiError, audit, json, parseWith, rateLimit, route } from "@/lib/api/core";
import { passwordSchema, validateIranMobile, validateNationalId } from "@/lib/validation";
import { computeInvoiceState } from "@/lib/services/finance";
import { getSetting, setSetting, getAcademicPolicy, getExamPolicy, getGamificationConfig, getContactSettings, DEFAULT_CONTACT } from "@/lib/services/settings";
import { evaluationList } from "@/lib/api/admin-helpers";

const adminOnly = ["ADMIN"] as const;

// ---------- Summary & analytics ----------

route("GET", "admin/summary", {
  auth: [...adminOnly],
  handler: async () => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [
      students, teachers, activeClasses, pendingRegistrations, pendingService, newLeads, placementAppointments,
      invoices, payments, pendingRecoveries, openTickets, unreadNotifications, certificates, publishedReports,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "STUDENT" } }),
      prisma.user.count({ where: { role: "TEACHER" } }),
      prisma.classGroup.count({ where: { status: "ACTIVE" } }),
      prisma.registrationRequest.count({ where: { status: "PENDING" } }),
      prisma.serviceRequest.count({ where: { status: "PENDING" } }),
      prisma.consultationRequest.count({ where: { status: "NEW" } }),
      prisma.placementAppointment.count({ where: { status: "NEW" } }),
      prisma.invoice.findMany({ include: { payments: { select: { amount: true, status: true } }, adjustments: { select: { amount: true } } } }),
      prisma.payment.findMany({ where: { status: "COMPLETED" }, orderBy: { paidAt: "desc" }, take: 500, select: { amount: true, paidAt: true } }),
      prisma.passwordRecoveryRequest.count({ where: { status: "PENDING" } }),
      prisma.supportTicket.count({ where: { status: { in: ["OPEN", "ANSWERED"] } } }),
      prisma.notification.count({ where: { readAt: null, createdAt: { gte: new Date(now.getTime() - 86400000) } } }),
      prisma.certificate.count({ where: { status: "VALID" } }),
      prisma.reportCard.count({ where: { status: "PUBLISHED" } }),
    ]);
    let billed = 0, paid = 0, outstanding = 0, overdue = 0;
    for (const inv of invoices) {
      const state = computeInvoiceState(inv);
      if (inv.status !== "CANCELLED") {
        billed += state.net; paid += state.paid; outstanding += state.outstanding;
        if (state.outstanding > 0 && inv.dueDate < now) overdue += state.outstanding;
      }
    }
    const monthPayments = payments.filter((p) => p.paidAt >= monthStart).reduce((s, p) => s + p.amount, 0);
    const contacts = await prisma.contactMessage.count({ where: { status: "NEW" } });
    const recentAudit = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 });
    const upcoming = await prisma.classSession.findMany({
      where: { startsAt: { gte: now }, status: "SCHEDULED" },
      orderBy: { startsAt: "asc" },
      take: 6,
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true } }, teacher: { select: { firstName: true, lastName: true } }, classroom: true } } },
    });
    // Enrollment per level for the academic analytics chart, derived from real records.
    const enrollments = await prisma.enrollment.findMany({ where: { status: { in: ["ACTIVE", "COMPLETED"] } }, select: { class: { select: { course: { select: { levelCode: true, languageCode: true } } } } } });
    const byLevel: Record<string, number> = {};
    const byLanguage: Record<string, number> = {};
    for (const e of enrollments) {
      byLevel[e.class.course.levelCode] = (byLevel[e.class.course.levelCode] ?? 0) + 1;
      byLanguage[e.class.course.languageCode] = (byLanguage[e.class.course.languageCode] ?? 0) + 1;
    }
    const monthlyPayments: { month: string; amount: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const amount = payments.filter((p) => p.paidAt >= d && p.paidAt < next).reduce((s, p) => s + p.amount, 0);
      monthlyPayments.push({ month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, amount });
    }
    return json({
      counts: { students, teachers, activeClasses, pendingRegistrations, pendingService, newLeads, placementAppointments, contacts, pendingRecoveries, openTickets, certificates, publishedReports, unreadNotifications },
      finance: { billed, paid, outstanding, overdue, monthPayments, monthlyPayments },
      analytics: { byLevel, byLanguage, enrollments: enrollments.length },
      recentAudit,
      upcoming,
    });
  },
});

// ---------- Requests & leads CRM ----------

route("GET", "admin/requests", {
  auth: [...adminOnly],
  handler: async ({ query }) => {
    const status = query.get("status");
    const leadFilter: Record<string, string> = status && ["NEW", "CONTACTED", "SCHEDULED", "DONE", "CLOSED"].includes(status) ? { status } : {};
    const reqStatus: Record<string, string> = status && ["PENDING", "APPROVED", "REJECTED", "ENROLLED"].includes(status) ? { status } : {};
    const [registrations, services, consultations, contacts, appointments, placements, classes, courses] = await Promise.all([
      prisma.registrationRequest.findMany({ where: reqStatus, orderBy: { createdAt: "desc" }, take: 200, include: { student: { select: { id: true, firstName: true, lastName: true, mobile: true } }, course: { select: { titleFa: true, titleEn: true } } } }),
      prisma.serviceRequest.findMany({ where: { ...(status && ["PENDING", "APPROVED", "REJECTED", "DONE"].includes(status) ? { status: status as "PENDING" | "APPROVED" | "REJECTED" | "DONE" } : {}) }, orderBy: { createdAt: "desc" }, take: 200, include: { student: { select: { id: true, firstName: true, lastName: true, mobile: true } } } }),
      prisma.consultationRequest.findMany({ where: leadFilter, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.contactMessage.findMany({ where: leadFilter, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.placementAppointment.findMany({ where: leadFilter, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.placementResult.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { id: true, firstName: true, lastName: true, mobile: true } } } }),
      prisma.classGroup.findMany({ where: { status: { in: ["PLANNED", "ACTIVE"] } }, select: { id: true, code: true, courseId: true, capacity: true, status: true, course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } }, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } }),
      prisma.course.findMany({ select: { id: true, titleFa: true, titleEn: true, levelCode: true, languageCode: true, format: true } }),
    ]);
    const classRows = classes.map((c) => ({ ...c, seatsLeft: Math.max(0, c.capacity - c._count.enrollments) }));
    return json({ registrations, services, consultations, contacts, appointments, placements, classes: classRows, courses });
  },
});

const leadUpdate = z.object({ status: z.enum(["NEW", "CONTACTED", "SCHEDULED", "DONE", "CLOSED"]), adminNote: z.string().trim().max(2000).optional().or(z.literal("")) });

route("PATCH", "admin/leads/:type/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(leadUpdate, body);
    const data = { status: input.status, ...(input.adminNote !== undefined ? { adminNote: input.adminNote || null } : {}) };
    const type = params.type;
    let entity: unknown;
    if (type === "consultation") entity = await prisma.consultationRequest.update({ where: { id: params.id }, data: { ...data, handledBy: input.status === "NEW" ? null : user!.id } });
    else if (type === "contact") entity = await prisma.contactMessage.update({ where: { id: params.id }, data });
    else if (type === "appointment") entity = await prisma.placementAppointment.update({ where: { id: params.id }, data });
    else if (type === "placement") {
      if (input.status === "NEW" || input.status === "CLOSED") entity = await prisma.placementResult.update({ where: { id: params.id }, data: { status: "SUGGESTED" } });
      else entity = await prisma.placementResult.update({ where: { id: params.id }, data: { status: "CONFIRMED", confirmedBy: user!.id } });
    } else throw new ApiError(400, "UNKNOWN_LEAD_TYPE");
    await audit({ actorId: user!.id, actorRole: user!.role, action: "LEAD_UPDATED", entityType: type, entityId: params.id, metadata: { status: input.status }, ip });
    return json({ entity });
  },
});

route("POST", "admin/requests/registration/:id/decide", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        action: z.enum(["APPROVE", "REJECT"]),
        classId: z.string().min(1).max(60).optional().or(z.literal("")),
        adminNote: z.string().trim().max(1000).optional().or(z.literal("")),
        createInvoice: z.boolean().optional().default(false),
        amountRial: z.number().int().min(0).max(2147483647).optional(),
        exceptionNote: z.string().trim().max(600).optional(),
      }),
      body,
    );
    const request = await prisma.registrationRequest.findUnique({ where: { id: params.id } });
    if (!request) throw new ApiError(404, "REQUEST_NOT_FOUND");
    if (request.status !== "PENDING") throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
    if (input.action === "REJECT") {
      const decision = await prisma.registrationRequest.updateMany({ where: { id: request.id, status: "PENDING" }, data: { status: "REJECTED", adminNote: input.adminNote || null, handledBy: user!.id, handledAt: new Date() } });
      if (!decision.count) throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
      const updated = await prisma.registrationRequest.findUniqueOrThrow({where:{id:request.id}});
      await prisma.notification.create({ data: { userId: request.studentId, type: "SYSTEM", titleFa: "درخواست ثبت‌نام شما بررسی شد", titleEn: "Your registration request was reviewed", bodyFa: input.adminNote ? `درخواست ثبت‌نام پذیرفته نشد: ${input.adminNote}` : "درخواست ثبت‌نام شما در حال حاضر قابل تأیید نیست. برای راهنمایی با آموزشگاه تماس بگیرید.", bodyEn: input.adminNote ? `Registration request not approved: ${input.adminNote}` : "Your registration request could not be approved right now. Contact the academy for guidance.", link: "/student/requests" } });
      await audit({ actorId: user!.id, actorRole: user!.role, action: "REGISTRATION_REJECTED", entityType: "RegistrationRequest", entityId: request.id, ip });
      return json({ request: updated });
    }
    const classId = input.classId || request.classId;
    if (!classId) throw new ApiError(400, "CLASS_REQUIRED");
    const cls = await prisma.classGroup.findUnique({ where: { id: classId }, include: { course: true, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
    if (!cls) throw new ApiError(404, "CLASS_NOT_FOUND");
    if (!["PLANNED", "ACTIVE"].includes(cls.status)) throw new ApiError(409, "CLASS_NOT_OPEN");
    if (cls.course.levelCode !== request.levelCode || cls.course.languageCode !== request.languageCode || (request.courseId && cls.courseId !== request.courseId)) throw new ApiError(400, "CLASS_LEVEL_MISMATCH");
    const amount = input.createInvoice ? (input.amountRial ?? cls.course.tuitionRial ?? 0) : 0;
    if (input.createInvoice && amount <= 0) throw new ApiError(400, "AMOUNT_REQUIRED");
    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.registrationRequest.updateMany({where:{id:request.id,status:"PENDING"},data:{status:"APPROVED"}});
      if (!claim.count) throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
      const { existing, missingPrereqs } = await reserveSeat(tx, cls, request.studentId, input.exceptionNote);
      const enrollment = existing
        ? await tx.enrollment.update({ where: { id: existing.id }, data: { status: "ACTIVE", enrolledAt: new Date(), completedAt: null, exceptionNote: input.exceptionNote || null } })
        : await tx.enrollment.create({ data: { studentId: request.studentId, classId, exceptionNote: input.exceptionNote || null, status: "ACTIVE" } });
      const updated = await tx.registrationRequest.update({ where: { id: request.id }, data: { status: "APPROVED", classId, adminNote: input.adminNote || null, handledBy: user!.id, handledAt: new Date() } });
      // Keep the class group conversation membership in sync.
      let conversation = await tx.conversation.findUnique({ where: { classId } });
      if (!conversation) {
        conversation = await tx.conversation.create({ data: { type: "GROUP", classId, title: `${cls.course.titleEn} — ${cls.code}`, participants: { create: [{ userId: cls.teacherId }] } } });
      }
      await tx.conversationParticipant.upsert({
        where: { conversationId_userId: { conversationId: conversation.id, userId: request.studentId } },
        create: { conversationId: conversation.id, userId: request.studentId },
        update: {},
      });
      await tx.notification.create({ data: { userId: request.studentId, type: "CLASS", titleFa: `ثبت‌نام شما در «${cls.course.titleFa}» تأیید شد`, titleEn: `Enrollment confirmed for “${cls.course.titleEn}”`, bodyFa: `کلاس ${cls.code} به فهرست کلاس‌های شما افزوده شد.`, bodyEn: `Class ${cls.code} has been added to your classes.`, link: "/student/classes" } });
      let invoiceId: string | null = null;
      if (input.createInvoice) {
        const { createInvoice } = await import("@/lib/services/finance");
        const inv = await createInvoice(tx, { studentId: request.studentId, title: `شهریه ${cls.course.titleFa}`, amount, dueDate: new Date(Date.now() + 7 * 86400000), termId: cls.termId, enrollmentId: enrollment.id, createdBy: user!.id });
        invoiceId = inv.invoice.id;
        await tx.notification.create({ data: { userId: request.studentId, type: "FINANCE", titleFa: "صورتحساب شهریه صادر شد", titleEn: "Tuition invoice issued", bodyFa: `مبلغ ${amount.toLocaleString("fa-IR")} ریال، سررسید هفت روز آینده.`, bodyEn: `${amount.toLocaleString("en-US")} Rial due within seven days.`, link: "/student/finance" } });
      }
      await tx.auditLog.create({ data: { actorId: user!.id, actorRole: user!.role, action: "REGISTRATION_APPROVED", entityType: "RegistrationRequest", entityId: request.id, metadata: { classId, invoiceId, missingPrereqs, exception: Boolean(input.exceptionNote) }, ip } });
      return { enrollment, request: updated, invoiceId };
    });
    return json(result);
  },
});

route("POST", "admin/requests/service/:id/decide", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ action: z.enum(["APPROVE", "REJECT", "COMPLETE"]), adminNote: z.string().trim().max(1000).optional().or(z.literal("")) }), body);
    const request = await prisma.serviceRequest.findUnique({ where: { id: params.id }, include: { student: { select: { firstName: true, lastName: true } } } });
    if (!request) throw new ApiError(404, "REQUEST_NOT_FOUND");
    if (request.status !== "PENDING" && !(request.status === "APPROVED" && input.action === "COMPLETE")) throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
    const status = input.action === "APPROVE" ? "APPROVED" : input.action === "REJECT" ? "REJECTED" : "DONE";
    const changed = await prisma.serviceRequest.updateMany({ where: { id: request.id, status: request.status }, data: { status, adminNote: input.adminNote || null, handledBy: user!.id, handledAt: new Date() } });
    if (!changed.count) throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
    const updated = await prisma.serviceRequest.findUniqueOrThrow({ where: { id: request.id } });
    await prisma.notification.create({ data: { userId: request.studentId, type: "SYSTEM", titleFa: "به‌روزرسانی درخواست خدمت", titleEn: "Service request updated", bodyFa: input.adminNote ? `وضعیت درخواست شما: ${status} — ${input.adminNote}` : `وضعیت درخواست شما: ${status}`, bodyEn: input.adminNote ? `Your request status: ${status} — ${input.adminNote}` : `Your request status: ${status}`, link: "/student/requests" } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SERVICE_REQUEST_DECIDED", entityType: "ServiceRequest", entityId: request.id, metadata: { status }, ip });
    return json({ request: updated });
  },
});

// ---------- Users & account management ----------

route("GET", "admin/users", {
  auth: [...adminOnly],
  handler: async ({ query }) => {
    const q = query.get("q")?.trim();
    const role = query.get("role");
    const status = query.get("status");
    const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(5, Number(query.get("pageSize") ?? 25) || 25));
    const where: Record<string, unknown> = {};
    if (role && ["STUDENT", "TEACHER", "ADMIN"].includes(role)) where.role = role;
    if (status && ["ACTIVE", "PENDING", "SUSPENDED"].includes(status)) where.status = status;
    if (q) where.OR = [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { mobile: { contains: q } }, { nationalId: { contains: q } }, { email: { contains: q, mode: "insensitive" } }];
    const [total, users, teachers, students] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, select: { id: true, role: true, status: true, firstName: true, lastName: true, mobile: true, nationalId: true, email: true, birthDate: true, locale: true, createdAt: true, student: { select: { ageGroup: true, xp: true, level: true, coins: true, guardianName: true, guardianMobile: true } }, teacher: { select: { bioFa: true, bioEn: true } }, _count: { select: { enrollments: true, taughtClasses: true } } } }),
      prisma.user.findMany({ where: { role: "TEACHER" }, select: { id: true, firstName: true, lastName: true, status: true }, orderBy: { lastName: "asc" } }),
      prisma.user.findMany({ where: { role: "STUDENT" }, select: { id: true, firstName: true, lastName: true, mobile: true }, orderBy: { lastName: "asc" }, take: 500 }),
    ]);
    return json({ users, total, page, pageSize, teachers, students });
  },
});

const staffCreateSchema = z.object({
  role: z.enum(["TEACHER", "ADMIN", "STUDENT"]),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  mobile: z.string().trim().min(10).max(20),
  nationalId: z.string().trim().max(20).optional().or(z.literal("")),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  password: passwordSchema,
  locale: z.enum(["FA", "EN"]).default("FA"),
  ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional(),
  bioFa: z.string().trim().max(2000).optional().or(z.literal("")),
  bioEn: z.string().trim().max(2000).optional().or(z.literal("")),
});

route("POST", "admin/users", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(staffCreateSchema, body);
    const { normalizeMobile, normalizeNationalId } = await import("@/lib/validation");
    if (!validateIranMobile(input.mobile) || (input.nationalId && !validateNationalId(input.nationalId))) throw new ApiError(400,"VALIDATION_ERROR");
    const mobile = normalizeMobile(input.mobile);
    const nationalId = input.nationalId ? normalizeNationalId(input.nationalId) : null;
    const exists = await prisma.user.findFirst({ where: { OR: [{ mobile }, ...(nationalId ? [{ nationalId }] : []), ...(input.email ? [{ email: input.email }] : [])] }, select: { id: true } });
    if (exists) throw new ApiError(409, "ACCOUNT_ALREADY_EXISTS");
    const created = await prisma.user.create({
      data: {
        role: input.role,
        status: "ACTIVE",
        firstName: input.firstName,
        lastName: input.lastName,
        mobile,
        nationalId,
        email: input.email || null,
        passwordHash: hashPassword(input.password),
        locale: input.locale,
        ...(input.role === "STUDENT" ? { student: { create: { ageGroup: input.ageGroup ?? "ADULTS", coins: 10, xp: 0, level: 1, equipped: {} } } } : {}),
        ...(input.role === "TEACHER" ? { teacher: { create: { bioFa: input.bioFa || null, bioEn: input.bioEn || null } } } : {}),
      },
      select: { id: true, role: true, status: true, firstName: true, lastName: true, mobile: true, createdAt: true },
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ADMIN_USER_CREATED", entityType: "User", entityId: created.id, metadata: { role: created.role }, ip });
    return json({ user: created }, 201);
  },
});

route("PATCH", "admin/users/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        status: z.enum(["ACTIVE", "PENDING", "SUSPENDED"]).optional(),
        firstName: z.string().trim().min(1).max(60).optional(),
        lastName: z.string().trim().min(1).max(60).optional(),
        email: z.string().trim().email().max(120).optional().or(z.literal("")),
        nationalId: z.string().trim().max(20).optional().or(z.literal("")),
        bioFa: z.string().trim().max(2000).optional().or(z.literal("")),
        bioEn: z.string().trim().max(2000).optional().or(z.literal("")),
        ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional(),
        guardianName: z.string().trim().max(100).optional().or(z.literal("")),
        guardianMobile: z.string().trim().max(20).optional().or(z.literal("")),
        notes: z.string().trim().max(2000).optional().or(z.literal("")),
      }),
      body,
    );
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target) throw new ApiError(404, "USER_NOT_FOUND");
    if (target.id === user!.id && input.status && input.status !== "ACTIVE") throw new ApiError(409, "CANNOT_SUSPEND_SELF");
    if (target.role === "ADMIN" && input.status === "SUSPENDED") {
      const activeAdmins = await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE", id: { not: target.id } } });
      if (activeAdmins === 0) throw new ApiError(409, "LAST_ADMIN");
    }
    const { normalizeNationalId, normalizeMobile } = await import("@/lib/validation");
    const { bioFa, bioEn, ageGroup, guardianName, guardianMobile, notes, email, nationalId, ...userData } = input;
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...userData,
        ...(email !== undefined ? { email: email || null } : {}),
        ...(nationalId !== undefined ? { nationalId: nationalId ? normalizeNationalId(nationalId) : null } : {}),
      },
      select: { id: true, role: true, status: true, firstName: true, lastName: true, mobile: true, email: true },
    });
    if (input.status === "SUSPENDED") await prisma.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (target.role === "TEACHER" && (bioFa !== undefined || bioEn !== undefined)) {
      await prisma.teacherProfile.upsert({ where: { userId: target.id }, create: { userId: target.id, bioFa: bioFa || null, bioEn: bioEn || null }, update: { ...(bioFa !== undefined ? { bioFa: bioFa || null } : {}), ...(bioEn !== undefined ? { bioEn: bioEn || null } : {}) } });
    }
    if (target.role === "STUDENT" && (ageGroup !== undefined || guardianName !== undefined || guardianMobile !== undefined || notes !== undefined)) {
      await prisma.studentProfile.upsert({ where: { userId: target.id }, create: { user: { connect: { id: target.id } }, ageGroup: ageGroup ?? "ADULTS", guardianName: guardianName || null, guardianMobile: guardianMobile ? normalizeMobile(guardianMobile) : null, notes: notes || null }, update: { ...(ageGroup ? { ageGroup } : {}), ...(guardianName !== undefined ? { guardianName: guardianName || null } : {}), ...(guardianMobile !== undefined ? { guardianMobile: guardianMobile ? normalizeMobile(guardianMobile) : null } : {}), ...(notes !== undefined ? { notes: notes || null } : {}) } });
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ADMIN_USER_UPDATED", entityType: "User", entityId: target.id, metadata: { fields: Object.keys(input) }, ip });
    return json({ user: updated });
  },
});

route("POST", "admin/users/:id/reset-password", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ newPassword: passwordSchema }), body);
    await rateLimit(`admin-reset:${user!.id}`, 30, 3600);
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target) throw new ApiError(404, "USER_NOT_FOUND");
    await prisma.$transaction([
      prisma.user.update({ where: { id: target.id }, data: { passwordHash: hashPassword(input.newPassword) } }),
      prisma.session.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ADMIN_PASSWORD_RESET", entityType: "User", entityId: target.id, ip });
    return json({ ok: true });
  },
});

// Password recovery approvals

route("GET", "admin/recoveries", {
  auth: [...adminOnly],
  handler: async () => {
    const recoveries = await prisma.passwordRecoveryRequest.findMany({ omit: { tokenHash: true }, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { id: true, firstName: true, lastName: true, mobile: true, nationalId: true, role: true, status: true } } } });
    return json({ recoveries });
  },
});

route("POST", "admin/recoveries/:id/:decision", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const decision = params.decision;
    if (!["approve", "reject"].includes(decision)) throw new ApiError(400, "UNKNOWN_DECISION");
    const input = parseWith(z.object({ note: z.string().trim().max(500).optional().or(z.literal("")) }).optional(), body ?? {});
    const request = await prisma.passwordRecoveryRequest.findUnique({ where: { id: params.id } });
    if (!request) throw new ApiError(404, "RECOVERY_NOT_FOUND");
    if (request.status !== "PENDING") throw new ApiError(409, "RECOVERY_ALREADY_HANDLED");
    if (decision === "reject") {
      const updated = await prisma.passwordRecoveryRequest.update({ where: { id: request.id, status: "PENDING" }, data: { status: "REJECTED", reviewedBy: user!.id, reviewedAt: new Date(), note: input?.note || null } });
      await audit({ actorId: user!.id, actorRole: user!.role, action: "AUTH_RECOVERY_REJECTED", entityType: "PasswordRecoveryRequest", entityId: request.id, ip });
      return json({ recovery: { id: updated.id, status: updated.status } });
    }
    if (request.createdAt.getTime() < Date.now() - 24 * 3600_000) throw new ApiError(409, "RECOVERY_REQUEST_STALE");
    const token = randomBytes(24).toString("base64url");
    const updated = await prisma.passwordRecoveryRequest.update({
      where: { id: request.id, status: "PENDING" },
      data: { status: "APPROVED", reviewedBy: user!.id, reviewedAt: new Date(), tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60_000), note: input?.note || null },
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "AUTH_RECOVERY_APPROVED", entityType: "PasswordRecoveryRequest", entityId: request.id, ip });
    // The one-time link is shown once to the administrator for in-person verification. It is never stored in plaintext.
    return json({ recovery: { id: updated.id, status: updated.status, expiresAt: updated.expiresAt }, token, path: `/reset-password?token=${token}` });
  },
});

// ---------- Audit & settings ----------

route("GET", "admin/audit", {
  auth: [...adminOnly],
  handler: async ({ query }) => {
    const action = query.get("action")?.trim();
    const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
    const pageSize = 40;
    const where = action ? { action: { contains: action, mode: "insensitive" as const } } : {};
    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return json({ logs, total, page, pageSize });
  },
});

route("GET", "admin/settings", {
  auth: [...adminOnly],
  handler: async () => {
    const [academic, exam, gamification, contact, site] = await Promise.all([getAcademicPolicy(), getExamPolicy(), getGamificationConfig(), getContactSettings(), getSetting("site.config", { maintenance: false, allowRegistration: true, demoNotice: true })]);
    return json({
      academic,
      exam,
      gamification,
      contact: { ...DEFAULT_CONTACT, ...contact },
      site,
    });
  },
});

route("PUT", "admin/settings", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(
      z.object({
        academic: z.object({ passScore: z.number().int().min(0).max(100), minAttendanceNote: z.string().trim().max(300).default(""), allowAdminException: z.boolean(), requirePrerequisite: z.boolean(), autoPublishResults: z.boolean(), certificateMinOverall: z.number().int().min(0).max(100), autoCertificateOnCompletion: z.boolean() }),
        exam: z.object({ defaultPassScore: z.number().int().min(0).max(100), maxIntegrityEventsBeforeNote: z.number().int().min(1).max(20), graceSecondsOnSubmit: z.number().int().min(0).max(120), allowAnswerReviewAfterClose: z.boolean(), placementLevelBands: z.object({ A1: z.number(), A2: z.number(), B1: z.number(), B2: z.number(), C1: z.number(), C2: z.number() }) }),
        gamification: z.object({ xpPerExamPass: z.number().int().min(0).max(10000), xpPerAssignment: z.number().int().min(0).max(10000), xpPerMissionBonus: z.number().int().min(0).max(10000), coinsPerLevelUp: z.number().int().min(0).max(10000), leaderboardEnabled: z.boolean(), leaderboardScope: z.enum(["ACADEMY", "CLASS"]), chestRewards: z.array(z.object({ coins: z.number().int().min(0).max(100000), itemChance: z.number().min(0).max(1) })).max(10) }),
        contact: z.object({ phone: z.string().trim().max(30).nullable().or(z.literal("")), email: z.string().trim().email().max(120).nullable().or(z.literal("")), addressFa: z.string().trim().max(300).nullable().or(z.literal("")), addressEn: z.string().trim().max(300).nullable().or(z.literal("")), hoursFa: z.string().trim().max(200).nullable().or(z.literal("")), hoursEn: z.string().trim().max(200).nullable().or(z.literal("")) }),
        site: z.object({ maintenance: z.boolean(), allowRegistration: z.boolean() }),
      }),
      body,
    );
    const cleanContact = { phone: input.contact.phone || null, email: input.contact.email || null, addressFa: input.contact.addressFa || null, addressEn: input.contact.addressEn || null, hoursFa: input.contact.hoursFa || null, hoursEn: input.contact.hoursEn || null };
    await Promise.all([
      setSetting("academic.policy", input.academic, user!.id),
      setSetting("exam.policy", input.exam, user!.id),
      setSetting("gamification.config", input.gamification, user!.id),
      setSetting("academy.contact", cleanContact, user!.id),
      setSetting("site.config", input.site, user!.id),
    ]);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SETTINGS_UPDATED", entityType: "SystemSetting", metadata: { maintentance: input.site.maintenance }, ip });
    return json({ ok: true });
  },
});

// ---------- Announcements, surveys, reports, evaluation list ----------

route("GET", "admin/announcements", {
  auth: [...adminOnly],
  handler: async () => json({ announcements: await prisma.announcement.findMany({ orderBy: [{ pinned: "desc" }, { createdAt: "desc" }], take: 100 }) }),
});

const announcementSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  bodyFa: z.string().trim().min(2).max(5000),
  bodyEn: z.string().trim().min(2).max(5000),
  audience: z.string().trim().min(2).max(80).default("ALL"),
  pinned: z.boolean().default(false),
  isPublished: z.boolean().default(false),
});

route("POST", "admin/announcements", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(announcementSchema, body);
    const announcement = await prisma.announcement.create({ data: { ...input, publishedAt: input.isPublished ? new Date() : null, createdBy: user!.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ANNOUNCEMENT_CREATED", entityType: "Announcement", entityId: announcement.id, ip });
    return json({ announcement }, 201);
  },
});

route("PATCH", "admin/announcements/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const existing = await prisma.announcement.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND");
    const input = parseWith(announcementSchema.partial(), body);
    const announcement = await prisma.announcement.update({ where: { id: existing.id }, data: { ...input, ...(input.isPublished && !existing.publishedAt ? { publishedAt: new Date() } : {}) } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ANNOUNCEMENT_UPDATED", entityType: "Announcement", entityId: existing.id, ip });
    return json({ announcement });
  },
});

route("DELETE", "admin/announcements/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, ip }) => {
    await prisma.announcement.delete({ where: { id: params.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ANNOUNCEMENT_DELETED", entityType: "Announcement", entityId: params.id, ip });
    return json({ ok: true });
  },
});

route("GET", "admin/surveys", {
  auth: [...adminOnly],
  handler: async () => {
    const surveys = await prisma.survey.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { responses: true } } } });
    const responses = await prisma.surveyResponse.findMany({ orderBy: { submittedAt: "desc" }, take: 100, include: { user: { select: { firstName: true, lastName: true } }, survey: { select: { titleFa: true, titleEn: true } } } });
    return json({ surveys, responses });
  },
});

const surveySchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  descriptionFa: z.string().trim().max(2000).optional().or(z.literal("")),
  descriptionEn: z.string().trim().max(2000).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
  questions: z.array(z.object({ id: z.string().trim().min(1).max(40), type: z.enum(["RATING", "TEXT", "CHOICE"]), textFa: z.string().trim().min(2).max(400), textEn: z.string().trim().min(2).max(400), min: z.number().int().min(0).max(10).optional(), max: z.number().int().min(1).max(10).optional(), options: z.array(z.string().trim().min(1).max(120)).max(10).optional() })).min(1).max(30),
});

route("POST", "admin/surveys", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(surveySchema, body);
    const survey = await prisma.survey.create({ data: { titleFa: input.titleFa, titleEn: input.titleEn, descriptionFa: input.descriptionFa || null, descriptionEn: input.descriptionEn || null, isActive: input.isActive, questions: input.questions, createdBy: user!.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SURVEY_CREATED", entityType: "Survey", entityId: survey.id, ip });
    return json({ survey }, 201);
  },
});

route("PATCH", "admin/surveys/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ isActive: z.boolean() }), body);
    const survey = await prisma.survey.update({ where: { id: params.id }, data: { isActive: input.isActive } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SURVEY_UPDATED", entityType: "Survey", entityId: survey.id, metadata: { isActive: input.isActive }, ip });
    return json({ survey });
  },
});

route("GET", "admin/evaluation", {
  auth: [...adminOnly],
  handler: async () => json(await evaluationList()),
});

// ---------- Exports (CSV, UTF-8 with BOM for Excel) ----------

route("GET", "admin/export/:kind", {
  auth: [...adminOnly],
  handler: async ({ params }) => {
    const csv = await buildCsv(params.kind);
    return new Response("\uFEFF" + csv, { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ferasat-${params.kind}.csv"`, "Cache-Control": "no-store" } });
  },
});

function csvCell(value: unknown) {
  const raw = value == null ? "" : String(value);
  const text = typeof value === "string" && /^\s*[=+@-]/.test(raw) ? "'"+raw : raw;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function buildCsv(kind: string): Promise<string> {
  const lines: string[] = [];
  if (kind === "students") {
    lines.push(["id", "firstName", "lastName", "mobile", "status", "ageGroup", "xp", "level", "enrollments"].join(","));
    const rows = await prisma.user.findMany({ where: { role: "STUDENT" }, include: { student: true, _count: { select: { enrollments: true } } }, orderBy: { createdAt: "asc" } });
    for (const u of rows) lines.push([u.id, u.firstName, u.lastName, u.mobile, u.status, u.student?.ageGroup, u.student?.xp, u.student?.level, u._count.enrollments].map(csvCell).join(","));
  } else if (kind === "finance") {
    lines.push(["invoiceNumber", "student", "title", "amount", "discount", "net", "paid", "outstanding", "status", "dueDate"].join(","));
    const rows = await prisma.invoice.findMany({ include: { student: { select: { firstName: true, lastName: true } }, payments: { select: { amount: true, status: true } }, adjustments: { select: { amount: true } } }, orderBy: { createdAt: "desc" } });
    for (const inv of rows) {
      const s = computeInvoiceState(inv);
      lines.push([inv.number, `${inv.student.firstName} ${inv.student.lastName}`, inv.title, inv.amount, inv.discountAmount, s.net, s.paid, s.outstanding, s.status, inv.dueDate.toISOString().slice(0, 10)].map(csvCell).join(","));
    }
  } else if (kind === "leads") {
    lines.push(["type", "name", "mobile", "detail", "status", "createdAt"].join(","));
    const [c, ct, a] = await Promise.all([prisma.consultationRequest.findMany(), prisma.contactMessage.findMany(), prisma.placementAppointment.findMany()]);
    for (const r of c) lines.push(["consultation", r.fullName, r.mobile, r.message, r.status, r.createdAt.toISOString()].map(csvCell).join(","));
    for (const r of ct) lines.push(["contact", r.fullName, r.mobile ?? r.email, r.subject, r.status, r.createdAt.toISOString()].map(csvCell).join(","));
    for (const r of a) lines.push(["placement-appointment", r.fullName, r.mobile, r.languageCode, r.status, r.createdAt.toISOString()].map(csvCell).join(","));
  } else if (kind === "audit") {
    lines.push(["createdAt", "actorId", "actorRole", "action", "entityType", "entityId", "ip"].join(","));
    const rows = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 });
    for (const r of rows) lines.push([r.createdAt.toISOString(), r.actorId, r.actorRole, r.action, r.entityType, r.entityId, r.ip].map(csvCell).join(","));
  } else {
    throw new ApiError(400, "UNKNOWN_EXPORT");
  }
  return lines.join("\n");
}
