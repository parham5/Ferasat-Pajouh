import { isMeetingLink } from "@/lib/meeting";
import type {Prisma} from "@prisma/client";
import { lockClass, reserveSeat } from "./enrollment";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, audit, json, parseWith, route } from "@/lib/api/core";
import { autoScheduleClass, createSessionWithOverride } from "@/lib/services/scheduling";
import { parseDateInput } from "@/lib/api/date-utils";
import { getAcademicPolicy } from "@/lib/services/settings";
import { certificateIdentity } from "@/lib/api/admin-helpers";

const adminOnly = ["ADMIN"] as const;

async function academicSnapshot() {
  const [languages, levels, courses, terms, classrooms, classes, teachers, books, enrollments, sessions] = await Promise.all([
    prisma.language.findMany({ orderBy: { code: "asc" } }),
    prisma.level.findMany({ orderBy: { order: "asc" }, include: { prerequisites: { include: { course: { select: { titleFa: true, titleEn: true, levelCode: true } } } } } }).catch(() => prisma.level.findMany({ orderBy: { order: "asc" } })),
    prisma.course.findMany({ include: { language: true, level: true, prerequisites: true, _count: { select: { classes: true, registrations: true } } }, orderBy: [{ languageCode: "asc" }, { level: { order: "asc" } }, { ageGroup: "asc" }, { format: "asc" }] }),
    prisma.academicTerm.findMany({ orderBy: { startDate: "desc" }, include: { _count: { select: { classes: true } } } }),
    prisma.classroom.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { classes: true } } } }),
    prisma.classGroup.findMany({
      include: {
        course: { include: { language: true, level: true } },
        term: true,
        teacher: { select: { id: true, firstName: true, lastName: true } },
        classroom: true,
        _count: { select: { enrollments: { where: { status: "ACTIVE" } }, sessions: true, assignments: true, exams: true } },
      },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
    }),
    prisma.user.findMany({ where: { role: "TEACHER" }, select: { id: true, firstName: true, lastName: true, status: true }, orderBy: { lastName: "asc" } }),
    prisma.book.findMany({ include: { language: true, level: true }, orderBy: [{ languageCode: "asc" }, { levelCode: "asc" }] }),
    prisma.enrollment.findMany({
      include: {
        student: { select: { firstName: true, lastName: true } },
        class: { select: { code: true, course: { select: { titleFa: true, titleEn: true } } } },
      },
      orderBy: [{ status: "asc" }, { enrolledAt: "desc" }],
      take: 500,
    }),
    prisma.classSession.findMany({
      include: { class: { select: { code: true } } },
      orderBy: { startsAt: "desc" },
      take: 500,
    }),
  ]);
  const availability = await prisma.teacherAvailability.findMany({ orderBy: [{ weekday: "asc" }, { startMinute: "asc" }] });
  const students = await prisma.user.findMany({ where: { role: "STUDENT", status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } });
  return { students, languages, levels, courses, terms, classrooms, classes, teachers, books, availability, enrollments, sessions };
}

route("GET", "admin/academic", {
  auth: [...adminOnly],
  handler: async () => json(await academicSnapshot()),
});

// ----- Languages and CEFR levels -----

route("PATCH", "admin/languages/:code", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        nameFa: z.string().trim().min(2).max(80).optional(),
        nameEn: z.string().trim().min(2).max(80).optional(),
        isActive: z.boolean().optional(),
      }),
      body,
    );
    const existing = await prisma.language.findUnique({ where: { code: params.code } });
    if (!existing) throw new ApiError(404, "LANGUAGE_NOT_FOUND");
    const language = await prisma.language.update({ where: { code: existing.code }, data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "LANGUAGE_UPDATED", entityType: "Language", entityId: language.code, metadata: { fields: Object.keys(input) }, ip });
    return json({ language });
  },
});

route("PATCH", "admin/levels/:code", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        nameFa: z.string().trim().min(2).max(120).optional(),
        nameEn: z.string().trim().min(2).max(120).optional(),
        canFa: z.string().trim().min(2).max(1000).optional(),
        canEn: z.string().trim().min(2).max(1000).optional(),
      }),
      body,
    );
    const existing = await prisma.level.findUnique({ where: { code: params.code } });
    if (!existing) throw new ApiError(404, "LEVEL_NOT_FOUND");
    const level = await prisma.level.update({ where: { code: existing.code }, data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "LEVEL_UPDATED", entityType: "Level", entityId: level.code, metadata: { fields: Object.keys(input) }, ip });
    return json({ level });
  },
});

// ----- Terms -----

const termSchema = z.object({ nameFa: z.string().trim().min(2).max(100), nameEn: z.string().trim().min(2).max(100), startDate: z.string().min(4), endDate: z.string().min(4), isActive: z.boolean().default(false) });

route("POST", "admin/terms", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(termSchema, body);
    const startDate = parseDateInput(input.startDate);
    const endDate = parseDateInput(input.endDate);
    if (!startDate || !endDate || endDate <= startDate) throw new ApiError(400, "VALIDATION_ERROR", { endDate: "MUST_BE_AFTER_START" });
    const term = await prisma.$transaction(async (tx) => {
      if (input.isActive) await tx.academicTerm.updateMany({ data: { isActive: false } });
      return tx.academicTerm.create({ data: { nameFa: input.nameFa, nameEn: input.nameEn, startDate, endDate, isActive: input.isActive } });
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "TERM_CREATED", entityType: "AcademicTerm", entityId: term.id, ip });
    return json({ term }, 201);
  },
});

route("PATCH", "admin/terms/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(termSchema.partial(), body);
    const data: Record<string, unknown> = { ...input };
    if (input.startDate !== undefined || input.endDate !== undefined) {
      const existing = await prisma.academicTerm.findUniqueOrThrow({ where: { id: params.id } });
      const startDate = input.startDate ? parseDateInput(input.startDate) : existing.startDate;
      const endDate = input.endDate ? parseDateInput(input.endDate) : existing.endDate;
      if (!startDate || !endDate || endDate <= startDate) throw new ApiError(400, "VALIDATION_ERROR", { endDate: "MUST_BE_AFTER_START" });
      data.startDate = startDate;
      data.endDate = endDate;
    }
    const term = await prisma.$transaction(async (tx) => {
      if (input.isActive) await tx.academicTerm.updateMany({ where: { id: { not: params.id } }, data: { isActive: false } });
      return tx.academicTerm.update({ where: { id: params.id }, data });
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "TERM_UPDATED", entityType: "AcademicTerm", entityId: term.id, ip });
    return json({ term });
  },
});

// ----- Classrooms -----

route("POST", "admin/classrooms", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ name: z.string().trim().min(2).max(80), capacity: z.number().int().min(1).max(200), isActive: z.boolean().default(true) }), body);
    const classroom = await prisma.classroom.create({ data: input });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "CLASSROOM_CREATED", entityType: "Classroom", entityId: classroom.id, ip });
    return json({ classroom }, 201);
  },
});

route("PATCH", "admin/classrooms/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(z.object({ name: z.string().trim().min(2).max(80).optional(), capacity: z.number().int().min(1).max(200).optional(), isActive: z.boolean().optional() }), body);
    const classroom = await prisma.classroom.update({ where: { id: params.id }, data: input });
    return json({ classroom });
  },
});

// ----- Courses -----

const courseSchema = z.object({
  languageCode: z.enum(["en", "tr"]),
  levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]),
  format: z.enum(["PRIVATE", "GROUP", "ONLINE", "IN_PERSON"]),
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9-]+$/),
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  summaryFa: z.string().trim().min(2).max(2000),
  summaryEn: z.string().trim().min(2).max(2000),
  durationSessions: z.number().int().min(1).max(200).default(12),
  capacity: z.number().int().min(1).max(100).default(8),
  tuitionRial: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  isPublished: z.boolean().default(false),
  prerequisiteLevels: z.array(z.enum(["A1", "A2", "B1", "B2", "C1", "C2"])).max(6).default([]),
});

route("POST", "admin/courses", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(courseSchema, body);
    const { prerequisiteLevels, tuitionRial, ...data } = input;
    const course = await prisma.$transaction(async (tx) => {
      const created = await tx.course.create({ data: { ...data, tuitionRial: tuitionRial ?? null } });
      if (prerequisiteLevels.length) await tx.coursePrerequisite.createMany({ data: prerequisiteLevels.map((requiredCode) => ({ courseId: created.id, requiredCode })) });
      return created;
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "COURSE_CREATED", entityType: "Course", entityId: course.id, ip });
    return json({ course }, 201);
  },
});

route("PATCH", "admin/courses/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(courseSchema.partial(), body);
    const { prerequisiteLevels, tuitionRial, ...data } = input;
    const course = await prisma.$transaction(async (tx) => {
      const updated = await tx.course.update({ where: { id: params.id }, data: { ...data, ...(tuitionRial !== undefined ? { tuitionRial: tuitionRial ?? null } : {}) } });
      if (prerequisiteLevels) {
        await tx.coursePrerequisite.deleteMany({ where: { courseId: params.id } });
        if (prerequisiteLevels.length) await tx.coursePrerequisite.createMany({ data: prerequisiteLevels.map((requiredCode) => ({ courseId: params.id, requiredCode })) });
      }
      return updated;
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "COURSE_UPDATED", entityType: "Course", entityId: course.id, ip });
    return json({ course });
  },
});

// ----- Classes -----

const classSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9-]+$/),
  courseId: z.string().min(1).max(60),
  termId: z.string().min(1).max(60),
  teacherId: z.string().min(1).max(60),
  classroomId: z.string().min(1).max(60).nullable().optional().or(z.literal("")),
  capacity: z.number().int().min(1).max(100),
  mode: z.enum(["PRIVATE", "GROUP", "ONLINE", "IN_PERSON"]),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"]).default("PLANNED"),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  meetingUrl: z.string().trim().max(500).optional().or(z.literal("")),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
});

function classData(input: z.infer<typeof classSchema>) {
  const startDate = parseDateInput(input.startDate);
  const endDate = parseDateInput(input.endDate);
  if (!startDate || !endDate || endDate <= startDate) throw new ApiError(400, "VALIDATION_ERROR", { endDate: "MUST_BE_AFTER_START" });
  if (input.meetingUrl && !isMeetingLink(input.meetingUrl)) throw new ApiError(400, "VALIDATION_ERROR", { meetingUrl: "INVALID_URL" });
  return { code: input.code, courseId: input.courseId, termId: input.termId, teacherId: input.teacherId, classroomId: input.classroomId || null, capacity: input.capacity, mode: input.mode, status: input.status, startDate, endDate, meetingUrl: input.meetingUrl || null, notes: input.notes || null };
}

route("POST", "admin/classes", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(classSchema, body);
    const data = classData(input);
    const teacher = await prisma.user.findFirst({ where: { id: data.teacherId, role: "TEACHER", status: "ACTIVE" } });
    if (!teacher) throw new ApiError(400, "INVALID_TEACHER");
    const created = await prisma.classGroup.create({ data, include: { course: true } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "CLASS_CREATED", entityType: "ClassGroup", entityId: created.id, metadata: { code: created.code }, ip });
    return json({ class: created }, 201);
  },
});

route("PATCH", "admin/classes/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(classSchema.partial(), body);
    const existing = await prisma.classGroup.findUnique({ where: { id: params.id }, include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
    if (!existing) throw new ApiError(404, "CLASS_NOT_FOUND");
    const data: Record<string, unknown> = {};
    if (input.code !== undefined) data.code = input.code;
    if (input.courseId !== undefined) data.courseId = input.courseId;
    if (input.termId !== undefined) data.termId = input.termId;
    if (input.teacherId !== undefined) {
      const teacher = await prisma.user.findFirst({ where: { id: input.teacherId, role: "TEACHER", status: "ACTIVE" } });
      if (!teacher) throw new ApiError(400, "INVALID_TEACHER");
      data.teacherId = input.teacherId;
    }
    if (input.classroomId !== undefined) data.classroomId = input.classroomId || null;
    if (input.capacity !== undefined) {
      if (input.capacity < existing._count.enrollments) throw new ApiError(409, "CAPACITY_BELOW_ENROLLMENT");
      data.capacity = input.capacity;
    }
    if (input.mode !== undefined) data.mode = input.mode;
    if (input.status !== undefined) data.status = input.status;
    if (input.startDate !== undefined || input.endDate !== undefined) {
      const startDate = input.startDate ? parseDateInput(input.startDate) : existing.startDate;
      const endDate = input.endDate ? parseDateInput(input.endDate) : existing.endDate;
      if (!startDate || !endDate || endDate <= startDate) throw new ApiError(400, "VALIDATION_ERROR", { endDate: "MUST_BE_AFTER_START" });
      data.startDate = startDate;
      data.endDate = endDate;
    }
    if (input.meetingUrl !== undefined) {
      if (input.meetingUrl && !isMeetingLink(input.meetingUrl)) throw new ApiError(400, "VALIDATION_ERROR", { meetingUrl: "INVALID_URL" });
      data.meetingUrl = input.meetingUrl || null;
    }
    if (input.notes !== undefined) data.notes = input.notes || null;
    const updated = await prisma.$transaction(async (tx) => {
      const group = await lockClass(tx, params.id);
      if (input.capacity !== undefined && input.capacity < group.occupied) throw new ApiError(409, "CAPACITY_BELOW_ENROLLMENT");
      if (input.teacherId && group.teacherId !== input.teacherId) {
        const chat = await tx.conversation.findUnique({ where: { classId: params.id }, select: { id: true } });
        if (chat) {
          const conversationId = chat.id;
          const userId = input.teacherId;
          await tx.conversationParticipant.deleteMany({ where: { conversationId, userId: group.teacherId } });
          await tx.conversationParticipant.upsert({
            where: { conversationId_userId: { conversationId, userId } },
            create: { conversationId, userId },
            update: {},
          });
        }
      }
      return tx.classGroup.update({ where: { id: params.id }, data, include: { course: true, teacher: { select: { firstName: true, lastName: true } } } });
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "CLASS_UPDATED", entityType: "ClassGroup", entityId: updated.id, metadata: { fields: Object.keys(input) }, ip });
    return json({ class: updated });
  },
});

// ----- Scheduling -----

const slotSchema = z.object({ weekday: z.number().int().min(0).max(6), startMinute: z.number().int().min(0).max(1439), durationMinutes: z.number().int().min(15).max(600) });

route("POST", "admin/classes/:id/auto-schedule", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), sessionCount: z.number().int().min(1).max(80), slots: z.array(slotSchema).min(1).max(20), replacePlanned: z.boolean().optional().default(false) }), body);
    const result = await autoScheduleClass({ classId: params.id, startDate: input.startDate, sessionCount: input.sessionCount, slots: input.slots, actorId: user!.id, replacePlanned: input.replacePlanned });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ACADEMIC_AUTO_SCHEDULE_REQUEST", entityType: "ClassGroup", entityId: params.id, metadata: { requested: input.sessionCount, created: result.created.length, remaining: result.remaining }, ip });
    return json(result);
  },
});

route("GET", "admin/classes/:id/schedule", {
  auth: [...adminOnly],
  handler: async ({ params }) => {
    const cls = await prisma.classGroup.findUniqueOrThrow({ where: { id: params.id }, include: { classroom: true, teacher: { select: { id: true, firstName: true, lastName: true } }, course: { select: { titleFa: true, titleEn: true } } } });
    const sessions = await prisma.classSession.findMany({ where: { classId: params.id }, orderBy: { startsAt: "asc" } });
    const availability = await prisma.teacherAvailability.findMany({ where: { teacherId: cls.teacherId }, orderBy: [{ weekday: "asc" }, { startMinute: "asc" }] });
    return json({ class: cls, sessions, availability });
  },
});

route("POST", "admin/classes/:id/sessions", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(
      z.object({
        startsAt: z.string().min(8),
        endsAt: z.string().min(8),
        kind: z.enum(["REGULAR", "MAKEUP", "EXAM", "PRIVATE"]).default("REGULAR"),
        roomName: z.string().trim().max(80).optional().or(z.literal("")),
        notes: z.string().trim().max(1000).optional().or(z.literal("")),
        force: z.boolean().default(false),
        overrideReason: z.string().trim().max(1000).optional().or(z.literal("")),
      }),
      body,
    );
    const startsAt = parseDateInput(input.startsAt);
    const endsAt = parseDateInput(input.endsAt);
    if (!startsAt || !endsAt || endsAt <= startsAt) throw new ApiError(400, "VALIDATION_ERROR", { endsAt: "MUST_BE_AFTER_START" });
    const result = await createSessionWithOverride({ classId: params.id, startsAt, endsAt, kind: input.kind, roomName: input.roomName || null, notes: input.notes || null, actorId: user!.id, force: input.force, overrideReason: input.overrideReason || undefined });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ACADEMIC_SESSION_CREATED", entityType: "ClassSession", entityId: result.session.id, metadata: { overridden: result.conflicts.length > 0 }, ip });
    return json(result, 201);
  },
});

route("PATCH", "admin/sessions/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ status: z.enum(["SCHEDULED", "CANCELLED", "DONE"]).optional(), startsAt: z.string().optional(), endsAt: z.string().optional(), roomName: z.string().trim().max(80).optional().or(z.literal("")), notes: z.string().trim().max(1000).optional().or(z.literal("")) }), body);
    const existing = await prisma.classSession.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "SESSION_NOT_FOUND");
    const startsAt = input.startsAt ? parseDateInput(input.startsAt) : existing.startsAt;
    const endsAt = input.endsAt ? parseDateInput(input.endsAt) : existing.endsAt;
    if (!startsAt || !endsAt || endsAt <= startsAt) throw new ApiError(400, "VALIDATION_ERROR", { endsAt: "MUST_BE_AFTER_START" });
    const session = await prisma.classSession.update({ where: { id: existing.id }, data: { ...(input.status ? { status: input.status } : {}), startsAt, endsAt, roomName: input.roomName !== undefined ? input.roomName || null : existing.roomName, notes: input.notes !== undefined ? input.notes || null : existing.notes } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ACADEMIC_SESSION_UPDATED", entityType: "ClassSession", entityId: session.id, metadata: { status: session.status }, ip });
    return json({ session });
  },
});

route("DELETE", "admin/sessions/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, ip }) => {
    const existing = await prisma.classSession.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "SESSION_NOT_FOUND");
    if (existing.status === "DONE") throw new ApiError(409, "COMPLETED_SESSION_ARCHIVED");
    await prisma.classSession.delete({ where: { id: existing.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ACADEMIC_SESSION_DELETED", entityType: "ClassSession", entityId: existing.id, ip });
    return json({ ok: true });
  },
});

// ----- Enrollment -----

route("POST", "admin/classes/:id/enrollments", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ studentId: z.string().min(1).max(60), exceptionNote: z.string().trim().max(600).optional().or(z.literal("")) }), body);
    const cls = await prisma.classGroup.findUnique({ where: { id: params.id }, include: { course: true, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
    if (!cls) throw new ApiError(404, "CLASS_NOT_FOUND");
    const student = await prisma.user.findFirst({ where: { id: input.studentId, role: "STUDENT" } });
    if (!student) throw new ApiError(404, "STUDENT_NOT_FOUND");
    const { enrollment, missingPrereqs } = await prisma.$transaction(async (tx) => {
      const { existing, missingPrereqs } = await reserveSeat(tx, cls, input.studentId, input.exceptionNote);
      const row = existing
        ? await tx.enrollment.update({ where: { id: existing.id }, data: { status: "ACTIVE", enrolledAt: new Date(), completedAt: null, exceptionNote: input.exceptionNote || existing.exceptionNote } })
        : await tx.enrollment.create({ data: { studentId: input.studentId, classId: cls.id, exceptionNote: input.exceptionNote || null } });
      let convo = await tx.conversation.findUnique({ where: { classId: cls.id } });
      if (!convo) convo = await tx.conversation.create({ data: { type: "GROUP", classId: cls.id, title: `${cls.course.titleEn} — ${cls.code}`, participants: { create: [{ userId: cls.teacherId }] } } });
      await tx.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: convo.id, userId: input.studentId } }, create: { conversationId: convo.id, userId: input.studentId }, update: {} });
      await tx.notification.create({ data: { userId: input.studentId, type: "CLASS", titleFa: `شما در کلاس ${cls.code} ثبت‌نام شدید`, titleEn: `You were enrolled in class ${cls.code}`, bodyFa: `دورهٔ «${cls.course.titleFa}» به کلاس‌های شما افزوده شد.`, bodyEn: `“${cls.course.titleEn}” has been added to your classes.`, link: "/student/classes" } });
      return { enrollment: row, missingPrereqs };
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ENROLLMENT_CREATED", entityType: "Enrollment", entityId: enrollment.id, metadata: { classId: cls.id, studentId: input.studentId, exception: Boolean(input.exceptionNote), missingPrereqs }, ip });
    return json({ enrollment, missingPrereqs }, 201);
  },
});

route("DELETE", "admin/enrollments/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, ip }) => {
    const enrollment = await prisma.enrollment.findUnique({ where: { id: params.id }, include: { class: { select: { conversation: { select: { id: true } } } } } });
    if (!enrollment) throw new ApiError(404, "ENROLLMENT_NOT_FOUND");
    if (enrollment.status === "COMPLETED") throw new ApiError(409, "HISTORY_IS_PERMANENT");
    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.enrollment.updateMany({ where: { id: enrollment.id, status: "ACTIVE" }, data: { status: "WITHDRAWN", completedAt: new Date() } });
      if (!changed.count) throw new ApiError(409, "ENROLLMENT_NOT_ACTIVE");
      if (enrollment.class.conversation) await tx.conversationParticipant.deleteMany({ where: { conversationId: enrollment.class.conversation.id, userId: enrollment.studentId } });
      return tx.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ENROLLMENT_DROPPED", entityType: "Enrollment", entityId: enrollment.id, ip });
    return json({ enrollment: updated });
  },
});

/** Completes an enrollment, applies passing rules, records progression and optionally issues a certificate. */
route("POST", "admin/enrollments/:id/complete", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ finalGrade: z.number().int().min(0).max(100), exceptionPass: z.boolean().optional().default(false), exceptionNote: z.string().trim().max(600).optional().or(z.literal("")), issueCertificate: z.boolean().optional().default(true) }), body);
    const policy = await getAcademicPolicy();
    const enrollment = await prisma.enrollment.findUnique({
      where: { id: params.id },
      include: { student: { select: { id: true, firstName: true, lastName: true } }, class: { include: { course: true } } },
    });
    if (!enrollment) throw new ApiError(404, "ENROLLMENT_NOT_FOUND");
    if (enrollment.status !== "ACTIVE") throw new ApiError(409, "ENROLLMENT_NOT_ACTIVE");
    const meetsRule = input.finalGrade >= policy.passScore;
    if (!meetsRule && input.exceptionPass) {
      if (!policy.allowAdminException) throw new ApiError(403, "EXCEPTIONS_DISABLED");
      if (!input.exceptionNote) throw new ApiError(400, "EXCEPTION_NOTE_REQUIRED");
    }
    const passed = meetsRule || input.exceptionPass;
    const {result,certificate} = await prisma.$transaction(async (tx) => {
      const locked=await tx.$queryRaw<{status:string}[]>`SELECT status FROM "Enrollment" WHERE id=${enrollment.id} FOR UPDATE`;
      if(locked[0]?.status!=="ACTIVE") throw new ApiError(409,"ENROLLMENT_NOT_ACTIVE");
      const updated = await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: "COMPLETED", completedAt: new Date(), finalGrade: input.finalGrade, passed, exceptionNote: input.exceptionPass && !meetsRule ? input.exceptionNote : enrollment.exceptionNote } });
      if (passed) {
        const fromLevel = enrollment.class.course.levelCode;
        const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
        const toLevel = order[Math.min(order.indexOf(fromLevel) + 1, order.length - 1)];
        await tx.progressionRecord.create({ data: { studentId: enrollment.studentId, languageCode: enrollment.class.course.languageCode, fromLevel, toLevel: toLevel === fromLevel ? fromLevel : toLevel, status: "PASSED", termLabel: enrollment.class.termId, note: input.exceptionPass && !meetsRule ? `Admin exception: ${input.exceptionNote}` : null, decidedBy: user!.id } });
      }

    let certificate: { id: string; certificateNumber: string; verificationCode: string } | null = null;
    const overallOk = input.finalGrade >= policy.certificateMinOverall;
    if (passed && input.issueCertificate && policy.autoCertificateOnCompletion && overallOk) {
      certificate = await issueCertificateFor({ studentId: enrollment.studentId, classId: enrollment.classId, actorId: user!.id, enrollmentId: enrollment.id },tx);
    }
    await tx.notification.create({ data: { userId: enrollment.studentId, type: "GRADE", titleFa: `نتیجهٔ کلاس ${enrollment.class.code} ثبت شد`, titleEn: `Final result for class ${enrollment.class.code}`, bodyFa: `نمرهٔ نهایی ${input.finalGrade} از ۱۰۰ — ${passed ? "قبول" : "نیاز به تلاش بیشتر"}.`, bodyEn: `Final grade ${input.finalGrade}/100 — ${passed ? "passed" : "not passed"}.`, link: "/student/reports" } });
      return {result:updated,certificate};
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ENROLLMENT_COMPLETED", entityType: "Enrollment", entityId: enrollment.id, metadata: { finalGrade: input.finalGrade, passed, exception: input.exceptionPass && !meetsRule, certificateId: certificate?.id ?? null }, ip });
    return json({ enrollment: result, passed, certificate });
  },
});

async function nextCertificate(tx:Prisma.TransactionClient,language:string,level:string){
  await tx.$executeRaw`LOCK TABLE "Certificate" IN SHARE ROW EXCLUSIVE MODE`;
  let index=await tx.certificate.count({where:{languageCode:language,levelCode:level}});
  let value: ReturnType<typeof certificateIdentity>;
  do {
    value=certificateIdentity(language,level,++index);
  } while(await tx.certificate.findUnique({where:{certificateNumber:value.certificateNumber},select:{id:true}}));
  return value;
}

async function issueCertificateFor(input: { studentId: string; classId: string; actorId: string; enrollmentId?: string },tx:Prisma.TransactionClient) {
  const cls = await tx.classGroup.findUniqueOrThrow({ where: { id: input.classId }, include: { course: true } });
  const {languageCode,levelCode}=cls.course;
  const {certificateNumber,verificationCode}=await nextCertificate(tx,languageCode,levelCode);
  const existing=await tx.certificate.findFirst({where:{studentId:input.studentId,languageCode,levelCode,status:"VALID"}});
  if(existing){
    if(input.enrollmentId)return existing;
    throw new ApiError(409,"CERTIFICATE_ALREADY_ISSUED");
  }
  const certificate = await tx.certificate.create({
    data: {
      certificateNumber,
      verificationCode,
      studentId: input.studentId,
      titleFa: `گواهی پایان دورهٔ ${cls.course.levelCode} — ${cls.course.languageCode === "en" ? "زبان انگلیسی" : "زبان ترکی استانبولی"}`,
      titleEn: `${cls.course.levelCode} Course Completion Certificate — ${cls.course.languageCode === "en" ? "English" : "Turkish"}`,
      languageCode: cls.course.languageCode,
      levelCode: cls.course.levelCode,
      courseTitleFa: cls.course.titleFa,
      courseTitleEn: cls.course.titleEn,
      issueDate: new Date(),
      issuedBy: input.actorId,
    },
  });
  await tx.notification.create({ data: { userId: input.studentId, type: "ACHIEVEMENT", titleFa: "گواهی شما صادر شد", titleEn: "Your certificate is ready", bodyFa: `گواهی ${certificate.certificateNumber} در بخش گواهی‌های شما قابل مشاهده است.`, bodyEn: `Certificate ${certificate.certificateNumber} is available in your certificates.`, link: "/student/certificates" } });
  return certificate;
}

// ----- Certificates -----

route("GET", "admin/certificates", {
  auth: [...adminOnly],
  handler: async () => {
    const certificates = await prisma.certificate.findMany({ include: { student: { select: { firstName: true, lastName: true, mobile: true } } }, orderBy: { issueDate: "desc" } });
    return json({ certificates });
  },
});

route("POST", "admin/certificates", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ studentId: z.string().min(1).max(60), classId: z.string().min(1).max(60) }), body);
    const completed = await prisma.enrollment.findUnique({ where: { studentId_classId: { studentId: input.studentId, classId: input.classId } } });
    if (completed?.status !== "COMPLETED" || !completed.passed) throw new ApiError(409, "COMPLETION_REQUIRED");
    const certificate=await prisma.$transaction(tx=>issueCertificateFor({...input,actorId:user!.id},tx));
    await audit({ actorId: user!.id, actorRole: user!.role, action: "CERTIFICATE_ISSUED", entityType: "Certificate", entityId: certificate.id, ip });
    return json({ certificate }, 201);
  },
});

route("POST", "admin/certificates/:id/:action", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const existing = await prisma.certificate.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "CERTIFICATE_NOT_FOUND");
    const input = parseWith(z.object({ reason: z.string().trim().min(3).max(600) }).optional(), body ?? {});
    if (params.action === "revoke") {
      if (existing.status !== "VALID") throw new ApiError(409, "ALREADY_REVOKED");
      const changed=await prisma.certificate.updateMany({where:{id:existing.id,status:"VALID"},data:{status:"REVOKED"}});
      if(!changed.count)throw new ApiError(409,"ALREADY_REVOKED");
      const certificate={...existing,status:"REVOKED"};
      await audit({ actorId: user!.id, actorRole: user!.role, action: "CERTIFICATE_REVOKED", entityType: "Certificate", entityId: existing.id, metadata: { reason: input?.reason ?? null }, ip });
      return json({ certificate });
    }
    if (params.action === "reissue") {
      if (existing.status !== "REVOKED") throw new ApiError(409, "REVOKE_BEFORE_REISSUE");
      const certificate=await prisma.$transaction(async tx=>{
        const identity=await nextCertificate(tx,existing.languageCode,existing.levelCode);
        const current=await tx.certificate.findUniqueOrThrow({where:{id:existing.id}});
        if(current.status!=="REVOKED")throw new ApiError(409,"REVOKE_BEFORE_REISSUE");
        if(await tx.certificate.findFirst({where:{studentId:existing.studentId,languageCode:existing.languageCode,levelCode:existing.levelCode,status:"VALID"}})) throw new ApiError(409,"CERTIFICATE_ALREADY_ISSUED");
        await tx.certificate.update({where:{id:existing.id},data:{status:"SUPERSEDED"}});
        return tx.certificate.create({
        data: { certificateNumber: identity.certificateNumber, verificationCode: identity.verificationCode, studentId: existing.studentId, titleFa: existing.titleFa, titleEn: existing.titleEn, languageCode: existing.languageCode, levelCode: existing.levelCode, courseTitleFa: existing.courseTitleFa, courseTitleEn: existing.courseTitleEn, issueDate: new Date(), version: existing.version + 1, previousVersionId: existing.id, issuedBy: user!.id },
      });
      });
      await audit({ actorId: user!.id, actorRole: user!.role, action: "CERTIFICATE_REISSUED", entityType: "Certificate", entityId: certificate.id, metadata: { previousVersionId: existing.id }, ip });
      return json({ certificate }, 201);
    }
    throw new ApiError(400, "UNKNOWN_ACTION");
  },
});

// ----- Grade review resolution -----

route("POST", "admin/reviews/:id/resolve", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ adminDecision: z.string().trim().min(3).max(2000), status: z.enum(["APPROVED", "REJECTED"]).default("APPROVED") }), body);
    const review = await prisma.gradeReviewRequest.findUnique({ where: { id: params.id } });
    if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND");
    if (["APPROVED", "REJECTED"].includes(review.status)) throw new ApiError(409, "REVIEW_ALREADY_RESOLVED");
    const updated = await prisma.gradeReviewRequest.update({ where: { id: review.id }, data: { adminDecision: input.adminDecision, status: input.status, resolvedAt: new Date() } });
    await prisma.notification.create({ data: { userId: review.studentId, type: "GRADE", titleFa: "نتیجهٔ بازبینی نمره اعلام شد", titleEn: "Grade review resolved", bodyFa: input.adminDecision.slice(0, 400), bodyEn: input.adminDecision.slice(0, 400), link: "/student/reports" } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GRADE_REVIEW_RESOLVED", entityType: "GradeReviewRequest", entityId: review.id, metadata: { status: input.status }, ip });
    return json({ review: updated });
  },
});

// ----- Books -----

const bookSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  languageCode: z.enum(["en", "tr"]),
  levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  descriptionFa: z.string().trim().max(2000).optional().or(z.literal("")),
  descriptionEn: z.string().trim().max(2000).optional().or(z.literal("")),
  isbn: z.string().trim().max(30).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

route("POST", "admin/books", {
  auth: [...adminOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(bookSchema, body);
    const book = await prisma.book.create({ data: { ...input, descriptionFa: input.descriptionFa || null, descriptionEn: input.descriptionEn || null, isbn: input.isbn || null, createdBy: user!.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "BOOK_CREATED", entityType: "Book", entityId: book.id, ip });
    return json({ book }, 201);
  },
});

route("PATCH", "admin/books/:id", {
  auth: [...adminOnly],
  handler: async ({ params, body }) => {
    const input = parseWith(bookSchema.partial(), body);
    const data: Record<string, unknown> = { ...input };
    if (input.descriptionFa !== undefined) data.descriptionFa = input.descriptionFa || null;
    if (input.descriptionEn !== undefined) data.descriptionEn = input.descriptionEn || null;
    if (input.isbn !== undefined) data.isbn = input.isbn || null;
    const book = await prisma.book.update({ where: { id: params.id }, data });
    return json({ book });
  },
});

route("DELETE", "admin/books/:id", {
  auth: [...adminOnly],
  handler: async ({ user, params, ip }) => {
    const book = await prisma.book.findUnique({ where: { id: params.id } });
    if (!book) throw new ApiError(404, "BOOK_NOT_FOUND");
    await prisma.book.update({ where: { id: book.id }, data: { isActive: false } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "BOOK_ARCHIVED", entityType: "Book", entityId: book.id, ip });
    return json({ ok: true });
  },
});

// ----- Placement result conversion -----

route("POST", "admin/placements/:id/convert", {
  auth: [...adminOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ status: z.enum(["CONFIRMED"]).default("CONFIRMED"), levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).optional(), note: z.string().trim().max(500).optional().or(z.literal("")) }), body);
    const placement = await prisma.placementResult.findUnique({ where: { id: params.id } });
    if (!placement) throw new ApiError(404, "PLACEMENT_NOT_FOUND");
    const updated = await prisma.placementResult.update({ where: { id: placement.id }, data: { status: input.status, levelCode: input.levelCode ?? placement.levelCode, confirmedBy: user!.id } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "PLACEMENT_CONFIRMED", entityType: "PlacementResult", entityId: placement.id, metadata: { status: input.status, levelCode: updated.levelCode, note: input.note || null }, ip });
    return json({ placement: updated });
  },
});

export { randomBytes as _randomBytes };
