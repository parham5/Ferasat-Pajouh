import { announce, guardRequest } from "./registration";
import { conversationMessages, sendConversationMessage } from "@/lib/api/messaging";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError, audit, json, parseWith, rateLimit, route } from "@/lib/api/core";
import { computeInvoiceState } from "@/lib/services/finance";
import { getStudentRoadmap } from "@/lib/services/learning";
import { claimMission, equipItem, evaluateAchievements, getLeaderboard, levelProgress, openChest, purchaseItem, trackEvent } from "@/lib/services/gamification";
import { percentToGrade, pollResultsVisible } from "@/lib/services/results";
import { expireOverdueAttempts, finalizeAttempt, getAttemptView, recordIntegrityEvent, saveAnswer, startAttempt, submitAttempt } from "@/lib/services/exam-engine";
import { ensureClassConversation, ensureSupportConversation, ensureTeacherConversation } from "@/lib/services/communication";
import { studyStreak } from "@/lib/services/streak";
import { awardXp, periodKeyFor } from "@/lib/services/gamification";
import { DEFAULT_DASHBOARD_LAYOUT, ONBOARDING_STEPS, defaultOnboardingState, isOnboardingStep, missingProfileFields, normalizeOnboardingState, normalizeStoredLayout, parseDashboardLayout } from "@/lib/services/student-dashboard";

const studentOnly = ["STUDENT"] as const;

async function enrollmentFor(studentId: string, classId: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_classId: { studentId, classId } },
    include: { class: { include: { course: true } } },
  });
  if (!enrollment) throw new ApiError(403, "NOT_ENROLLED");
  return enrollment;
}

async function unreadByConversation(userId: string) {
  const parts = await prisma.conversationParticipant.findMany({ where: { userId } });
  const map: Record<string, number> = {};
  let total = 0;
  for (const part of parts) {
    const count = await prisma.message.count({
      where: { conversationId: part.conversationId, senderId: { not: userId }, ...(part.lastReadAt ? { createdAt: { gt: part.lastReadAt } } : {}) },
    });
    map[part.conversationId] = count;
    total += count;
  }
  return { map, total };
}

async function financeSummary(studentId: string) {
  const invoices = await prisma.invoice.findMany({
    where: { studentId },
    include: { payments: { orderBy: { paidAt: "desc" } }, adjustments: true, term: true },
    orderBy: { createdAt: "desc" },
  });
  let totalBilled = 0;
  let totalPaid = 0;
  let totalOutstanding = 0;
  const rows = invoices.map((invoice) => {
    const state = computeInvoiceState(invoice);
    if (invoice.status !== "CANCELLED") {
      totalBilled += state.net;
      totalPaid += state.paid;
      totalOutstanding += state.outstanding;
    }
    return { ...invoice, ...state };
  });
  return { invoices: rows, totals: { billed: totalBilled, paid: totalPaid, outstanding: totalOutstanding } };
}

route("GET", "student/summary", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const studentId = user!.id;
    await expireOverdueAttempts(10).catch(() => 0);
    const now = new Date();
    const [profile, account, enrollments, unread, finance, certCount, announcements] = await Promise.all([
      prisma.studentProfile.findUnique({ where: { userId: studentId } }),
      prisma.user.findUniqueOrThrow({ where: { id: studentId }, select: { firstName: true, lastName: true, mobile: true } }),
      prisma.enrollment.findMany({
        where: { studentId },
        include: { class: { include: { course: true, teacher: { select: { id: true, firstName: true, lastName: true } }, classroom: true, sessions: { where: { startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 1 } } } },
        orderBy: { enrolledAt: "desc" },
      }),
      unreadByConversation(studentId),
      financeSummary(studentId),
      prisma.certificate.count({ where: { studentId, status: "VALID" } }),
      prisma.announcement.findMany({ where: { isPublished: true, audience: { in: ["ALL", "STUDENT"] } }, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], take: 3 }),
    ]);
    const activeClassIds = enrollments.filter((e) => e.status === "ACTIVE").map((e) => e.classId);
    const weekEnd = new Date(now.getTime() + 7 * 86400000);
    const [upcomingSessions, weekSessions, pendingAssignments, pendingCount, recentGraded, reportCards, openExams, placements, notifications, roadmap, unlockedAchievements] = await Promise.all([
      activeClassIds.length
        ? prisma.classSession.findMany({ where: { classId: { in: activeClassIds }, startsAt: { gte: now }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 5, include: { class: { include: { course: true, teacher: { select: { firstName: true, lastName: true } } } } } })
        : Promise.resolve([]),
      activeClassIds.length
        ? prisma.classSession.findMany({ where: { classId: { in: activeClassIds }, startsAt: { gte: now, lte: weekEnd }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 20, include: { class: { include: { course: { select: { titleFa: true, titleEn: true } } } } } })
        : Promise.resolve([]),
      activeClassIds.length
        ? prisma.assignment.findMany({ where: { classId: { in: activeClassIds }, isPublished: true, dueAt: { gte: now }, submissions: { none: { studentId } } }, orderBy: { dueAt: "asc" }, take: 5, include: { class: { include: { course: true } } } })
        : Promise.resolve([]),
      activeClassIds.length ? prisma.assignment.count({ where: { classId: { in: activeClassIds }, isPublished: true, dueAt: { gte: now }, submissions: { none: { studentId } } } }) : Promise.resolve(0),
      prisma.assignmentSubmission.findMany({ where: { studentId, status: "GRADED" }, orderBy: { gradedAt: "desc" }, take: 4, include: { assignment: { select: { title: true, maxScore: true, classId: true } } } }),
      prisma.reportCard.findMany({ where: { studentId, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: 2, include: { class: { include: { course: true } } } }),
      prisma.exam.findMany({
        where: { isPublished: true, AND: [{ OR: [{ classId: { in: activeClassIds } }, { kind: "PLACEMENT", classId: null }] }, { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] }] },
        orderBy: { availableUntil: "asc" },
        take: 10,
      }),
      prisma.placementResult.findMany({ where: { userId: studentId }, orderBy: { createdAt: "desc" }, take: 3 }),
      prisma.notification.findMany({ where: { userId: studentId }, orderBy: { createdAt: "desc" }, take: 5 }),
      getStudentRoadmap(studentId).catch(() => null),
      prisma.studentAchievement.findMany({ where: { userId: studentId }, orderBy: { unlockedAt: "desc" }, take: 4, include: { achievement: { select: { titleFa: true, titleEn: true, icon: true } } } }),
    ]);
    const achievementTotal = await prisma.studentAchievement.count({ where: { userId: studentId } });
    const attempts = await prisma.examAttempt.findMany({ where: { studentId, examId: { in: openExams.map((e) => e.id) } } });
    const exams = openExams
      .map((exam) => {
        const mine = attempts.filter((a) => a.examId === exam.id);
        const inProgress = mine.find((a) => a.status === "IN_PROGRESS" && a.expiresAt > now);
        const used = mine.filter((a) => a.status !== "IN_PROGRESS").length + (mine.some((a) => a.status === "IN_PROGRESS" && a.expiresAt <= now) ? 1 : 0);
        let state: "UPCOMING" | "OPEN" | "CLOSED" = "OPEN";
        if (exam.availableFrom && exam.availableFrom > now) state = "UPCOMING";
        else if (exam.availableUntil && exam.availableUntil < now) state = "CLOSED";
        return {
          id: exam.id,
          title: exam.title,
          kind: exam.kind,
          mode: exam.mode,
          levelCode: exam.levelCode,
          durationMinutes: exam.durationMinutes,
          availableFrom: exam.availableFrom,
          availableUntil: exam.availableUntil,
          maxAttempts: exam.maxAttempts,
          state,
          attemptsUsed: used,
          inProgressAttemptId: inProgress?.id ?? null,
          canStart: state === "OPEN" && used < exam.maxAttempts,
        };
      })
      .filter((e) => e.state === "OPEN")
      .slice(0, 4);
    return json({
      profile: profile
        ? {
            xp: profile.xp,
            coins: profile.coins,
            level: profile.level,
            equipped: profile.equipped,
            onboardingDone: profile.onboardingDone,
            ageGroup: profile.ageGroup,
            onboarding: normalizeOnboardingState(profile.onboardingState),
            dashboard: normalizeStoredLayout(profile.dashboardLayout),
            missingProfileFields: missingProfileFields({ ...account, ageGroup: profile.ageGroup, guardianName: profile.guardianName, guardianMobile: profile.guardianMobile }),
          }
        : null,
      progress: profile ? levelProgress(profile.xp) : null,
      enrollments,
      upcomingSessions,
      weekSessions,
      pendingAssignments,
      pendingCount,
      recentGraded,
      reportCards,
      exams,
      placements,
      notifications,
      unreadMessages: unread.total,
      announcements,
      finance: finance.totals,
      certificates: certCount,
      recommendations: roadmap?.recommendations.slice(0, 3) ?? [],
      skillTree: roadmap?.skillTree ?? [],
      skills: roadmap?.input.skills ?? null,
      cefr: roadmap?.progress ?? null,
      latestReport: roadmap?.latestReport ?? null,
      achievements: { total: achievementTotal, recent: unlockedAchievements },
    });
  },
});

route("GET", "student/classes", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: user!.id },
      include: {
        class: {
          include: {
            course: { include: { language: true, level: true } },
            teacher: { select: { id: true, firstName: true, lastName: true } },
            term: true,
            classroom: true,
            _count: { select: { enrollments: { where: { status: "ACTIVE" } }, sessions: true } },
            sessions: { where: { startsAt: { gte: new Date() }, status: "SCHEDULED" }, orderBy: { startsAt: "asc" }, take: 2 },
          },
        },
      },
      orderBy: { enrolledAt: "desc" },
    });
    return json({ enrollments });
  },
});

route("GET", "student/classes/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const classId = params.id;
    await enrollmentFor(user!.id, classId);
    await ensureClassConversation(classId).catch(() => null);
    const cls = await prisma.classGroup.findUniqueOrThrow({
      where: { id: classId },
      include: {
        course: { include: { language: true, level: true } },
        teacher: { select: { id: true, firstName: true, lastName: true, teacher: { select: { bioFa: true, bioEn: true } } } },
        term: true,
        classroom: true,
        sessions: { orderBy: { startsAt: "asc" } },
        enrollments: { where: { status: { in: ["ACTIVE", "COMPLETED"] } }, include: { student: { select: { id: true, firstName: true, lastName: true } } } },
        resources: { where: { isApproved: true }, include: { file: { select: { id: true, originalName: true, mime: true, size: true } } }, orderBy: { createdAt: "desc" } },
        conversation: { select: { id: true } },
      },
    });
    const assignments = await prisma.assignment.findMany({
      where: { classId, isPublished: true },
      orderBy: { dueAt: "desc" },
      include: { submissions: { where: { studentId: user!.id }, select: { id: true, status: true, grade: true, submittedAt: true } } },
    });
    const exams = await prisma.exam.findMany({
      where: { classId, isPublished: true },
      select: { id: true, title: true, kind: true, mode: true, durationMinutes: true, availableFrom: true, availableUntil: true, maxAttempts: true, passScore: true },
      orderBy: { createdAt: "desc" },
    });
    return json({ class: cls, assignments, exams });
  },
});

route("GET", "student/schedule", {
  auth: [...studentOnly],
  handler: async ({ user, query }) => {
    const from = query.get("from") ? new Date(query.get("from")!) : new Date(Date.now() - 14 * 86400000);
    const to = query.get("to") ? new Date(query.get("to")!) : new Date(Date.now() + 60 * 86400000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to.getTime() - from.getTime() > 200 * 86400000) throw new ApiError(400, "INVALID_RANGE");
    const enrollments = await prisma.enrollment.findMany({ where: { studentId: user!.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { classId: true } });
    const sessions = await prisma.classSession.findMany({
      where: { classId: { in: enrollments.map((e) => e.classId) }, startsAt: { gte: from, lte: to } },
      orderBy: { startsAt: "asc" },
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } }, teacher: { select: { firstName: true, lastName: true } } } } },
    });
    return json({ sessions, from, to });
  },
});

route("GET", "student/notes", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const notes = await prisma.notebookNote.findMany({ where: { userId: user!.id }, orderBy: { updatedAt: "desc" } });
    return json({ notes });
  },
});

route("POST", "student/notes", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(5000), color: z.enum(["gold", "turquoise", "brick", "ivory"]).default("gold") }), body);
    const note = await prisma.notebookNote.create({ data: { userId: user!.id, ...input } });
    await trackEvent(user!.id, "NOTE_CREATED", 1);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "STUDENT_NOTE_CREATED", entityType: "NotebookNote", entityId: note.id, ip });
    return json({ note }, 201);
  },
});

route("PATCH", "student/notes/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params, body }) => {
    const input = parseWith(z.object({ title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(5000), color: z.enum(["gold", "turquoise", "brick", "ivory"]).default("gold") }), body);
    const existing = await prisma.notebookNote.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "NOTE_NOT_FOUND");
    if (existing.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    const note = await prisma.notebookNote.update({ where: { id: params.id }, data: input });
    return json({ note });
  },
});

route("DELETE", "student/notes/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const existing = await prisma.notebookNote.findUnique({ where: { id: params.id } });
    if (!existing) throw new ApiError(404, "NOTE_NOT_FOUND");
    if (existing.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    await prisma.notebookNote.delete({ where: { id: params.id } });
    return json({ ok: true });
  },
});

route("GET", "student/requests", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const [registrations, service] = await Promise.all([
      prisma.registrationRequest.findMany({ where: { studentId: user!.id }, omit:{exceptionNote:true, installmentReason:true}, include: { invoice:{select:{number:true,status:true}}, course: { select: { titleFa: true, titleEn: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.serviceRequest.findMany({ where: { studentId: user!.id }, orderBy: { createdAt: "desc" } }),
    ]);
    const courses = await prisma.course.findMany({ where: { isPublished: true }, select: { id: true, titleFa: true, titleEn: true, languageCode: true, levelCode: true, ageGroup: true, format: true }, orderBy: [{ languageCode: "asc" }, { levelCode: "asc" }] });
    const classes = await prisma.classGroup.findMany({ where: { status: { in: ["PLANNED", "ACTIVE"] } }, select: { id: true, code: true, courseId: true, course: { select: { titleFa: true, titleEn: true } } } });
    const exams = await prisma.exam.findMany({ where: { isPublished: true, kind: "PLACEMENT", classId: null }, select: { id: true, title: true, mode: true, durationMinutes: true, description: true, languageCode: true }, orderBy: { createdAt: "desc" } });
    return json({ registrations, service, courses, classes, placementExams: exams });
  },
});

route("POST", "student/requests/registration", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    await rateLimit(`reg-request:${user!.id}`, 10, 3600);
    const input = parseWith(
      z.object({
        courseId: z.string().min(1).max(60),
        classId: z.string().min(1).max(60).optional().or(z.literal("")),
        preferredDay: z.string().trim().max(80).optional().or(z.literal("")),
        note: z.string().trim().max(800).optional().or(z.literal("")),
      }),
      body,
    );
    const course = await prisma.course.findFirst({ where: { id: input.courseId, isPublished: true } });
    if (!course) throw new ApiError(404, "COURSE_NOT_FOUND");
    if (input.classId && !(await prisma.classGroup.findFirst({ where: { id: input.classId, courseId: course.id, status: { in: ["PLANNED", "ACTIVE"] } }, select: { id: true } }))) throw new ApiError(400, "CLASS_LEVEL_MISMATCH");
    const row = await prisma.$transaction(async tx=>{
      await guardRequest(tx,user!.id,course.id);
      const created=await tx.registrationRequest.create({data:{
        studentId:user!.id, courseId:course.id, classId:input.classId||null,
        languageCode:course.languageCode, levelCode:course.levelCode, ageGroup:course.ageGroup,
        format:course.format, preferredDay:input.preferredDay||null, note:input.note||null,
      }});
      await announce(tx,created,user!.id,ip,false);
      return created;
    },{timeout:30000});
    return json({ request: row }, 201);
  },
});

route("DELETE", "student/requests/registration/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const row = await prisma.registrationRequest.findUnique({ where: { id: params.id } });
    if (!row) throw new ApiError(404, "REQUEST_NOT_FOUND");
    if (row.studentId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    await prisma.$transaction(async tx=>{
      const cancelled=await tx.registrationRequest.updateMany({
        where:{id:row.id,studentId:user!.id,status:{in:["PENDING","COORDINATION"]},invoiceId:null},
        data:{status:"CANCELLED",handledAt:new Date(),handledBy:user!.id}
      });
      if(!cancelled.count)throw new ApiError(409,"REQUEST_ALREADY_HANDLED");
      await announce(tx,{...row,status:"CANCELLED"},user!.id,undefined,false);
    },{timeout:30000});
    return json({ ok: true });
  },
});

route("POST", "student/requests/service", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    await rateLimit(`service-request:${user!.id}`, 12, 3600);
    const input = parseWith(
      z.object({
        kind: z.enum(["PRIVATE_CLASS", "MAKEUP_CLASS", "CONSULTATION", "OTHER"]),
        classId: z.string().min(1).max(60).optional().or(z.literal("")),
        details: z.string().trim().min(5).max(1500),
        preferredAt: z.string().optional().or(z.literal("")),
      }),
      body,
    );
    if (input.kind === "MAKEUP_CLASS") {
      if (!input.classId) throw new ApiError(400, "CLASS_REQUIRED");
      await enrollmentFor(user!.id, input.classId);
    }
    const preferred = input.preferredAt ? new Date(input.preferredAt) : null;
    const row = await prisma.serviceRequest.create({
      data: { studentId: user!.id, kind: input.kind, classId: input.classId || null, details: input.details, preferredAt: preferred && !Number.isNaN(preferred.getTime()) ? preferred : null },
    });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SERVICE_REQUEST_CREATED", entityType: "ServiceRequest", entityId: row.id, metadata: { kind: input.kind }, ip });
    return json({ request: row }, 201);
  },
});

route("DELETE", "student/requests/service/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const row = await prisma.serviceRequest.findUnique({ where: { id: params.id } });
    if (!row) throw new ApiError(404, "REQUEST_NOT_FOUND");
    if (row.studentId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    if (row.status !== "PENDING") throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
    await prisma.serviceRequest.delete({ where: { id: params.id } });
    return json({ ok: true });
  },
});

route("GET", "student/resources", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const enrollments = await prisma.enrollment.findMany({ where: { studentId: user!.id, status: { in: ["ACTIVE", "COMPLETED"] } }, include: { class: { select: { id: true, courseId: true, course: { select: { levelCode: true, languageCode: true } } } } } });
    const classIds = enrollments.map((e) => e.classId);
    const courseIds = Array.from(new Set(enrollments.map((e) => e.class.courseId)));
    const [resources, books] = await Promise.all([
      prisma.resource.findMany({
        where: { isApproved: true, OR: [{ classId: { in: classIds } }, { classId:null, courseId: { in: courseIds } }] },
        include: { file: { select: { id: true, originalName: true, mime: true, size: true } }, class: { select: { id: true, code: true, status: true, course: { select: { titleFa: true, titleEn: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      enrollments.length
        ? prisma.book.findMany({ where: { isActive: true, OR: enrollments.map((e) => ({ languageCode: e.class.course.languageCode, levelCode: e.class.course.levelCode })) }, orderBy: [{ languageCode: "asc" }, { levelCode: "asc" }] })
        : Promise.resolve([]),
    ]);
    return json({ resources, books, enrollmentCount: enrollments.length });
  },
});

route("POST", "student/events/track", {
  auth: [...studentOnly],
  handler: async ({ user, body }) => {
    const {resourceId} = parseWith(z.object({resourceId:z.string().min(1).max(100)}).strict(),body);
    await rateLimit(`study:${user!.id}`,60,600);
    const membership = {some:{studentId:user!.id,status:{in:["ACTIVE","COMPLETED"] as ("ACTIVE"|"COMPLETED")[]}}};
    const resource=await prisma.resource.findFirst({
      where:{id:resourceId,isApproved:true,OR:[
        {class:{enrollments:membership}},
        {classId:null,course:{classes:{some:{enrollments:membership}}}},
      ]},select:{id:true,kind:true},
    });
    if(!resource)throw new ApiError(404,"NOT_FOUND");
    await prisma.$transaction(async tx=>{
      await trackEvent(user!.id,"RESOURCE_VIEWED",1,tx,resource.id);
      if(resource.kind==="AUDIO")await trackEvent(user!.id,"LISTENING_PRACTICE",1,tx,resource.id);
    });
    return json({ ok: true });
  },
});

route("GET", "student/assignments", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const enrollments = await prisma.enrollment.findMany({ where: { studentId: user!.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { classId: true } });
    const classIds = enrollments.map((e) => e.classId);
    const assignments = await prisma.assignment.findMany({
      where: { classId: { in: classIds }, isPublished: true },
      orderBy: { dueAt: "desc" },
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true } } } }, submissions: { where: { studentId: user!.id }, include: { attachments: { include: { file: { select: { id: true, originalName: true, mime: true, size: true } } } } } } },
    });
    return json({ assignments });
  },
});

route("GET", "student/assignments/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const assignment = await prisma.assignment.findUnique({
      where: { id: params.id },
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true } } } }, teacher: { select: { firstName: true, lastName: true } }, submissions: { where: { studentId: user!.id }, include: { attachments: { include: { file: {select: {id:true,originalName:true,mime:true,size:true}} } } } } },
    });
    if (!assignment?.isPublished) throw new ApiError(404, "ASSIGNMENT_NOT_FOUND");
    await enrollmentFor(user!.id, assignment.classId);
    return json({ assignment });
  },
});

route("POST", "student/assignments/:id/submit", {
  auth: [...studentOnly],
  handler: async ({ user, params, body, ip }) => {
    await rateLimit(`submit-assignment:${user!.id}`, 30, 3600);
    const input = parseWith(
      z.object({
        text: z.string().trim().max(10000).optional().or(z.literal("")),
        fileIds: z.array(z.string().min(1).max(60)).max(5).optional().default([]),
      }),
      body,
    );
    const assignment = await prisma.assignment.findUnique({ where: { id: params.id } });
    if (!assignment?.isPublished) throw new ApiError(404, "ASSIGNMENT_NOT_FOUND");
    await enrollmentFor(user!.id, assignment.classId);
    if (input.fileIds.length > 0 && !assignment.allowFile) throw new ApiError(400, "ATTACHMENTS_NOT_ALLOWED");
    if (!input.text && input.fileIds.length === 0) throw new ApiError(400, "SUBMISSION_EMPTY");
    if (input.fileIds.length) {
      const files = await prisma.fileAsset.findMany({ where: { id: { in: input.fileIds }, ownerId: user!.id } });
      if (files.length !== new Set(input.fileIds).size) throw new ApiError(403, "ATTACHMENT_NOT_OWNED");
    }
    const {submission,created} = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "userId" FROM "StudentProfile" WHERE "userId"=${user!.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "AssignmentSubmission" WHERE "studentId"=${user!.id} AND "assignmentId"=${assignment.id} FOR UPDATE`;
      const existing = await tx.assignmentSubmission.findUnique({ where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: user!.id } } });
      if (existing?.status === "GRADED" || existing?.status === "RETURNED") throw new ApiError(409, "ALREADY_GRADED");
      const now = new Date();
      const status = now > assignment.dueAt ? "LATE" : "SUBMITTED";
      const row = existing
        ? await tx.assignmentSubmission.update({
            where: { id: existing.id },
            data: { text: input.text || null, status, submittedAt: now, attemptNo: existing.attemptNo + 1, grade: null, feedback: null, gradedAt: null, gradedBy: null },
          })
        : await tx.assignmentSubmission.create({ data: { assignmentId: assignment.id, studentId: user!.id, text: input.text || null, status, submittedAt: now } });
      await tx.submissionAttachment.deleteMany({ where: { submissionId: row.id } });
      if (input.fileIds.length) {
        await tx.submissionAttachment.createMany({ data: input.fileIds.map((fileId) => ({ submissionId: row.id, fileId })) });
        await tx.fileAsset.updateMany({ where: { id: { in: input.fileIds }, ownerId: user!.id }, data: { visibility: "PRIVATE" } });
      }
      await tx.auditLog.create({ data: { actorId: user!.id, actorRole: "STUDENT", action: "ASSIGNMENT_SUBMITTED", entityType: "AssignmentSubmission", entityId: row.id, metadata: { assignmentId: assignment.id, late: status === "LATE", attemptNo: row.attemptNo }, ip } });
      if (!existing) {
        await awardXp(user!.id,40,`Assignment submitted: ${assignment.title}`,`assignment-submit:${row.id}`,tx);
        await trackEvent(user!.id,"ASSIGNMENT_SUBMIT",1,tx,row.id);
        await trackEvent(user!.id,"ASSIGNMENT_SUBMITTED",1,tx,row.id);
      }
      return {submission:row,created:!existing};
    });
    if(created) await evaluateAchievements(user!.id).catch(()=>console.error("Achievement evaluation failed"));
    const fresh = await prisma.assignmentSubmission.findUniqueOrThrow({ where: { id: submission.id }, include: { attachments: { include: { file: {select: {id:true,originalName:true,mime:true,size:true}} } } } });
    return json({ submission: fresh }, created ? 201 : 200);
  },
});

route("GET", "student/exams", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    await expireOverdueAttempts(20).catch(() => 0);
    const now = new Date();
    const enrollments = await prisma.enrollment.findMany({ where: { studentId: user!.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { classId: true } });
    const classIds = enrollments.map((e) => e.classId);
    const exams = await prisma.exam.findMany({
      where: { isPublished: true, OR: [{ classId: { in: classIds } }, { kind: "PLACEMENT", classId: null }] },
      include: { class: { select: { id: true, code: true, course: { select: { titleFa: true, titleEn: true } } } }, _count: { select: { questions: true } } },
      orderBy: [{ availableUntil: "desc" }, { createdAt: "desc" }],
    });
    const attempts = await prisma.examAttempt.findMany({ where: { studentId: user!.id, examId: { in: exams.map((e) => e.id) } }, orderBy: { startedAt: "desc" } });
    const rows = exams.map((exam) => {
      const mine = attempts.filter((a) => a.examId === exam.id);
      const inProgress = mine.find((a) => a.status === "IN_PROGRESS");
      const finished = mine.filter((a) => a.status !== "IN_PROGRESS");
      let state: "UPCOMING" | "OPEN" | "CLOSED" = "OPEN";
      if (exam.availableFrom && exam.availableFrom > now) state = "UPCOMING";
      else if (exam.availableUntil && exam.availableUntil < now) state = "CLOSED";
      const visible = pollResultsVisible(exam, now);
      return {
        id: exam.id,
        title: exam.title,
        description: exam.description,
        kind: exam.kind,
        mode: exam.mode,
        languageCode: exam.languageCode,
        levelCode: exam.levelCode,
        durationMinutes: exam.durationMinutes,
        passScore: exam.passScore,
        availableFrom: exam.availableFrom,
        availableUntil: exam.availableUntil,
        maxAttempts: exam.maxAttempts,
        showResults: exam.showResults,
        questionCount: exam.questionCount ?? exam._count.questions,
        class: exam.class,
        state,
        attemptsUsed: finished.length + (inProgress && inProgress.expiresAt <= now ? 1 : 0),
        inProgressAttemptId: inProgress && inProgress.expiresAt > now ? inProgress.id : null,
        canStart: state === "OPEN" && !inProgress && finished.length < exam.maxAttempts && exam._count.questions > 0,
        bestPercent: percentToGrade(finished.filter(a=>a.status==="GRADED" && !a.manualPending && (a.resultsPublished||visible))),
        resultsVisible: visible,
        attempts: mine.map((a) => ({
          id: a.id,
          attemptNumber: a.attemptNumber,
          status: a.status,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt,
          score: a.status === "GRADED" && !a.manualPending && (a.resultsPublished || visible) ? a.score : null,
          maxScore: a.status === "GRADED" && !a.manualPending && (a.resultsPublished || visible) ? a.maxScore : null,
          manualPending: a.manualPending,
        })),
      };
    });
    return json({ exams: rows, now });
  },
});

route("POST", "student/exams/:id/start", {
  auth: [...studentOnly],
  handler: async ({ user, params, ip }) => {
    await rateLimit(`exam-start:${user!.id}`, 30, 3600);
    const result = await startAttempt(params.id, user!.id);
    const view = await getAttemptView(result.attempt.id, user!.id);
    if (!result.resumed) await audit({ actorId: user!.id, actorRole: user!.role, action: "EXAM_ATTEMPT_STARTED", entityType: "ExamAttempt", entityId: result.attempt.id, metadata: { examId: params.id }, ip });
    return json({ ...view, resumed: result.resumed }, result.resumed ? 200 : 201);
  },
});

route("GET", "student/attempts/:id", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const view = await getAttemptView(params.id, user!.id);
    return json(view);
  },
});

route("PUT", "student/attempts/:id/answer", {
  auth: [...studentOnly],
  handler: async ({ user, params, body }) => {
    const input = parseWith(z.object({ questionId: z.string().min(1).max(60), answer: z.unknown(), flagged: z.boolean().optional() }), body);
    const result = await saveAnswer({ attemptId: params.id, studentId: user!.id, questionId: input.questionId, answer: input.answer, flagged: input.flagged });
    return json(result);
  },
});

route("POST", "student/attempts/:id/submit", {
  auth: [...studentOnly],
  handler: async ({ user, params, ip }) => {
    const result = await submitAttempt(params.id, user!.id);
    if (result.transitioned) await audit({ actorId: user!.id, actorRole: user!.role, action: "EXAM_ATTEMPT_SUBMITTED", entityType: "ExamAttempt", entityId: params.id, metadata: { status: result.status }, ip });
    const view = await getAttemptView(params.id, user!.id);
    return json({ ...result, score: view.attempt.score, maxScore: view.attempt.maxScore, view });
  },
});

route("POST", "student/attempts/:id/integrity", {
  auth: [...studentOnly],
  handler: async ({ user, params, body }) => {
    const input = parseWith(z.object({ type: z.string().min(1).max(40) }), body);
    const result = await recordIntegrityEvent(params.id, user!.id, input.type);
    return json(result);
  },
});

route("POST", "student/attempts/:id/grade-review", {
  auth: [...studentOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ reason: z.string().trim().min(10).max(1500) }), body);
    const attempt = await prisma.examAttempt.findUnique({ where: { id: params.id }, include: { exam: true } });
    if (!attempt) throw new ApiError(404, "ATTEMPT_NOT_FOUND");
    if (attempt.studentId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    if (attempt.status === "IN_PROGRESS") throw new ApiError(409, "ATTEMPT_IN_PROGRESS");
    const duplicate = await prisma.gradeReviewRequest.findFirst({ where: { studentId: user!.id, attemptId: attempt.id, status: { in: ["PENDING", "TEACHER_RESPONDED"] } } });
    if (duplicate) throw new ApiError(409, "REVIEW_ALREADY_OPEN");
    const row = await prisma.gradeReviewRequest.create({ data: { studentId: user!.id, attemptId: attempt.id, reason: input.reason } });
    if (attempt.exam.classId) {
      const cls = await prisma.classGroup.findUnique({ where: { id: attempt.exam.classId }, select: { teacherId: true } });
      if (cls) {
        await prisma.notification.create({ data: { userId: cls.teacherId, type: "GRADE", titleFa: "درخواست بازبینی نمرهٔ آزمون", titleEn: "Exam grade review request", bodyFa: `دانش‌آموز برای آزمون «${attempt.exam.title}» درخواست بازبینی ثبت کرده است.`, bodyEn: `A student requested a review for “${attempt.exam.title}”.`, link: "/teacher/reviews" } });
      }
    }
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GRADE_REVIEW_REQUESTED", entityType: "GradeReviewRequest", entityId: row.id, ip });
    return json({ review: row }, 201);
  },
});

route("GET", "student/report-cards", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const reportCards = await prisma.reportCard.findMany({
      where: { studentId: user!.id, status: "PUBLISHED" },
      include: { class: { include: { course: { select: { titleFa: true, titleEn: true, levelCode: true, languageCode: true } } } }, reviews: { orderBy: { createdAt: "desc" } } },
      orderBy: { publishedAt: "desc" },
    });
    return json({ reportCards });
  },
});

route("POST", "student/report-cards/:id/review", {
  auth: [...studentOnly],
  handler: async ({ user, params, body, ip }) => {
    const input = parseWith(z.object({ reason: z.string().trim().min(10).max(1500) }), body);
    const report = await prisma.reportCard.findUnique({ where: { id: params.id }, include: { class: { select: { teacherId: true, course: { select: { titleEn: true, titleFa: true } } } } } });
    if (report?.status !== "PUBLISHED") throw new ApiError(404, "REPORT_CARD_NOT_FOUND");
    if (report.studentId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    const duplicate = await prisma.gradeReviewRequest.findFirst({ where: { studentId: user!.id, reportCardId: report.id, status: { in: ["PENDING", "TEACHER_RESPONDED"] } } });
    if (duplicate) throw new ApiError(409, "REVIEW_ALREADY_OPEN");
    const row = await prisma.gradeReviewRequest.create({ data: { studentId: user!.id, reportCardId: report.id, reason: input.reason } });
    await prisma.notification.create({ data: { userId: report.class.teacherId, type: "GRADE", titleFa: "درخواست بازبینی کارنامه", titleEn: "Report card review request", bodyFa: "دانش‌آموز درخواست بازبینی کارنامهٔ منتشرشده را ثبت کرد.", bodyEn: "A student requested a review of a published report card.", link: "/teacher/reviews" } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "REPORT_CARD_REVIEW_REQUESTED", entityType: "GradeReviewRequest", entityId: row.id, ip });
    return json({ review: row }, 201);
  },
});

route("GET", "student/roadmap", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const roadmap = await getStudentRoadmap(user!.id);
    const placementResults = await prisma.placementResult.findMany({ where: { userId: user!.id }, orderBy: { createdAt: "desc" }, take: 5 });
    return json({ ...roadmap, placementResults });
  },
});

route("GET", "student/finance", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const summary = await financeSummary(user!.id);
    const discounts = await prisma.discountCode.findMany({ where: { isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, orderBy: { createdAt: "desc" }, select: { id: true, code: true, description: true, type: true, value: true, expiresAt: true, maxUses: true, usedCount: true } });
    return json({ ...summary, discounts });
  },
});

route("GET", "student/certificates", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const certificates = await prisma.certificate.findMany({ where: { studentId: user!.id }, orderBy: { issueDate: "desc" } });
    return json({ certificates });
  },
});

// ---------- Gamification ----------

route("GET", "student/gamification", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const now = new Date();
    const [profile, missions, achievements, owned, items, events, xpLedger, coinLedger, leaderboard, studyDays, classEnrollments] = await Promise.all([
      prisma.studentProfile.findUniqueOrThrow({ where: { userId: user!.id } }),
      prisma.mission.findMany({ where: { isActive: true }, orderBy: [{ period: "asc" }, { createdAt: "asc" }] }),
      prisma.achievement.findMany({ where: { isActive: true }, orderBy: { threshold: "asc" } }),
      prisma.studentInventory.findMany({ where: { userId: user!.id }, include: { item: true }, orderBy: { acquiredAt: "desc" } }),
      prisma.gameItem.findMany({ where: { isActive: true }, orderBy: [{ kind: "asc" }, { priceCoins: "asc" }] }),
      prisma.seasonalEvent.findMany({ where: { isActive: true }, orderBy: { startsAt: "desc" } }),
      prisma.xpTransaction.findMany({ where: { userId: user!.id }, orderBy: { createdAt: "desc" }, take: 15 }),
      prisma.coinTransaction.findMany({ where: { userId: user!.id }, orderBy: { createdAt: "desc" }, take: 15 }),
      getLeaderboard(user!.id),
      prisma.$queryRaw<{day:string}[]>`
        SELECT day FROM "StudyActivity" WHERE "userId"=${user!.id} AND kind <> 'DAILY_LOGIN'
        UNION SELECT to_char("submittedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tehran','YYYY-MM-DD') FROM "ExamAttempt" WHERE "studentId"=${user!.id} AND status IN ('SUBMITTED','GRADED') AND "submittedAt" IS NOT NULL
        UNION SELECT to_char("submittedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tehran','YYYY-MM-DD') FROM "AssignmentSubmission" WHERE "studentId"=${user!.id}
        UNION SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tehran','YYYY-MM-DD') FROM "NotebookNote" WHERE "userId"=${user!.id}`,
      prisma.enrollment.findMany({ where: { studentId: user!.id, status: "ACTIVE" }, include: { class: { include: { course: { select: { titleFa: true, titleEn: true } } } } } }),
    ]);
    const activeSeason = events.find((e) => e.startsAt <= now && e.endsAt >= now) ?? null;
    const progressRows = await prisma.missionProgress.findMany({ where: { userId: user!.id, missionId: { in: missions.map((m) => m.id) } } });
    const unlocked = await prisma.studentAchievement.findMany({ where: { userId: user!.id } });
    const unlockedMap = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt]));
    const missionRows = missions
      .filter((m) => !m.startsAt || m.startsAt <= now)
      .filter((m) => !m.endsAt || m.endsAt >= now)
      .map((m) => {
        const periodKey = periodKeyFor(m.period, now, activeSeason?.slug ?? "season");
        const progress = progressRows.find((p) => p.missionId === m.id && p.periodKey === periodKey) ?? null;
        return { ...m, periodKey, progress };
      });
    const ownedIds = new Set(owned.map((o) => o.itemId));
    const shop = items.filter((i) => i.priceCoins !== null);
    const achievementRows = achievements.map((a) => {
      const unlockedAt = unlockedMap.get(a.id) ?? null;
      const hidden = a.isHidden && !unlockedAt;
      return {
        id: a.id,
        code: hidden ? null : a.code,
        titleFa: hidden ? "دستاورد پنهان" : a.titleFa,
        titleEn: hidden ? "Hidden achievement" : a.titleEn,
        descriptionFa: hidden ? "با ادامهٔ مسیر یادگیری باز می‌شود." : a.descriptionFa,
        descriptionEn: hidden ? "Unlocks as you keep learning." : a.descriptionEn,
        icon: a.icon,
        xpReward: hidden ? 0 : a.xpReward,
        coinReward: hidden ? 0 : a.coinReward,
        isHidden: a.isHidden,
        unlockedAt,
        hidden,
      };
    });
    // Class-scoped leaderboard for the first active class the student belongs to.
    let classLeaderboard: Awaited<ReturnType<typeof getLeaderboard>> | null = null;
    if (classEnrollments[0]) classLeaderboard = await getLeaderboard(user!.id, { scope: "CLASS", classId: classEnrollments[0].classId, limit: 10 });
    return json({
      profile: { xp: profile.xp, coins: profile.coins, level: profile.level, equipped: profile.equipped, progress: levelProgress(profile.xp), onboardingDone: profile.onboardingDone },
      streak: studyStreak(studyDays.map(r=>r.day),periodKeyFor("DAILY")),
      missions: missionRows,
      achievements: achievementRows,
      inventory: owned.map((o) => ({ itemId: o.itemId, equipped: o.equipped || (profile.equipped as Record<string, string> | null)?.[o.item.slot] === o.item.slug, openedAt: o.openedAt, acquiredAt: o.acquiredAt, item: o.item })),
      shop: shop.map((i) => ({ ...i, owned: ownedIds.has(i.id) })),
      chests: items.filter((i) => i.kind === "CHEST").map((i) => ({ ...i, owned: ownedIds.has(i.id), openedAt: owned.find((o) => o.itemId === i.id)?.openedAt ?? null })),
      events,
      activeSeason,
      xpLedger,
      coinLedger,
      leaderboard,
      classLeaderboard,
      classes: classEnrollments.map((e) => ({ classId: e.classId, titleFa: e.class.course.titleFa, titleEn: e.class.course.titleEn })),
    });
  },
});

route("POST", "student/gamification/purchase", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const { itemId } = parseWith(z.object({ itemId: z.string().min(1).max(60) }), body);
    const result = await purchaseItem(user!.id, itemId);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_ITEM_PURCHASED", entityType: "GameItem", entityId: itemId, metadata: { priceCoins: result.item.priceCoins }, ip });
    return json({ ok: true, coins: result.coins });
  },
});

route("POST", "student/gamification/equip", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(z.object({ itemId: z.string().min(1).max(60).nullable(), slot: z.enum(["HAIR", "OUTFIT", "ACCESSORY", "HAT", "BACKGROUND", "FRAME", "THEME", "TITLE"]).optional() }), body);
    const equipped = await equipItem(user!.id, input.itemId, input.slot);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_ITEM_EQUIPPED", entityType: "StudentProfile", entityId: user!.id, metadata: { itemId: input.itemId, slot: input.slot }, ip });
    return json({ equipped });
  },
});

route("POST", "student/gamification/open-chest", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const { itemId } = parseWith(z.object({ itemId: z.string().min(1).max(60) }), body);
    const result = await openChest(user!.id, itemId);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_CHEST_OPENED", entityType: "GameItem", entityId: itemId, metadata: { coins: result.coins, item: result.item?.slug ?? null }, ip });
    return json(result);
  },
});

route("POST", "student/gamification/claim-mission", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const { progressId } = parseWith(z.object({ progressId: z.string().min(1).max(60) }), body);
    const result = await claimMission(user!.id, progressId);
    await evaluateAchievements(user!.id).catch(() => []);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "GAME_MISSION_CLAIMED", entityType: "MissionProgress", entityId: progressId, metadata: result, ip });
    return json({ ok: true, ...result });
  },
});

// ---------- Communication ----------

route("GET", "student/conversations", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const enrollments = await prisma.enrollment.findMany({ where: { studentId: user!.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { classId: true } });
    for (const e of enrollments) await ensureClassConversation(e.classId).catch(() => null);
    const parts = await prisma.conversationParticipant.findMany({ where: { userId: user!.id } });
    const unread = await unreadByConversation(user!.id);
    const conversations = await prisma.conversation.findMany({
      where: { id: { in: parts.map((p) => p.conversationId) } },
      orderBy: { lastMessageAt: "desc" },
      include: {
        class: { select: { id: true, code: true } },
        participants: { include: { user: { select: { id: true, role: true, firstName: true, lastName: true } } } },
        messages: { orderBy: { createdAt: "desc" }, take: 1, include: { sender: { select: { firstName: true, lastName: true } } } },
      },
    });
    return json({
      conversations: conversations.map((c) => ({ ...c, unread: unread.map[c.id] ?? 0 })),
      teachers: await teacherContacts(user!.id),
      hasSupport: Boolean(await prisma.conversationParticipant.findFirst({ where: { userId: user!.id, conversation: { type: "DIRECT", participants: { some: { user: { role: "ADMIN" } } } } } })),
    });
  },
});

async function teacherContacts(studentId: string) {
  const classes = await prisma.classGroup.findMany({
    where: { enrollments: { some: { studentId, status: { in: ["ACTIVE", "COMPLETED"] } } } },
    select: { teacher: { select: { id: true, firstName: true, lastName: true } } },
  });
  const map = new Map<string, { id: string; firstName: string; lastName: string }>();
  for (const c of classes) map.set(c.teacher.id, c.teacher);
  return Array.from(map.values());
}

route("POST", "student/conversations/support", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const conv = await ensureSupportConversation(user!.id);
    if (!conv) throw new ApiError(503, "NO_ADMIN_AVAILABLE");
    return json({ conversationId: conv.id });
  },
});

route("POST", "student/conversations/teacher", {
  auth: [...studentOnly],
  handler: async ({ user, body }) => {
    const { teacherId } = parseWith(z.object({ teacherId: z.string().min(1).max(60) }), body);
    const conv = await ensureTeacherConversation(user!.id, teacherId);
    if (!conv) throw new ApiError(403, "TEACHER_NOT_AUTHORIZED");
    return json({ conversationId: conv.id });
  },
});

route("GET", "student/conversations/:id/messages", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    return json(await conversationMessages(params.id, user!.id));
  },
});

route("POST", "student/conversations/:id/messages", {
  auth: [...studentOnly],
  handler: async ({ user, params, body, ip }) => {
    await rateLimit(`message:${user!.id}`, 60, 600);
    const input = parseWith(z.object({ body: z.string().trim().min(1).max(4000), fileId: z.string().min(1).max(60).optional().nullable() }), body);
    const message = await sendConversationMessage({conversationId:params.id,senderId:user!.id,senderRole:"STUDENT",...input,ip});
    return json({ message }, 201);
  },
});

route("GET", "student/tickets", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const tickets = await prisma.supportTicket.findMany({ where: { userId: user!.id }, orderBy: { updatedAt: "desc" }, include: { replies: { orderBy: { createdAt: "asc" }, include: { author: { select: { firstName: true, lastName: true, role: true } } } } } });
    return json({ tickets });
  },
});

route("POST", "student/tickets", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    await rateLimit(`ticket:${user!.id}`, 10, 3600);
    const input = parseWith(z.object({ subject: z.string().trim().min(3).max(150), category: z.enum(["GENERAL", "CLASSES", "FINANCE", "EXAMS", "TECHNICAL"]).default("GENERAL"), body: z.string().trim().min(5).max(3000) }), body);
    const ticket = await prisma.supportTicket.create({ data: { userId: user!.id, subject: input.subject, category: input.category, body: input.body } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "SUPPORT_TICKET_CREATED", entityType: "SupportTicket", entityId: ticket.id, ip });
    return json({ ticket }, 201);
  },
});

route("POST", "student/tickets/:id/replies", {
  auth: [...studentOnly],
  handler: async ({ user, params, body }) => {
    const input = parseWith(z.object({ body: z.string().trim().min(1).max(3000) }), body);
    const ticket = await prisma.supportTicket.findUnique({ where: { id: params.id } });
    if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND");
    if (ticket.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    if (ticket.status === "CLOSED") throw new ApiError(409, "TICKET_CLOSED");
    const [reply] = await prisma.$transaction([
      prisma.ticketReply.create({ data: { ticketId: ticket.id, authorId: user!.id, body: input.body } }),
      prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "OPEN" } }),
    ]);
    return json({ reply }, 201);
  },
});

route("POST", "student/tickets/:id/close", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: params.id } });
    if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND");
    if (ticket.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    const updated = await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "CLOSED" } });
    return json({ ticket: updated });
  },
});

// ---------- Notifications, announcements, surveys, settings ----------

route("GET", "student/notifications", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const [notifications, unread, announcements] = await Promise.all([
      prisma.notification.findMany({ where: { userId: user!.id }, orderBy: { createdAt: "desc" }, take: 60 }),
      prisma.notification.count({ where: { userId: user!.id, readAt: null } }),
      prisma.announcement.findMany({ where: { isPublished: true, audience: { in: ["ALL", "STUDENT"] } }, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], take: 30 }),
    ]);
    return json({ notifications, unread, announcements });
  },
});

route("POST", "student/notifications/:id/read", {
  auth: [...studentOnly],
  handler: async ({ user, params }) => {
    const row = await prisma.notification.findUnique({ where: { id: params.id } });
    if (!row) throw new ApiError(404, "NOTIFICATION_NOT_FOUND");
    if (row.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    await prisma.notification.update({ where: { id: row.id }, data: { readAt: row.readAt ?? new Date() } });
    return json({ ok: true });
  },
});

route("POST", "student/notifications/read-all", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    await prisma.notification.updateMany({ where: { userId: user!.id, readAt: null }, data: { readAt: new Date() } });
    return json({ ok: true });
  },
});

route("POST", "student/settings", {
  auth: [...studentOnly],
  handler: async ({ user, body }) => {
    const input = parseWith(
      z.object({
        locale: z.enum(["FA", "EN"]).optional(),
        theme: z.enum(["system", "light", "dark", "ivory", "bazaar-night", "turquoise"]).optional(),
        notifyInApp: z.boolean().optional(),
        notifyPush: z.boolean().optional(),
        firstName: z.string().trim().min(1).max(60).optional(),
        lastName: z.string().trim().min(1).max(60).optional(),
        email: z.string().trim().email().max(120).optional().or(z.literal("")),
        ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional(),
        guardianName: z.string().trim().max(100).optional().or(z.literal("")),
        guardianMobile: z.string().trim().max(20).optional().or(z.literal("")),
      }),
      body,
    );
    const { email, ageGroup, guardianName, guardianMobile, ...userData } = input;
    if(input.notifyPush===false) await prisma.pushDevice.deleteMany({where:{session:{userId:user!.id}}});
    const updated = await prisma.user.update({
      where: { id: user!.id },
      data: {
        ...userData,
        ...(email !== undefined ? { email: email || null } : {}),
        ...(userData.theme ? { theme: userData.theme } : {}),
      },
      select: { id: true, firstName: true, lastName: true, email: true, locale: true, theme: true, notifyInApp: true, notifyPush: true },
    });
    if (ageGroup !== undefined || guardianName !== undefined || guardianMobile !== undefined) {
      await prisma.studentProfile.update({ where: { userId: user!.id }, data: { ...(ageGroup ? { ageGroup } : {}), ...(guardianName !== undefined ? { guardianName: guardianName || null } : {}), ...(guardianMobile !== undefined ? { guardianMobile: guardianMobile || null } : {}) } });
    }
    return json({ user: updated });
  },
});

// ---------- Dashboard personalization ----------

route("PUT", "student/dashboard", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const layout = parseDashboardLayout(body);
    if (!layout) {
      throw new ApiError(400, "INVALID_LAYOUT", {
        order: "LAYOUT_INVALID",
        allowed: DEFAULT_DASHBOARD_LAYOUT.order.join(","),
      });
    }
    await prisma.studentProfile.update({ where: { userId: user!.id }, data: { dashboardLayout: layout } });
    await audit({ actorId: user!.id, actorRole: user!.role, action: "STUDENT_DASHBOARD_UPDATED", entityType: "StudentProfile", entityId: user!.id, metadata: { hidden: layout.hidden }, ip });
    return json({ layout });
  },
});

route("DELETE", "student/dashboard", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    await prisma.studentProfile.update({ where: { userId: user!.id }, data: { dashboardLayout: Prisma.DbNull } });
    return json({ layout: DEFAULT_DASHBOARD_LAYOUT });
  },
});

route("POST", "student/onboarding", {
  auth: [...studentOnly],
  handler: async ({ user, body, ip }) => {
    const input = parseWith(
      z.object({
        action: z.enum(["complete", "skip", "step", "reset"]).default("complete"),
        step: z.string().max(40).optional(),
        skipped: z.boolean().optional(),
      }),
      body ?? {},
    );
    const profile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: user!.id } });
    const current = normalizeOnboardingState(profile.onboardingState);
    if (input.action === "step") {
      if (!isOnboardingStep(input.step)) throw new ApiError(400, "INVALID_ONBOARDING_STEP", { step: "INVALID_STEP", allowed: ONBOARDING_STEPS.join(",") });
      const completedSteps = current.completedSteps.includes(input.step) ? current.completedSteps : [...current.completedSteps, input.step];
      const skippedSteps = input.skipped
        ? current.skippedSteps.includes(input.step)
          ? current.skippedSteps
          : [...current.skippedSteps, input.step]
        : current.skippedSteps.filter((s) => s !== input.step);
      const state = { ...current, completedSteps, skippedSteps };
      await prisma.studentProfile.update({ where: { userId: user!.id }, data: { onboardingState: state } });
      return json({ ok: true, onboarding: state });
    }
    if (input.action === "reset") {
      const fresh = defaultOnboardingState();
      await prisma.studentProfile.update({ where: { userId: user!.id }, data: { onboardingDone: false, onboardingState: fresh } });
      return json({ ok: true, onboarding: fresh });
    }
    const now = new Date().toISOString();
    const state = { ...current, skipped: input.action === "skip", completedAt: now };
    await prisma.studentProfile.update({ where: { userId: user!.id }, data: { onboardingDone: true, onboardingState: state } });
    if (input.action === "complete" && !profile.onboardingDone) {
      await trackEvent(user!.id, "ONBOARDING_DONE", 1);
      await evaluateAchievements(user!.id).catch(() => []);
      await audit({ actorId: user!.id, actorRole: user!.role, action: "STUDENT_ONBOARDING_COMPLETED", entityType: "StudentProfile", entityId: user!.id, ip });
    }
    return json({ ok: true, onboarding: state });
  },
});

route("GET", "student/surveys", {
  auth: [...studentOnly],
  handler: async ({ user }) => {
    const [surveys, responses] = await Promise.all([
      prisma.survey.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" } }),
      prisma.surveyResponse.findMany({ where: { userId: user!.id } }),
    ]);
    return json({ surveys, responses });
  },
});

route("POST", "student/surveys/:id/respond", {
  auth: [...studentOnly],
  handler: async ({ user, params, body }) => {
    const survey = await prisma.survey.findUnique({ where: { id: params.id } });
    if (!survey?.isActive) throw new ApiError(404, "SURVEY_NOT_FOUND");
    const input = parseWith(z.object({ answers: z.record(z.string().max(60), z.union([z.string().max(2000), z.number(), z.array(z.string().max(200))])) }), body);
    const questions = (Array.isArray(survey.questions) ? survey.questions : []) as { id: string; type: string; min?: number; max?: number; options?: string[] }[];
    const answers: Record<string, string | number | string[]> = {};
    for (const q of questions) {
      const value = input.answers[q.id];
      if (q.type === "RATING") {
        const num = typeof value === "number" ? value : Number(value);
        if (!Number.isInteger(num) || num < (q.min ?? 1) || num > (q.max ?? 5)) throw new ApiError(400, "VALIDATION_ERROR", { [q.id]: "INVALID_RATING" });
        answers[q.id] = num;
      } else if (q.type === "CHOICE") {
        if (typeof value !== "string" || (q.options && !q.options.includes(value))) throw new ApiError(400, "VALIDATION_ERROR", { [q.id]: "INVALID_CHOICE" });
        answers[q.id] = value;
      } else {
        if (typeof value !== "string") throw new ApiError(400, "VALIDATION_ERROR", { [q.id]: "INVALID_TEXT" });
        answers[q.id] = value.slice(0, 2000);
      }
    }
    const existing = await prisma.surveyResponse.findUnique({ where: { surveyId_userId: { surveyId: survey.id, userId: user!.id } } });
    if (existing) throw new ApiError(409, "SURVEY_ALREADY_SUBMITTED");
    const response = await prisma.surveyResponse.create({ data: { surveyId: survey.id, userId: user!.id, answers } });
    return json({ response }, 201);
  },
});

// Re-export for reuse in other route modules.
export const studentHelpers = { enrollmentFor, unreadByConversation, financeSummary, teacherContacts };
export { finalizeAttempt };
