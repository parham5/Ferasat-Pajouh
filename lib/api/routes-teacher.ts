import { z } from "zod";
import { prisma } from "@/lib/db";
import { ApiError, audit, json, parseWith, rateLimit, route } from "@/lib/api/core";
import { gradeManualAnswer, notifyAttemptGraded, setAttemptResultsPublished } from "@/lib/services/exam-engine";
import { evaluateAchievements } from "@/lib/services/gamification";
import { overallFromSkills, clampGrade } from "@/lib/services/results";
import { ensureClassConversation } from "@/lib/services/communication";
import { conversationMessages, listConversationsFor, notifyClassStudents, sendConversationMessage } from "@/lib/api/messaging";
import { parseDateInput } from "@/lib/api/date-utils";

const teacherOnly = ["TEACHER"] as const;

async function ownClass(teacherId: string, classId: string) {
  const cls = await prisma.classGroup.findUnique({ where: { id: classId }, include: { classroom: true, course: true } });
  if (!cls) throw new ApiError(404, "CLASS_NOT_FOUND");
  if (cls.teacherId !== teacherId) throw new ApiError(403, "NOT_YOUR_CLASS");
  return cls;
}

async function ownExam(teacherId: string, examId: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw new ApiError(404, "EXAM_NOT_FOUND");
  if (exam.classId) {
    const cls = await prisma.classGroup.findUnique({ where: { id: exam.classId }, select: { teacherId: true } });
    if (cls?.teacherId === teacherId) return exam;
  } else if (exam.createdById === teacherId) return exam;
  throw new ApiError(403, "FORBIDDEN");
}

async function teacherAttempt(teacherId: string, attemptId: string) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true, student: { select: { id: true, firstName: true, lastName: true, mobile: true } } } });
  if (!attempt) throw new ApiError(404, "ATTEMPT_NOT_FOUND");
  await ownExam(teacherId, attempt.examId);
  return attempt;
}

async function teacherStudent(teacherId: string, studentId: string) {
  const enrollment = await prisma.enrollment.findFirst({ where: { studentId, class: { teacherId } }, select: { id: true } });
  if (!enrollment) throw new ApiError(403, "STUDENT_NOT_IN_YOUR_CLASSES");
  return enrollment;
}

const isoDate = z.union([z.string(), z.null()]).optional();
const questionInput = z.object({
  languageCode: z.enum(["en", "tr"]),
  levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  skill: z.enum(["READING", "WRITING", "SPEAKING", "LISTENING", "GRAMMAR", "VOCABULARY"]),
  type: z.enum(["MCQ", "MULTI", "TRUE_FALSE", "MATCHING", "FILL_BLANK", "SHORT_ANSWER", "ESSAY", "SPEAKING"]),
  category: z.string().trim().max(80).optional().or(z.literal("")),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).default("MEDIUM"),
  prompt: z.string().trim().min(3).max(3000),
  promptFa: z.string().trim().max(3000).optional().or(z.literal("")),
  options: z.unknown().optional(),
  correctAnswer: z.unknown().optional(),
  explanation: z.string().trim().max(3000).optional().or(z.literal("")),
  audioFileId: z.string().max(60).optional().nullable(),
  audioText: z.string().trim().max(3000).optional().or(z.literal("")),
  points: z.number().int().min(1).max(100).default(10),
});

type QuestionInput = z.infer<typeof questionInput>;

function choicesOf(options: unknown): string[] {
  if (Array.isArray(options)) return options.map((v) => String(v).trim()).filter(Boolean);
  if (options && typeof options === "object" && Array.isArray((options as { choices?: unknown[] }).choices)) {
    return (options as { choices: unknown[] }).choices.map((v) => String(v).trim()).filter(Boolean);
  }
  return [];
}

function normalizeQuestion(input: QuestionInput): { options: unknown; correctAnswer: unknown; points: number } {
  const fail = (field: string, code: string): never => {
    throw new ApiError(400, "VALIDATION_ERROR", { [field]: code });
  };
  let options: unknown = null;
  let correctAnswer: unknown = null;
  switch (input.type) {
    case "MCQ": {
      const choices = choicesOf(input.options);
      if (choices.length < 2 || choices.length > 8) fail("options", "NEED_2_TO_8_CHOICES");
      if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) fail("options", "DUPLICATE_CHOICES");
      const answer = String(input.correctAnswer ?? "").trim();
      if (!choices.includes(answer)) fail("correctAnswer", "ANSWER_MUST_BE_A_CHOICE");
      options = { choices };
      correctAnswer = answer;
      break;
    }
    case "TRUE_FALSE": {
      const answer = String(input.correctAnswer ?? "").trim().toLowerCase();
      if (!["true", "false"].includes(answer)) fail("correctAnswer", "TRUE_OR_FALSE");
      options = { choices: ["true", "false"] };
      correctAnswer = answer;
      break;
    }
    case "MULTI": {
      const choices = choicesOf(input.options);
      if (choices.length < 2 || choices.length > 8) fail("options", "NEED_2_TO_8_CHOICES");
      if (!Array.isArray(input.correctAnswer)) fail("correctAnswer", "ARRAY_REQUIRED");
      const given = (input.correctAnswer as unknown[]).map((v) => String(v).trim());
      if (given.length === 0 || given.some((a) => !choices.includes(a))) fail("correctAnswer", "ANSWERS_MUST_BE_CHOICES");
      options = { choices };
      correctAnswer = Array.from(new Set(given));
      break;
    }
    case "MATCHING": {
      const raw = (input.options ?? {}) as { left?: { id?: unknown; text?: unknown }[]; right?: { id?: unknown; text?: unknown }[] };
      const left = (raw.left ?? []).map((p) => ({ id: String(p.id ?? "").trim(), text: String(p.text ?? "").trim() }));
      const right = (raw.right ?? []).map((p) => ({ id: String(p.id ?? "").trim(), text: String(p.text ?? "").trim() }));
      if (left.length < 2 || left.length > 8 || right.length !== left.length) fail("options", "MATCHING_PAIRS_2_TO_8");
      if (left.some((p) => !p.id || !p.text) || right.some((p) => !p.id || !p.text)) fail("options", "MATCHING_TEXT_REQUIRED");
      const leftIds = new Set(left.map((p) => p.id));
      const rightIds = new Set(right.map((p) => p.id));
      if (leftIds.size !== left.length || rightIds.size !== right.length) fail("options", "DUPLICATE_IDS");
      if (!input.correctAnswer || typeof input.correctAnswer !== "object" || Array.isArray(input.correctAnswer)) fail("correctAnswer", "MAPPING_REQUIRED");
      const map = input.correctAnswer as Record<string, unknown>;
      const normalized: Record<string, string> = {};
      for (const id of leftIds) {
        const target = String(map[id] ?? "");
        if (!rightIds.has(target)) fail("correctAnswer", "MAPPING_TARGET_INVALID");
        normalized[id] = target;
      }
      if (new Set(Object.values(normalized)).size !== Object.keys(normalized).length) fail("correctAnswer", "MAPPING_MUST_BE_ONE_TO_ONE");
      options = { left, right };
      correctAnswer = normalized;
      break;
    }
    case "FILL_BLANK": {
      const list = (Array.isArray(input.correctAnswer) ? input.correctAnswer : [input.correctAnswer]).map((v) => String(v ?? "").trim()).filter(Boolean);
      if (list.length === 0 || list.length > 10) fail("correctAnswer", "NEED_ACCEPTED_ANSWERS");
      options = null;
      correctAnswer = Array.from(new Set(list));
      break;
    }
    case "SHORT_ANSWER":
    case "ESSAY":
    case "SPEAKING": {
      options = null;
      correctAnswer = "Teacher graded";
      break;
    }
  }
  return { options, correctAnswer, points: input.points };
}

async function questionData(teacherId: string, input: QuestionInput) {
  const normalized = normalizeQuestion(input);
  if (input.audioFileId) {
    const file = await prisma.fileAsset.findUnique({ where: { id: input.audioFileId } });
    if (!file || (file.ownerId !== teacherId && file.visibility !== "PUBLIC")) throw new ApiError(403, "AUDIO_NOT_ACCESSIBLE");
  }
  return {
    teacherId,
    languageCode: input.languageCode,
    levelCode: input.levelCode,
    skill: input.skill,
    type: input.type,
    category: input.category || null,
    difficulty: input.difficulty,
    prompt: input.prompt,
    promptFa: input.promptFa || null,
    options: (normalized.options ?? undefined) as object | undefined,
    correctAnswer: normalized.correctAnswer as object | string | string[],
    explanation: input.explanation || null,
    audioFileId: input.audioFileId || null,
    audioText: input.audioText || null,
    points: normalized.points,
  };
}

// ---------- Dashboard & classes ----------

route("GET", "teacher/summary", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const teacherId = user!.id;
    const now = new Date();
    const classes = await prisma.classGroup.findMany({
      where: { teacherId },
      include: {
        course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } },
        _count: { select: { enrollments: { where: { status: "ACTIVE" } } } },
        sessions: { where: { startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 1 },
      },
      orderBy: { startDate: "desc" },
    });
    const classIds = classes.map((c) => c.id);
    const [upcomingSessions, pendingSubmissions, manualAttempts, pendingReviews, unread, announcements] = await Promise.all([
      classIds.length ? prisma.classSession.findMany({ where: { classId: { in: classIds }, startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 6, include: { class: { include: { course: { select: { titleFa: true, titleEn: true } } } } } }) : Promise.resolve([]),
      prisma.assignmentSubmission.findMany({ where: { status: { in: ["SUBMITTED", "LATE"] }, assignment: { classId: { in: classIds } } }, take: 20, orderBy: { submittedAt: "asc" }, include: { student: { select: { firstName: true, lastName: true } }, assignment: { select: { title: true, maxScore: true, classId: true } } } }),
      prisma.examAttempt.findMany({ where: { status: "SUBMITTED", manualPending: true, exam: { classId: { in: classIds } } }, take: 20, include: { student: { select: { firstName: true, lastName: true } }, exam: { select: { title: true, classId: true, id: true } } } }),
      prisma.gradeReviewRequest.count({ where: { status: { in: ["PENDING", "TEACHER_RESPONDED"] }, OR: [{ attemptId: { not: null } }, { reportCardId: { not: null } }] } }),
      prisma.notification.count({ where: { userId: teacherId, readAt: null } }),
      prisma.announcement.findMany({ where: { OR: [{ audience: { in: ["ALL", "TEACHER"] } }, ...(classIds.length ? [{ audience: { in: classIds.map((id) => `CLASS:${id}`) } }] : [])], isPublished: true }, orderBy: { publishedAt: "desc" }, take: 3 }),
    ]);
    // Reviews must belong to this teacher's classes; refine count in a separate exact query.
    const reviews = await teacherReviewList(teacherId);
    const openReviews = reviews.filter((r) => r.status === "PENDING" || r.status === "TEACHER_RESPONDED").length;
    void pendingReviews;
    return json({ classes, upcomingSessions, pendingSubmissions: pendingSubmissions.slice(0, 8), pendingSubmissionCount: pendingSubmissions.length, manualAttempts: manualAttempts.slice(0, 8), manualPendingCount: manualAttempts.length, openReviews, unread, announcements });
  },
});

async function teacherReviewList(teacherId: string) {
  const rows = await prisma.gradeReviewRequest.findMany({
    where: {
      OR: [{ attemptId: { not: null } }, { reportCardId: { not: null } }],
    },
    include: {
      reportCard: { select: { id: true, overall: true, termLabelFa: true, termLabelEn: true, classId: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const examIds = rows.filter((r) => r.attemptId).map((r) => r.attemptId as string);
  const studentIds = Array.from(new Set(rows.map((r) => r.studentId)));
  const [attempts, students, myClasses] = await Promise.all([
    examIds.length ? prisma.examAttempt.findMany({ where: { id: { in: examIds } }, select: { id: true, examId: true, exam: { select: { title: true, classId: true } } } }) : Promise.resolve([]),
    studentIds.length ? prisma.user.findMany({ where: { id: { in: studentIds } }, select: { id: true, firstName: true, lastName: true } }) : Promise.resolve([]),
    prisma.classGroup.findMany({ where: { teacherId }, select: { id: true } }),
  ]);
  const myClassIds = new Set(myClasses.map((c) => c.id));
  const attemptMap = new Map(attempts.map((a) => [a.id, a]));
  const studentMap = new Map(students.map((s) => [s.id, s]));
  return rows
    .map((r) => {
      const attempt = r.attemptId ? attemptMap.get(r.attemptId) ?? null : null;
      return { ...r, student: studentMap.get(r.studentId) ?? null, attempt, classIdForReview: r.reportCard?.classId ?? attempt?.exam.classId ?? null };
    })
    .filter((r) => r.classIdForReview && myClassIds.has(r.classIdForReview));
}

route("GET", "teacher/classes", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({
      where: { teacherId: user!.id },
      include: {
        course: { include: { language: true, level: true } },
        term: true,
        classroom: true,
        _count: { select: { enrollments: { where: { status: "ACTIVE" } }, sessions: true, assignments: true, exams: true } },
        sessions: { where: { startsAt: { gte: new Date() }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 1 },
      },
      orderBy: { startDate: "desc" },
    });
    return json({ classes });
  },
});

route("GET", "teacher/classes/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    await ownClass(user!.id, params.id);
    await ensureClassConversation(params.id).catch(() => null);
    const cls = await prisma.classGroup.findUniqueOrThrow({
      where: { id: params.id },
      include: {
        course: { include: { language: true, level: true } },
        term: true,
        classroom: true,
        conversation: { select: { id: true, title: true } },
        sessions: { orderBy: { startsAt: "asc" } },
        enrollments: {
          include: { student: { select: { id: true, firstName: true, lastName: true, student: { select: { ageGroup: true, xp: true, level: true } } } } },
        },
        resources: { include: { file: { select: { id: true, originalName: true, mime: true, size: true } } }, orderBy: { createdAt: "desc" } },
        assignments: { orderBy: { dueAt: "desc" }, include: { _count: { select: { submissions: true } } } },
        exams: { orderBy: { createdAt: "desc" }, include: { _count: { select: { attempts: true, questions: true } } } },
        reportCards: { include: { student: { select: { firstName: true, lastName: true } } }, orderBy: { updatedAt: "desc" } },
      },
    });
    const announcements = await prisma.announcement.findMany({ where: { audience: `CLASS:${params.id}` }, orderBy: { createdAt: "desc" }, take: 20 });
    return json({ class: cls, announcements });
  },
});

route("GET", "teacher/students/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    await teacherStudent(user!.id, params.id);
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id, enrollments: { some: { studentId: params.id } } }, select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } } } });
    const classIds = classes.map((c) => c.id);
    const student = await prisma.user.findUniqueOrThrow({
      where: { id: params.id },
      select: {
        id: true, firstName: true, lastName: true, createdAt: true,
        student: { select: { ageGroup: true, xp: true, level: true } },
        enrollments: { where: { classId: { in: classIds } }, include: { class: { select: { id: true, code: true } } } },
        reportCards: { where: { classId: { in: classIds } }, orderBy: { publishedAt: "desc" } },
        submissions: { where: { assignment: { classId: { in: classIds } } }, include: { assignment: { select: { title: true, maxScore: true } } }, orderBy: { submittedAt: "desc" } },
        attempts: { where: { exam: { classId: { in: classIds } } }, include: { exam: { select: { title: true, kind: true, passScore: true } } }, orderBy: { startedAt: "desc" }, take: 30 },
      },
    });
    return json({ student, classes });
  },
});

// ---------- Availability ----------

const availabilitySchema = z.object({
  windows: z.array(z.object({ weekday: z.number().int().min(0).max(6), startMinute: z.number().int().min(0).max(1439), endMinute: z.number().int().min(1).max(1440) })).max(50),
});

route("GET", "teacher/availability", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const windows = await prisma.teacherAvailability.findMany({ where: { teacherId: user!.id }, orderBy: [{ weekday: "asc" }, { startMinute: "asc" }] });
    return json({ windows });
  },
});

route("PUT", "teacher/availability", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(availabilitySchema, body);
    const sorted = [...input.windows].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
    for (let i = 0; i < sorted.length; i++) {
      const w = sorted[i];
      if (w.endMinute - w.startMinute < 15) throw new ApiError(400, "VALIDATION_ERROR", { windows: "WINDOW_TOO_SHORT" });
      const next = sorted.slice(i + 1).find((n) => n.weekday === w.weekday);
      if (next && next.startMinute < w.endMinute) throw new ApiError(400, "VALIDATION_ERROR", { windows: "WINDOWS_OVERLAP" });
    }
    await prisma.$transaction([
      prisma.teacherAvailability.deleteMany({ where: { teacherId: user!.id } }),
      prisma.teacherAvailability.createMany({ data: sorted.map((w) => ({ teacherId: user!.id, ...w })) }),
    ]);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "TEACHER_AVAILABILITY_UPDATED", entityType: "TeacherAvailability", entityId: user!.id, metadata: { windows: sorted.length }, ip });
    return json({ windows: sorted });
  },
});

// ---------- Books & resources ----------

const bookSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  languageCode: z.enum(["en", "tr"]),
  levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  descriptionFa: z.string().trim().max(2000).optional().or(z.literal("")),
  descriptionEn: z.string().trim().max(2000).optional().or(z.literal("")),
  isbn: z.string().trim().max(30).optional().or(z.literal("")),
  isActive: z.boolean().optional().default(true),
});

route("GET", "teacher/books", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { course: { select: { languageCode: true, levelCode: true } } } });
    const pairs = Array.from(new Map(classes.map((c) => [`${c.course.languageCode}:${c.course.levelCode}`, c.course])).values());
    const books = await prisma.book.findMany({ where: { OR: [{ isActive: true, OR: pairs }, { createdBy: user!.id }] }, orderBy: [{ languageCode: "asc" }, { levelCode: "asc" }] });
    return json({ books, levels: pairs });
  },
});

route("POST", "teacher/books", {
  auth: [...teacherOnly],
  handler: async ({ user, body }) => {
    const input = parseWith(bookSchema, body);
    const book = await prisma.book.create({ data: { ...input, descriptionFa: input.descriptionFa || null, descriptionEn: input.descriptionEn || null, isbn: input.isbn || null, createdBy: user!.id } });
    return json({ book }, 201);
  },
});

route("PATCH", "teacher/books/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body }) => {
    const existing = await prisma.book.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "BOOK_NOT_FOUND");
    if (existing.createdBy !== user!.id) throw new ApiError(403, "ONLY_CREATOR_CAN_EDIT");
    const input = parseWith(bookSchema, body);
    const book = await prisma.book.update({ where: { id: existing.id }, data: { ...input, descriptionFa: input.descriptionFa || null, descriptionEn: input.descriptionEn || null, isbn: input.isbn || null } });
    return json({ book });
  },
});

route("DELETE", "teacher/books/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const existing = await prisma.book.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "BOOK_NOT_FOUND");
    if (existing.createdBy !== user!.id) throw new ApiError(403, "ONLY_CREATOR_CAN_DELETE");
    await prisma.book.delete({ where: { id: existing.id } });
    return json({ ok: true });
  },
});

const resourceSchema = z.object({
  classId: z.string().min(1).max(60),
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  descriptionFa: z.string().trim().max(1500).optional().or(z.literal("")),
  descriptionEn: z.string().trim().max(1500).optional().or(z.literal("")),
  kind: z.enum(["BOOK", "AUDIO", "VIDEO", "DOCUMENT", "LINK"]),
  url: z.string().trim().max(500).optional().or(z.literal("")),
  fileId: z.string().trim().max(60).optional().or(z.literal("")),
});

route("GET", "teacher/resources", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } }, orderBy: { startDate: "desc" } });
    const resources = await prisma.resource.findMany({
      where: { OR: [{ classId: { in: classes.map((c) => c.id) } }, { uploadedBy: user!.id }] },
      include: { file: { select: { id: true, originalName: true, mime: true, size: true } }, class: { select: { id: true, code: true } } },
      orderBy: { createdAt: "desc" },
    });
    return json({ resources, classes });
  },
});

route("POST", "teacher/resources", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(resourceSchema, body);
    await ownClass(user!.id, input.classId);
    const finalUrl = input.url ? normalizeResourceUrl(input.url) : null;
    if (!finalUrl && !input.fileId) throw new ApiError(400, "VALIDATION_ERROR", { url: "URL_OR_FILE_REQUIRED" });
    if (input.fileId) {
      const file = await prisma.fileAsset.findUnique({ where: { id: input.fileId } });
      if (!file || (file.ownerId !== user!.id && file.visibility === "PRIVATE")) throw new ApiError(403, "FILE_NOT_ACCESSIBLE");
    }
    const resource = await prisma.resource.create({
      data: {
        classId: input.classId,
        titleFa: input.titleFa,
        titleEn: input.titleEn,
        descriptionFa: input.descriptionFa || null,
        descriptionEn: input.descriptionEn || null,
        kind: input.kind,
        url: finalUrl,
        fileId: input.fileId || null,
        isApproved: true,
        uploadedBy: user!.id,
      },
    });
    if (input.fileId) await prisma.fileAsset.update({ where: { id: input.fileId }, data: { visibility: "CLASS" } }).catch(() => null);
    await notifyClassStudents(input.classId, { type: "CLASS", titleFa: `منبع تازه: ${input.titleFa}`, titleEn: `New resource: ${input.titleEn}`, bodyFa: "منبع آموزشی تازه در بخش محتوای کلاس منتشر شد.", bodyEn: "A new learning resource is available in your class materials.", link: "/student/materials" });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "RESOURCE_CREATED", entityType: "Resource", entityId: resource.id, ip });
    return json({ resource }, 201);
  },
});

function normalizeResourceUrl(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const url = new URL(trimmed);
    if (["http:", "https:"].includes(url.protocol)) return url.toString();
  } catch {
    /* invalid */
  }
  throw new ApiError(400, "VALIDATION_ERROR", { url: "INVALID_URL" });
}

route("DELETE", "teacher/resources/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const resource = await prisma.resource.findUnique({ where: { id: params.id } });
    if (!resource) throw new ApiError(404, "RESOURCE_NOT_FOUND");
    const allowed = resource.uploadedBy === user!.id || (resource.classId ? (await ownClass(user!.id, resource.classId).then(() => true).catch(() => false)) : false);
    if (!allowed) throw new ApiError(403, "FORBIDDEN");
    await prisma.resource.delete({ where: { id: resource.id } });
    return json({ ok: true });
  },
});

// ---------- Assignments ----------

const assignmentSchema = z.object({
  classId: z.string().min(1).max(60),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(5000),
  dueAt: z.string().min(1),
  maxScore: z.number().int().min(1).max(100).default(100),
  allowFile: z.boolean().default(true),
  isPublished: z.boolean().default(false),
});

route("GET", "teacher/assignments", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } } });
    const assignments = await prisma.assignment.findMany({
      where: { classId: { in: classes.map((c) => c.id) } },
      include: { class: { select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } } }, _count: { select: { submissions: true } }, submissions: { select: { status: true } } },
      orderBy: { dueAt: "desc" },
    });
    return json({ assignments, classes });
  },
});

route("POST", "teacher/assignments", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(assignmentSchema, body);
    const dueAt = parseDateInput(input.dueAt);
    if (!dueAt) throw new ApiError(400, "VALIDATION_ERROR", { dueAt: "INVALID_DATE" });
    await ownClass(user!.id, input.classId);
    const assignment = await prisma.assignment.create({ data: { ...input, dueAt, teacherId: user!.id } });
    if (assignment.isPublished) {
      await notifyClassStudents(assignment.classId, { type: "ASSIGNMENT", titleFa: `تکلیف تازه: ${assignment.title}`, titleEn: `New assignment: ${assignment.title}`, bodyFa: "تکلیف تازه در بخش تکالیف شما قرار گرفت.", bodyEn: "A new assignment is waiting in your assignments area.", link: "/student/assignments" });
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ASSIGNMENT_CREATED", entityType: "Assignment", entityId: assignment.id, ip });
    return json({ assignment }, 201);
  },
});

route("PATCH", "teacher/assignments/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body }) => {
    const existing = await prisma.assignment.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "ASSIGNMENT_NOT_FOUND");
    await ownClass(user!.id, existing.classId);
    const input = parseWith(assignmentSchema.partial(), body);
    const dueAt = input.dueAt ? parseDateInput(input.dueAt) : undefined;
    if (input.dueAt && !dueAt) throw new ApiError(400, "VALIDATION_ERROR", { dueAt: "INVALID_DATE" });
    if (input.classId && input.classId !== existing.classId) await ownClass(user!.id, input.classId);
    const assignment = await prisma.assignment.update({ where: { id: existing.id }, data: { ...input, ...(dueAt ? { dueAt } : {}) } });
    if (!existing.isPublished && assignment.isPublished) {
      await notifyClassStudents(assignment.classId, { type: "ASSIGNMENT", titleFa: `تکلیف تازه: ${assignment.title}`, titleEn: `New assignment: ${assignment.title}`, bodyFa: "تکلیف تازه در بخش تکالیف شما قرار گرفت.", bodyEn: "A new assignment is waiting in your assignments area.", link: "/student/assignments" });
    }
    return json({ assignment });
  },
});

route("DELETE", "teacher/assignments/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const existing = await prisma.assignment.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "ASSIGNMENT_NOT_FOUND");
    await ownClass(user!.id, existing.classId);
    if (existing.isPublished) {
      const count = await prisma.assignmentSubmission.count({ where: { assignmentId: existing.id } });
      if (count > 0) throw new ApiError(409, "HAS_SUBMISSIONS");
    }
    await prisma.assignment.delete({ where: { id: existing.id } });
    return json({ ok: true });
  },
});

route("GET", "teacher/assignments/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const assignment = await prisma.assignment.findUnique({
      where: { id: params.id },
      include: {
        class: { select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } } },
        submissions: { include: { student: { select: { id: true, firstName: true, lastName: true } }, attachments: { include: { file: { select: { id: true, originalName: true, mime: true, size: true } } } } }, orderBy: { submittedAt: "desc" } },
      },
    });
    if (!assignment) throw new ApiError(404, "ASSIGNMENT_NOT_FOUND");
    await ownClass(user!.id, assignment.classId);
    return json({ assignment });
  },
});

route("POST", "teacher/submissions/:id/grade", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ grade: z.number().int().min(0).max(100), feedback: z.string().trim().max(2000).optional().or(z.literal("")) }), body);
    const submission = await prisma.assignmentSubmission.findUnique({ where: { id: params.id }, include: { assignment: true } });
    if (!submission) throw new ApiError(404, "SUBMISSION_NOT_FOUND");
    await ownClass(user!.id, submission.assignment.classId);
    if (input.grade > submission.assignment.maxScore) throw new ApiError(400, "VALIDATION_ERROR", { grade: "ABOVE_MAX_SCORE" });
    const updated = await prisma.assignmentSubmission.update({
      where: { id: submission.id },
      data: { grade: input.grade, feedback: input.feedback || null, status: "GRADED", gradedAt: new Date(), gradedBy: user!.id },
    });
    await prisma.notification.create({ data: { userId: submission.studentId, type: "GRADE", titleFa: `نمرهٔ تکلیف ثبت شد: ${submission.assignment.title}`, titleEn: `Assignment graded: ${submission.assignment.title}`, bodyFa: `نمره ${input.grade} از ${submission.assignment.maxScore} همراه با بازخورد مدرس.`, bodyEn: `Score ${input.grade}/${submission.assignment.maxScore} with teacher feedback.`, link: "/student/assignments" } });
    await evaluateAchievements(submission.studentId).catch(() => []);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "ASSIGNMENT_GRADED", entityType: "AssignmentSubmission", entityId: submission.id, metadata: { grade: input.grade }, ip });
    return json({ submission: updated });
  },
});

// ---------- Question bank ----------

route("GET", "teacher/questions", {
  auth: [...teacherOnly],
  handler: async ({ user, query }) => {
    const where: Record<string, unknown> = { teacherId: user!.id };
    if (query.get("skill")) where.skill = query.get("skill");
    if (query.get("level")) where.levelCode = query.get("level");
    if (query.get("type")) where.type = query.get("type");
    const q = query.get("q")?.trim();
    if (q) where.OR = [{ prompt: { contains: q, mode: "insensitive" } }, { category: { contains: q, mode: "insensitive" } }];
    const questions = await prisma.question.findMany({ where, orderBy: { createdAt: "desc" }, take: 300 });
    return json({ questions });
  },
});

route("POST", "teacher/questions", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(questionInput, body);
    const data = await questionData(user!.id, input);
    const question = await prisma.question.create({ data });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "QUESTION_CREATED", entityType: "Question", entityId: question.id, metadata: { type: question.type }, ip });
    return json({ question }, 201);
  },
});

route("PATCH", "teacher/questions/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body }) => {
    const existing = await prisma.question.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "QUESTION_NOT_FOUND");
    if (existing.teacherId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    const input = parseWith(questionInput, body);
    const data = await questionData(user!.id, input);
    const question = await prisma.question.update({ where: { id: existing.id }, data });
    return json({ question });
  },
});

route("DELETE", "teacher/questions/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const existing = await prisma.question.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "QUESTION_NOT_FOUND");
    if (existing.teacherId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    const used = await prisma.examQuestion.count({ where: { questionId: existing.id } });
    if (used > 0) {
      await prisma.question.update({ where: { id: existing.id }, data: { isActive: false } });
      return json({ ok: true, archived: true });
    }
    await prisma.question.delete({ where: { id: existing.id } });
    return json({ ok: true, archived: false });
  },
});

// ---------- Exams ----------

const examInput = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(3000).optional().or(z.literal("")),
  languageCode: z.enum(["en", "tr"]),
  levelCode: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  kind: z.enum(["QUIZ", "PLACEMENT", "ACHIEVEMENT", "TERM"]).default("QUIZ"),
  mode: z.enum(["FIXED", "RANDOMIZED", "ADAPTIVE"]).default("FIXED"),
  classId: z.string().max(60).optional().nullable().or(z.literal("")),
  durationMinutes: z.number().int().min(1).max(300),
  passScore: z.number().int().min(0).max(100).optional().nullable(),
  questionCount: z.number().int().min(1).max(100).optional().nullable(),
  availableFrom: isoDate,
  availableUntil: isoDate,
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  maxAttempts: z.number().int().min(1).max(20).default(1),
  showResults: z.enum(["IMMEDIATELY", "AFTER_CLOSE", "MANUAL"]).default("AFTER_CLOSE"),
  questions: z.array(z.object({ questionId: z.string().min(1).max(60), points: z.number().int().min(1).max(100).optional(), order: z.number().int().min(1).max(500).optional() })).max(200).default([]),
});

async function buildExamData(teacherId: string, raw: unknown, isCreate: boolean) {
  const input = parseWith(examInput, raw);
  const availableFrom = input.availableFrom ? parseDateInput(input.availableFrom) : null;
  const availableUntil = input.availableUntil ? parseDateInput(input.availableUntil) : null;
  if (input.availableFrom && !availableFrom) throw new ApiError(400, "VALIDATION_ERROR", { availableFrom: "INVALID_DATE" });
  if (input.availableUntil && !availableUntil) throw new ApiError(400, "VALIDATION_ERROR", { availableUntil: "INVALID_DATE" });
  if (availableFrom && availableUntil && availableUntil <= availableFrom) throw new ApiError(400, "VALIDATION_ERROR", { availableUntil: "MUST_BE_AFTER_START" });
  if (input.classId) await ownClass(teacherId, input.classId);
  const uniqueIds = Array.from(new Set(input.questions.map((q) => q.questionId)));
  if (uniqueIds.length !== input.questions.length) throw new ApiError(400, "VALIDATION_ERROR", { questions: "DUPLICATE_QUESTIONS" });
  if (isCreate && uniqueIds.length === 0) throw new ApiError(400, "VALIDATION_ERROR", { questions: "QUESTIONS_REQUIRED" });
  if (uniqueIds.length) {
    const owned = await prisma.question.count({ where: { id: { in: uniqueIds }, teacherId, isActive: true } });
    if (owned !== uniqueIds.length) throw new ApiError(403, "QUESTIONS_MUST_BE_YOURS");
  }
  let questionCount: number | null = null;
  if (input.mode === "FIXED") {
    if (input.questionCount) throw new ApiError(400, "VALIDATION_ERROR", { questionCount: "NOT_USED_IN_FIXED_MODE" });
  } else {
    if (!input.questionCount) throw new ApiError(400, "VALIDATION_ERROR", { questionCount: "REQUIRED_FOR_RANDOM_OR_ADAPTIVE" });
    if (uniqueIds.length && input.questionCount > uniqueIds.length) throw new ApiError(400, "VALIDATION_ERROR", { questionCount: "MORE_THAN_POOL" });
    questionCount = input.questionCount;
  }
  const data = {
    title: input.title,
    description: input.description || null,
    languageCode: input.languageCode,
    levelCode: input.levelCode,
    kind: input.kind,
    mode: input.mode,
    classId: input.classId || null,
    durationMinutes: input.durationMinutes,
    passScore: input.passScore ?? null,
    questionCount,
    availableFrom,
    availableUntil,
    shuffleQuestions: input.shuffleQuestions || input.mode === "RANDOMIZED",
    shuffleOptions: input.shuffleOptions,
    maxAttempts: input.maxAttempts,
    showResults: input.showResults,
    adaptiveRules: input.mode === "ADAPTIVE" ? { upOnCorrect: true, downOnWrong: true, startDifficulty: "MEDIUM" } : undefined,
  };
  return { data, questions: input.questions };
}

route("GET", "teacher/exams", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } } });
    const exams = await prisma.exam.findMany({
      where: { OR: [{ classId: null, createdById: user!.id }, { classId: { in: classes.map((c) => c.id) } }] },
      include: { questions: {select: {questionId:true}}, class: { select: { id: true, code: true, teacherId: true, course: { select: { titleFa: true, titleEn: true } } } }, _count: { select: { questions: true, attempts: true } } },
      orderBy: { createdAt: "desc" },
    });
    const questions = await prisma.question.findMany({ where: { teacherId: user!.id, isActive: true }, orderBy: { createdAt: "desc" } });
    return json({ exams, classes, questions });
  },
});

route("POST", "teacher/exams", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const { data, questions } = await buildExamData(user!.id, body, true);
    const exam = await prisma.$transaction(async (tx) => {
      const created = await tx.exam.create({ data: { ...data, createdById: user!.id } });
      if (questions.length) {
        await tx.examQuestion.createMany({ data: questions.map((q, index) => ({ examId: created.id, questionId: q.questionId, order: q.order ?? index + 1, points: q.points ?? null })) });
      }
      return created;
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "EXAM_CREATED", entityType: "Exam", entityId: exam.id, metadata: { mode: exam.mode }, ip });
    return json({ exam }, 201);
  },
});

route("PATCH", "teacher/exams/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body }) => {
    const existing = await prisma.exam.findUnique({ where: { id: params.id }, include: { _count: { select: { attempts: true } } } });
    if (!existing) throw new ApiError(404, "EXAM_NOT_FOUND");
    await ownExam(user!.id, existing.id);
    const hasAttempts = existing._count.attempts > 0;
    const { data, questions } = await buildExamData(user!.id, body, false);
    if (hasAttempts && (questions.length > 0 || data.classId !== existing.classId)) throw new ApiError(409, "EXAM_HAS_ATTEMPTS");
    const exam = await prisma.$transaction(async (tx) => {
      const updated = await tx.exam.update({ where: { id: existing.id }, data: hasAttempts ? { ...data, mode: existing.mode, questionCount: existing.questionCount } : data });
      if (!hasAttempts && questions.length > 0) {
        await tx.examQuestion.deleteMany({ where: { examId: existing.id } });
        await tx.examQuestion.createMany({ data: questions.map((q, index) => ({ examId: existing.id, questionId: q.questionId, order: q.order ?? index + 1, points: q.points ?? null })) });
      }
      return updated;
    });
    return json({ exam });
  },
});

route("POST", "teacher/exams/:id/publish", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ isPublished: z.boolean() }), body);
    const existing = await prisma.exam.findUnique({ where: { id: params.id }, include: { _count: { select: { questions: true } } } });
    if (!existing) throw new ApiError(404, "EXAM_NOT_FOUND");
    await ownExam(user!.id, existing.id);
    if (input.isPublished && existing._count.questions === 0) throw new ApiError(409, "EXAM_EMPTY");
    const exam = await prisma.exam.update({ where: { id: existing.id }, data: { isPublished: input.isPublished } });
    if (input.isPublished && exam.classId) {
      await notifyClassStudents(exam.classId, { type: "EXAM", titleFa: `آزمون تازه: ${exam.title}`, titleEn: `New exam: ${exam.title}`, bodyFa: "آزمون تازه در بخش آزمون‌های شما منتشر شد.", bodyEn: "A new exam is published in your exams area.", link: "/student/exams" });
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: input.isPublished ? "EXAM_PUBLISHED" : "EXAM_UNPUBLISHED", entityType: "Exam", entityId: exam.id, ip });
    return json({ exam });
  },
});

route("GET", "teacher/exams/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    await ownExam(user!.id, params.id);
    const exam = await prisma.exam.findUniqueOrThrow({
      where: { id: params.id },
      include: {
        class: { select: { id: true, code: true } },
        questions: { orderBy: { order: "asc" }, include: { question: true } },
        attempts: { orderBy: { startedAt: "desc" }, include: { student: { select: { id: true, firstName: true, lastName: true } }, _count: { select: { answers: true } } } },
      },
    });
    return json({
      exam,
      attempts: exam.attempts.map((a) => ({
        id: a.id, student: a.student, attemptNumber: a.attemptNumber, status: a.status, startedAt: a.startedAt, submittedAt: a.submittedAt, expiresAt: a.expiresAt,
        score: a.score, maxScore: a.maxScore, manualPending: a.manualPending, resultsPublished: a.resultsPublished,
        integrityEvents: Array.isArray(a.integrityEvents) ? a.integrityEvents.length : 0,
      })),
    });
  },
});

route("GET", "teacher/attempts/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => {
    const attempt = await teacherAttempt(user!.id, params.id);
    const order = (attempt.questionsOrder as string[]) ?? [];
    const [questions, answers] = await Promise.all([
      prisma.question.findMany({ where: { id: { in: order } } }),
      prisma.attemptAnswer.findMany({ where: { attemptId: attempt.id } }),
    ]);
    const qMap = new Map(questions.map((q) => [q.id, q]));
    const aMap = new Map(answers.map((a) => [a.questionId, a]));
    const points = { ...((attempt.questionPoints as Record<string, number> | null) ?? {}) };
    return json({
      attempt: {
        id: attempt.id, status: attempt.status, score: attempt.score, maxScore: attempt.maxScore, manualPending: attempt.manualPending, resultsPublished: attempt.resultsPublished,
        startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, expiresAt: attempt.expiresAt, attemptNumber: attempt.attemptNumber, integrityEvents: attempt.integrityEvents,
        student: attempt.student, exam: { id: attempt.exam.id, title: attempt.exam.title, passScore: attempt.exam.passScore, showResults: attempt.exam.showResults, mode: attempt.exam.mode },
      },
      items: order.map((id) => {
        const q = qMap.get(id);
        const a = aMap.get(id);
        if (!q) return null;
        return {
          questionId: id, prompt: q.prompt, promptFa: q.promptFa, type: q.type, skill: q.skill, points: points[id] ?? q.points,
          options: q.options, correctAnswer: q.correctAnswer, explanation: q.explanation,
          answer: a?.answer ?? null, autoScore: a?.autoScore ?? null, manualScore: a?.manualScore ?? null, feedback: a?.feedback ?? null, flagged: a?.flagged ?? false,
        };
      }).filter(Boolean),
    });
  },
});

route("POST", "teacher/attempts/:id/grade", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ questionId: z.string().min(1).max(60), score: z.number().int().min(0).max(100), feedback: z.string().trim().max(2000).optional().or(z.literal("")) }), body);
    await teacherAttempt(user!.id, params.id);
    const attempt = await gradeManualAnswer({ attemptId: params.id, questionId: input.questionId, score: input.score, feedback: input.feedback || undefined, teacherId: user!.id });
    let finalized: { id: string; status: string; score: number | null; maxScore: number | null; manualPending: boolean; resultsPublished: boolean } = attempt;
    // Once all manual answers are graded, results become visible when the exam allows immediate/manual publication.
    if (!attempt.manualPending && !attempt.resultsPublished && attempt.exam.showResults === "IMMEDIATELY") {
      finalized = await setAttemptResultsPublished(attempt.id, true);
      await notifyAttemptGraded(attempt.id).catch(() => null);
    } else if (!attempt.manualPending && attempt.resultsPublished) {
      await notifyAttemptGraded(attempt.id).catch(() => null);
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: "EXAM_MANUAL_GRADE", entityType: "ExamAttempt", entityId: params.id, metadata: { questionId: input.questionId, score: input.score }, ip });
    return json({ attempt: { id: finalized.id, status: finalized.status, score: finalized.score, maxScore: finalized.maxScore, manualPending: finalized.manualPending, resultsPublished: finalized.resultsPublished } });
  },
});

route("POST", "teacher/attempts/:id/publish-results", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ published: z.boolean().default(true) }), body);
    const attempt = await teacherAttempt(user!.id, params.id);
    if (attempt.status === "IN_PROGRESS") throw new ApiError(409, "ATTEMPT_IN_PROGRESS");
    if (attempt.manualPending) throw new ApiError(409,"GRADING_INCOMPLETE");
    const updated = await setAttemptResultsPublished(attempt.id, input.published);
    if (input.published) await notifyAttemptGraded(attempt.id).catch(() => null);
    await audit({ actorId: user!.id, actorRole: user!.role, action: input.published ? "EXAM_RESULTS_PUBLISHED" : "EXAM_RESULTS_HIDDEN", entityType: "ExamAttempt", entityId: attempt.id, ip });
    return json({ resultsPublished: updated.resultsPublished });
  },
});

// ---------- Report cards & reviews ----------

const reportSchema = z.object({
  studentId: z.string().min(1).max(60),
  classId: z.string().min(1).max(60),
  termLabelFa: z.string().trim().min(2).max(120),
  termLabelEn: z.string().trim().min(2).max(120),
  reading: z.number().int().min(0).max(100),
  writing: z.number().int().min(0).max(100),
  speaking: z.number().int().min(0).max(100),
  listening: z.number().int().min(0).max(100),
  grammar: z.number().int().min(0).max(100).optional().nullable(),
  weaknesses: z.string().trim().max(2000).optional().or(z.literal("")),
  teacherComment: z.string().trim().max(2000).optional().or(z.literal("")),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
});

route("GET", "teacher/report-cards", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    const classes = await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } }, orderBy: { startDate: "desc" } });
    const classIds = classes.map((c) => c.id);
    const reportCards = await prisma.reportCard.findMany({
      where: { classId: { in: classIds } },
      include: { student: { select: { id: true, firstName: true, lastName: true } }, class: { select: { id: true, code: true } }, reviews: { orderBy: { createdAt: "desc" } } },
      orderBy: { updatedAt: "desc" },
    });
    const enrollments = await prisma.enrollment.findMany({ where: { classId: { in: classIds }, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { classId: true, studentId: true, status: true, student: { select: { id: true, firstName: true, lastName: true } } } });
    return json({ reportCards, classes, enrollments });
  },
});

route("POST", "teacher/report-cards", {
  auth: [...teacherOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(reportSchema, body);
    await ownClass(user!.id, input.classId);
    const enrolled = await prisma.enrollment.findUnique({ where: { studentId_classId: { studentId: input.studentId, classId: input.classId } } });
    if (!enrolled) throw new ApiError(400, "STUDENT_NOT_ENROLLED");
    const overall = overallFromSkills(input);
    const published = input.status === "PUBLISHED";
    const reportCard = await prisma.reportCard.upsert({
      where: { studentId_classId_termLabelEn: { studentId: input.studentId, classId: input.classId, termLabelEn: input.termLabelEn } },
      create: {
        studentId: input.studentId, classId: input.classId, termLabelFa: input.termLabelFa, termLabelEn: input.termLabelEn,
        reading: clampGrade(input.reading), writing: clampGrade(input.writing), speaking: clampGrade(input.speaking), listening: clampGrade(input.listening),
        grammar: input.grammar ?? null, overall, weaknesses: input.weaknesses || null, teacherComment: input.teacherComment || null,
        status: input.status, publishedAt: new Date(), createdBy: user!.id,
      },
      update: {
        termLabelFa: input.termLabelFa, reading: clampGrade(input.reading), writing: clampGrade(input.writing), speaking: clampGrade(input.speaking), listening: clampGrade(input.listening),
        grammar: input.grammar ?? null, overall, weaknesses: input.weaknesses || null, teacherComment: input.teacherComment || null,
        ...(published ? { status: "PUBLISHED" as const } : {}),
      },
    });
    if (published) {
      await prisma.notification.create({ data: { userId: input.studentId, type: "GRADE", titleFa: `کارنامهٔ «${input.termLabelFa}» منتشر شد`, titleEn: `Report card “${input.termLabelEn}” published`, bodyFa: `نمرهٔ کلی شما ${overall} از ۱۰۰ است.`, bodyEn: `Your overall score is ${overall}/100.`, link: "/student/reports" } });
    }
    await evaluateAchievements(input.studentId).catch(() => []);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "REPORT_CARD_SAVED", entityType: "ReportCard", entityId: reportCard.id, metadata: { status: reportCard.status, overall }, ip });
    return json({ reportCard }, 201);
  },
});

route("PATCH", "teacher/report-cards/:id", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const existing = await prisma.reportCard.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "REPORT_CARD_NOT_FOUND");
    await ownClass(user!.id, existing.classId);
    const input = parseWith(reportSchema.omit({ studentId: true, classId: true }), body);
    const overall = overallFromSkills(input);
    const shouldPublish = input.status === "PUBLISHED" && existing.status !== "PUBLISHED";
    const reportCard = await prisma.reportCard.update({
      where: { id: existing.id },
      data: {
        termLabelFa: input.termLabelFa, termLabelEn: input.termLabelEn, reading: input.reading, writing: input.writing, speaking: input.speaking, listening: input.listening,
        grammar: input.grammar ?? null, overall, weaknesses: input.weaknesses || null, teacherComment: input.teacherComment || null,
        ...(input.status === "PUBLISHED" ? { status: "PUBLISHED" as const, publishedAt: existing.publishedAt } : {}),
      },
    });
    if (shouldPublish) {
      await prisma.notification.create({ data: { userId: existing.studentId, type: "GRADE", titleFa: `کارنامهٔ «${input.termLabelFa}» منتشر شد`, titleEn: `Report card “${input.termLabelEn}” published`, bodyFa: `نمرهٔ کلی شما ${overall} از ۱۰۰ است.`, bodyEn: `Your overall score is ${overall}/100.`, link: "/student/reports" } });
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: "REPORT_CARD_UPDATED", entityType: "ReportCard", entityId: reportCard.id, ip });
    return json({ reportCard });
  },
});

route("GET", "teacher/reviews", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    return json({ reviews: await teacherReviewList(user!.id) });
  },
});

route("POST", "teacher/reviews/:id/respond", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ response: z.string().trim().min(3).max(2000) }), body);
    const review = await prisma.gradeReviewRequest.findUnique({ where: { id: params.id }, include: { reportCard: true } });
    if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND");
    let classId: string | null = review.reportCard?.classId ?? null;
    if (!classId && review.attemptId) {
      const attempt = await prisma.examAttempt.findUnique({ where: { id: review.attemptId }, include: { exam: { select: { classId: true } } } });
      classId = attempt?.exam.classId ?? null;
    }
    if (!classId) throw new ApiError(400, "REVIEW_NOT_LINKED");
    await ownClass(user!.id, classId);
    if (!["PENDING", "TEACHER_RESPONDED"].includes(review.status)) throw new ApiError(409, "REVIEW_ALREADY_RESOLVED");
    const updated = await prisma.gradeReviewRequest.update({ where: { id: review.id }, data: { teacherResponse: input.response, status: "TEACHER_RESPONDED" } });
    await prisma.notification.create({ data: { userId: review.studentId, type: "GRADE", titleFa: "پاسخ مدرس به درخواست بازبینی", titleEn: "Teacher replied to your review request", bodyFa: input.response.slice(0, 200), bodyEn: input.response.slice(0, 200), link: "/student/reports" } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GRADE_REVIEW_TEACHER_RESPONSE", entityType: "GradeReviewRequest", entityId: review.id, ip });
    return json({ review: updated });
  },
});

route("POST", "teacher/classes/:id/announcements", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ titleFa: z.string().trim().min(2).max(160), titleEn: z.string().trim().min(2).max(160), bodyFa: z.string().trim().min(2).max(3000), bodyEn: z.string().trim().min(2).max(3000) }), body);
    const cls = await ownClass(user!.id, params.id);
    const conversation = await ensureClassConversation(params.id).catch(() => null);
    const announcement = await prisma.announcement.create({
      data: { ...input, audience: `CLASS:${params.id}`, isPublished: true, publishedAt: new Date(), createdBy: user!.id },
    });
    if (conversation) {
      await prisma.message.create({ data: { conversationId: conversation.id, senderId: user!.id, body: `${input.titleFa}\n${input.bodyFa}\n\n${input.titleEn}\n${input.bodyEn}` } });
      await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: new Date() } });
    }
    await notifyClassStudents(params.id, { type: "CLASS", titleFa: input.titleFa, titleEn: input.titleEn, bodyFa: input.bodyFa, bodyEn: input.bodyEn, link: "/student/notifications" });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "CLASS_ANNOUNCEMENT_CREATED", entityType: "Announcement", entityId: announcement.id, metadata: { classId: cls.id }, ip });
    return json({ announcement }, 201);
  },
});

// ---------- Schedule & messaging & settings ----------

route("GET", "teacher/schedule", {
  auth: [...teacherOnly],
  handler: async ({ user, query }) => {
    const from = query.get("from") ? new Date(query.get("from")!) : new Date(Date.now() - 14 * 86400000);
    const to = query.get("to") ? new Date(query.get("to")!) : new Date(Date.now() + 60 * 86400000);
    if (!Number.isFinite(+from) || !Number.isFinite(+to) || to < from) throw new ApiError(400,"INVALID_DATE");
    const classIds = (await prisma.classGroup.findMany({ where: { teacherId: user!.id }, select: { id: true } })).map((c) => c.id);
    const sessions = await prisma.classSession.findMany({
      where: { classId: { in: classIds }, startsAt: { gte: from, lte: to } },
      orderBy: { startsAt: "asc" },
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } }, classroom: true, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } } },
    });
    return json({ sessions });
  },
});

route("GET", "teacher/conversations", {
  auth: [...teacherOnly],
  handler: async ({ user }) => {
    return json({ conversations: await listConversationsFor(user!.id) });
  },
});

route("GET", "teacher/conversations/:id/messages", {
  auth: [...teacherOnly],
  handler: async ({ user, params }) => json(await conversationMessages(params.id, user!.id)),
});

route("POST", "teacher/conversations/:id/messages", {
  auth: [...teacherOnly],
  handler: async ({ user, params, body, ip }) => {
    await rateLimit(`message:${user!.id}`, 90, 600);
    const input = parseWith(z.object({ body: z.string().trim().min(1).max(4000), fileId: z.string().min(1).max(60).optional().nullable() }), body);
    const message = await sendConversationMessage({ conversationId: params.id, senderId: user!.id, senderRole: "TEACHER", body: input.body, fileId: input.fileId, ip });
    return json({ message }, 201);
  },
});

route("GET", "teacher/settings", {
  auth: [...teacherOnly],
  handler: async ({user})=>json(await prisma.teacherProfile.findUnique({where:{userId:user!.id},select:{bioFa:true,bioEn:true}})??{}),
});
route("POST", "teacher/settings", {
  auth: [...teacherOnly],
  handler: async ({ user, body }) => {
    const input = parseWith(
      z.object({
        firstName: z.string().trim().min(1).max(60).optional(),
        lastName: z.string().trim().min(1).max(60).optional(),
        email: z.string().trim().email().max(120).optional().or(z.literal("")),
        locale: z.enum(["FA", "EN"]).optional(),
        theme: z.enum(["system", "light", "dark", "ivory", "bazaar-night", "turquoise"]).optional(),
        notifyInApp: z.boolean().optional(),
        notifyPush: z.boolean().optional(),
        bioFa: z.string().trim().max(2000).optional().or(z.literal("")),
        bioEn: z.string().trim().max(2000).optional().or(z.literal("")),
      }),
      body,
    );
    const { email, bioFa, bioEn, ...userData } = input;
    const updated = await prisma.user.update({
      where: { id: user!.id },
      data: { ...userData, ...(email !== undefined ? { email: email || null } : {}) },
      select: { id: true, firstName: true, lastName: true, email: true, locale: true, theme: true, notifyInApp: true, notifyPush: true },
    });
    if (bioFa !== undefined || bioEn !== undefined) {
      await prisma.teacherProfile.upsert({
        where: { userId: user!.id },
        create: { userId: user!.id, bioFa: bioFa || null, bioEn: bioEn || null },
        update: { ...(bioFa !== undefined ? { bioFa: bioFa || null } : {}), ...(bioEn !== undefined ? { bioEn: bioEn || null } : {}) },
      });
    }
    return json({ user: updated });
  },
});
