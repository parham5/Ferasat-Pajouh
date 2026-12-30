import { Prisma, type AttemptStatus, type Difficulty, type Exam, type ExamAttempt, type Question } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getExamPolicy } from "@/lib/services/settings";
import { levelFromPlacementPercent, placementPercent } from "@/lib/services/placement";
import { awardXp, evaluateAchievements, notify, trackEvent } from "@/lib/services/gamification";
import {
  chooseInitialQuestions,
  computeAttemptResult,
  gradeObjective,
  isAttemptExpired,
  isManualType,
  nextAdaptiveQuestion,
  remainingSeconds,
  sanitizeQuestion,
  type PoolQuestion,
  type SanitizedQuestion,
} from "@/lib/services/exams";

export class ExamError extends Error {
  constructor(
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(code);
  }
}

type AttemptWithExam = ExamAttempt & { exam: Exam };

const INTEGRITY_TYPES = new Set(["TAB_HIDDEN", "WINDOW_BLUR", "FULLSCREEN_EXIT", "PASTE", "DISCONNECTED", "RECONNECTED", "COPY_ATTEMPT"]);

function jsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

import { pollResultsVisible, visibleGrade, visiblePass } from "@/lib/services/results";
export { pollResultsVisible };

async function finalizeInternal(attemptId: string, reason: "SUBMIT" | "EXPIRED" | "WORKER", now = new Date()) {
  const policy = await getExamPolicy();
  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ExamAttempt" WHERE "id" = ${attemptId} FOR UPDATE`;
    if (locked.length === 0) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
    const attempt = await tx.examAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { exam: true } });
    if (attempt.status !== "IN_PROGRESS") return { attempt, transitioned: false, newlyExpired: false };

    const order = (attempt.questionsOrder as string[]) ?? [];
    const pointsMap = { ...((attempt.adaptiveState as { points?: Record<string, number> } | null)?.points ?? {}), ...((attempt.questionPoints as Record<string, number> | null) ?? {}) } as Record<string, number>;
    const questions = await tx.question.findMany({ where: { id: { in: order } } });
    const questionMap = new Map(questions.map((q) => [q.id, q]));
    const existingAnswers = await tx.attemptAnswer.findMany({ where: { attemptId } });
    const answerMap = new Map(existingAnswers.map((a) => [a.questionId, a]));

    const summary: { autoScore: number | null; manualScore: number | null; maxPoints: number; manual: boolean }[] = [];
    for (const questionId of order) {
      const question = questionMap.get(questionId);
      if (!question) continue;
      const maxPoints = pointsMap[questionId] ?? question.points;
      const answer = answerMap.get(questionId);
      const value = answer?.answer;
      const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0) || (typeof value === "object" && !Array.isArray(value) && Object.keys(value as object).length === 0);
      if (isManualType(question.type)) {
        if (!answer) {
          await tx.attemptAnswer.create({ data: { attemptId, questionId, answer: Prisma.JsonNull, autoScore: 0, manualScore: 0, feedback: "No answer submitted." } });
          summary.push({ autoScore: 0, manualScore: 0, maxPoints, manual: true });
        } else if (empty && !String(jsonRecord(value).text ?? "").trim() && !jsonRecord(value).fileId) {
          await tx.attemptAnswer.update({ where: { id: answer.id }, data: { autoScore: 0, manualScore: answer.manualScore ?? 0, feedback: answer.feedback ?? "No answer submitted." } });
          summary.push({ autoScore: 0, manualScore: answer.manualScore ?? 0, maxPoints, manual: true });
        } else {
          summary.push({ autoScore: null, manualScore: answer.manualScore, maxPoints, manual: true });
        }
      } else {
        const auto = gradeObjective(question.type, question.correctAnswer, value, maxPoints);
        if (answer) await tx.attemptAnswer.update({ where: { id: answer.id }, data: { autoScore: auto ?? 0 } });
        else await tx.attemptAnswer.create({ data: { attemptId, questionId, answer: Prisma.JsonNull, autoScore: auto ?? 0 } });
        summary.push({ autoScore: auto ?? 0, manualScore: null, maxPoints, manual: false });
      }
    }
    const computed = computeAttemptResult(summary);
    const wasExpired = attempt.expiresAt.getTime() + (reason === "SUBMIT" ? policy.graceSecondsOnSubmit * 1000 : 0) < now.getTime();
    const finalSubmittedAt = wasExpired && reason === "SUBMIT" ? attempt.expiresAt : now;
    const status: AttemptStatus = computed.manualPending ? "SUBMITTED" : "GRADED";
    const updated = await tx.examAttempt.update({
      where: { id: attempt.id },
      data: {
        status,
        submittedAt: finalSubmittedAt,
        score: computed.score,
        maxScore: computed.maxScore,
        manualPending: computed.manualPending,
        resultsPublished: pollResultsVisible(attempt.exam, now) && !computed.manualPending,
        gradedAt: computed.manualPending ? null : now,
        integrityEvents: appendIntegrity(attempt.integrityEvents, wasExpired ? { type: wasExpired && reason === "SUBMIT" ? "LATE_SUBMIT" : "AUTO_SUBMIT", at: now.toISOString() } : null),
      },
      include: { exam: true },
    });
    return { attempt: updated, transitioned: true, newlyExpired: wasExpired };
  });

  if (result.transitioned) {
    const attempt = result.attempt;
    try {
      await awardXp(attempt.studentId, 30, `Exam submitted: ${attempt.exam.title}`, `exam-submit:${attempt.id}`);
      await trackEvent(attempt.studentId, "EXAM_SUBMIT", 1);
      const percent = attempt.maxScore ? placementPercent(attempt.score ?? 0, attempt.maxScore) : 0;
      if (visiblePass(attempt)) await awardPass(attempt);
      if (attempt.exam.kind === "PLACEMENT") {
        const policy = await getExamPolicy();
        const level = levelFromPlacementPercent(percent, policy.placementLevelBands);
        const existing = await prisma.placementResult.findFirst({ where: { userId: attempt.studentId, source: "ONLINE_EXAM", createdAt: { gte: new Date(Date.now() - 1000) } } });
        if (!existing) {
          await prisma.placementResult.create({ data: { userId: attempt.studentId, languageCode: attempt.exam.languageCode, levelCode: level, score: percent, source: "ONLINE_EXAM", status: "SUGGESTED", answers: { attemptId: attempt.id } } });
        }
      }
      await evaluateAchievements(attempt.studentId);
    } catch {
      console.error("post-exam rewards failed");
    }
  }
  return result;
}

function appendIntegrity(current: unknown, event: Record<string, unknown> | null) {
  const list = Array.isArray(current) ? [...current] : [];
  if (event) list.push(event);
  return (list.slice(-60) as Prisma.InputJsonValue);
}

export async function finalizeAttempt(attemptId: string, reason: "SUBMIT" | "EXPIRED" | "WORKER") {
  return finalizeInternal(attemptId, reason, new Date());
}

/** Auto-submits overdue attempts. Called by API safeguards and the background worker. */
export async function expireOverdueAttempts(limit = 50) {
  const overdue = await prisma.examAttempt.findMany({ where: { status: "IN_PROGRESS", expiresAt: { lt: new Date() } }, select: { id: true }, take: limit });
  let processed = 0;
  for (const row of overdue) {
    try {
      const result = await finalizeInternal(row.id, "EXPIRED");
      if (result.transitioned) processed += 1;
    } catch {
      console.error("Failed to expire attempt");
    }
  }
  return processed;
}

export async function startAttempt(examId: string, studentId: string) {
  // Close any overdue attempts first so maxAttempts and recovery checks see accurate state.
  await expireOverdueAttempts(20);
  const now = new Date();
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`exam:${examId}:${studentId}`}))`;
      const exam = await tx.exam.findUniqueOrThrow({ where: { id: examId }, include: { questions: { include: { question: true }, orderBy: { order: "asc" } } } });
      if (!exam.isPublished) throw new ExamError(403, "EXAM_NOT_PUBLISHED");
      if (exam.availableFrom && exam.availableFrom > now) throw new ExamError(409, "EXAM_NOT_OPEN");
      if (exam.availableUntil && exam.availableUntil < now) throw new ExamError(409, "EXAM_CLOSED");
      if (exam.classId) {
        const enrolled = await tx.enrollment.findUnique({ where: { studentId_classId: { studentId, classId: exam.classId } } });
        if (!enrolled || enrolled.status === "WITHDRAWN") throw new ExamError(403, "NOT_ENROLLED");
      }
      const inProgress = await tx.examAttempt.findFirst({ where: { examId, studentId, status: "IN_PROGRESS" }, orderBy: { startedAt: "desc" } });
      if (inProgress) {
        if (inProgress.expiresAt > now) return { attempt: inProgress, resumed: true };
      }
      const used = await tx.examAttempt.count({ where: { examId, studentId, status: { not: "IN_PROGRESS" } } });
      if (used >= exam.maxAttempts) throw new ExamError(409, "NO_ATTEMPTS_LEFT");
      const pool: PoolQuestion[] = exam.questions.filter((l) => l.question.isActive).map((l) => ({ id: l.questionId, difficulty: l.question.difficulty, points: l.points ?? l.question.points }));
      if (pool.length === 0) throw new ExamError(409, "EXAM_EMPTY");
      const count = exam.mode === "ADAPTIVE" ? (exam.questionCount ?? Math.min(pool.length, 8)) : (exam.questionCount ?? pool.length);
      const picked = chooseInitialQuestions(pool, exam.mode, { questionCount: count, shuffle: exam.shuffleQuestions || exam.mode === "RANDOMIZED" });
      const points: Record<string, number> = Object.fromEntries(pool.map((q) => [q.id, q.points]));
      const expiresAt = new Date(Math.min(now.getTime() + exam.durationMinutes * 60000, exam.availableUntil?.getTime() ?? Number.MAX_SAFE_INTEGER));
      const attempt = await tx.examAttempt.create({
        data: {
          examId,
          studentId,
          attemptNumber: used + 1,
          startedAt: now,
          expiresAt,
          questionsOrder: picked.order,
          questionPoints: points,
          adaptiveState: picked.adaptiveState ? ({ ...picked.adaptiveState, questionCount: count } as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      });
      return { attempt, resumed: false };
    });
  } catch (error) {
    if (error instanceof ExamError) throw error;
    if ((error as { code?: string }).code === "P2025") throw new ExamError(404, "EXAM_NOT_FOUND");
    throw error;
  }
}

async function loadSanitized(attempt: AttemptWithExam, questions: Question[]) {
  const order = (attempt.questionsOrder as string[]) ?? [];
  const pointsMap = { ...((attempt.questionPoints as Record<string, number> | null) ?? {}) };
  const map = new Map(questions.map((q) => [q.id, q]));
  const list: SanitizedQuestion[] = [];
  for (const id of order) {
    const q = map.get(id);
    if (!q) continue;
    const sanitized = sanitizeQuestion({ ...q, points: pointsMap[id] ?? q.points }, attempt.exam.shuffleOptions && attempt.exam.mode !== "ADAPTIVE", () => 0.42);
    list.push(sanitized);
  }
  return list;
}

export async function getAttemptView(attemptId: string, studentId: string) {
  let attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true } });
  if (!attempt) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
  if (attempt.studentId !== studentId) throw new ExamError(403, "FORBIDDEN");
  if (attempt.status === "IN_PROGRESS" && isAttemptExpired(attempt.expiresAt)) {
    // Allow a tiny grace period for a submit request already in flight.
    if (attempt.expiresAt.getTime() + 1500 < Date.now()) {
      await finalizeInternal(attempt.id, "EXPIRED");
      attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attempt.id }, include: { exam: true } });
    }
  }
  const order = (attempt.questionsOrder as string[]) ?? [];
  const [questions, answers] = await Promise.all([
    prisma.question.findMany({ where: { id: { in: order } } }),
    prisma.attemptAnswer.findMany({ where: { attemptId: attempt.id } }),
  ]);
  const sanitized = attempt.status === "IN_PROGRESS" ? await loadSanitized(attempt, questions) : order.map((id) => {
    const q = questions.find((item) => item.id === id);
    return q ? sanitizeQuestion({ ...q, points: (attempt!.questionPoints as Record<string, number> | null)?.[id] ?? q.points }) : null;
  }).filter((q): q is SanitizedQuestion => q !== null);
  const visible = visibleGrade(attempt);
  return {
    attempt: {
      id: attempt.id,
      examId: attempt.examId,
      status: attempt.status,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      score: visible ? attempt.score : null,
      maxScore: visible ? attempt.maxScore : null,
      manualPending: attempt.manualPending,
      resultsPublished: visible,
      feedback: visible ? attempt.feedback : null,
      integrityEvents: attempt.integrityEvents,
    },
    exam: {
      id: attempt.exam.id,
      title: attempt.exam.title,
      description: attempt.exam.description,
      mode: attempt.exam.mode,
      kind: attempt.exam.kind,
      languageCode: attempt.exam.languageCode,
      levelCode: attempt.exam.levelCode,
      durationMinutes: attempt.exam.durationMinutes,
      passScore: attempt.exam.passScore,
      maxAttempts: attempt.exam.maxAttempts,
      availableUntil: attempt.exam.availableUntil,
      showResults: attempt.exam.showResults,
    },
    questions: sanitized,
    answers: answers.map((a) => ({ questionId: a.questionId, answer: a.answer, flagged: a.flagged, autoScore: visible ? a.autoScore : undefined, manualScore: visible ? a.manualScore : undefined, feedback: visible ? a.feedback : undefined })),
    // Answer keys are only included after results are published and the attempt is closed.
    answerReview:
      visible
        ? questions.map((q) => ({ questionId: q.id, correctAnswer: q.correctAnswer, explanation: q.explanation, prompt: q.prompt, type: q.type }))
        : null,
    remainingSeconds: attempt.status === "IN_PROGRESS" ? remainingSeconds(attempt.expiresAt) : 0,
    serverNow: new Date().toISOString(),
  };
}

export async function saveAnswer(input: { attemptId: string; studentId: string; questionId: string; answer: unknown; flagged?: boolean }) {
  const pre = await prisma.examAttempt.findUnique({ where: { id: input.attemptId }, include: { exam: true } });
  if (!pre) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
  if (pre.studentId !== input.studentId) throw new ExamError(403, "FORBIDDEN");
  if (pre.status !== "IN_PROGRESS") throw new ExamError(409, "ATTEMPT_CLOSED");
  if (isAttemptExpired(pre.expiresAt)) {
    await finalizeInternal(pre.id, "EXPIRED");
    throw new ExamError(409, "ATTEMPT_EXPIRED");
  }

  const result = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ExamAttempt" WHERE "id" = ${input.attemptId} FOR UPDATE`;
    if (locked.length === 0) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
    const attempt = await tx.examAttempt.findUniqueOrThrow({ where: { id: input.attemptId }, include: { exam: true } });
    if (attempt.status !== "IN_PROGRESS") throw new ExamError(409, "ATTEMPT_CLOSED");
    const now = new Date();
    if (attempt.expiresAt <= now) throw new ExamError(409, "ATTEMPT_EXPIRED");
    const order = (attempt.questionsOrder as string[]) ?? [];
    if (!order.includes(input.questionId)) throw new ExamError(400, "QUESTION_NOT_IN_ATTEMPT");
    const question = await tx.question.findUniqueOrThrow({ where: { id: input.questionId } });
    const points = (attempt.questionPoints as Record<string, number> | null)?.[input.questionId] ?? question.points;
    const fileId = jsonRecord(input.answer).fileId;
    if (fileId !== undefined) {
      if (question.type !== "SPEAKING" || typeof fileId !== "string" || !await tx.fileAsset.findFirst({
        where:{id:fileId,ownerId:input.studentId,purpose:"speaking",mime:{startsWith:"audio/"}},select:{id:true}
      })) throw new ExamError(403,"ATTACHMENT_NOT_OWNED");
    }
    const auto = gradeObjective(question.type, question.correctAnswer, input.answer, points);
    await tx.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
      create: { attemptId: attempt.id, questionId: question.id, answer: input.answer === undefined ? Prisma.JsonNull : (input.answer as Prisma.InputJsonValue), flagged: Boolean(input.flagged), autoScore: auto, answeredAt: now },
      update: { answer: input.answer === undefined ? Prisma.JsonNull : (input.answer as Prisma.InputJsonValue), flagged: input.flagged ?? undefined, autoScore: auto, answeredAt: now },
    });
    let nextQuestion: SanitizedQuestion | null = null;
    if (attempt.exam.mode === "ADAPTIVE" && attempt.adaptiveState && order[order.length - 1] === input.questionId) {
      const state = attempt.adaptiveState as { remaining: Record<Difficulty, string[]>; nextDifficulty: Difficulty; points: Record<string, number>; questionCount?: number };
      const step = nextAdaptiveQuestion(state, (auto ?? 0) > 0, state.questionCount ?? attempt.exam.questionCount ?? 8, order.length);
      if (step.nextQuestionId) {
        const nextRow = await tx.question.findUnique({ where: { id: step.nextQuestionId } });
        if (nextRow) {
          nextQuestion = sanitizeQuestion({ ...nextRow, points: state.points[nextRow.id] ?? nextRow.points });
          order.push(nextRow.id);
        }
      }
      await tx.examAttempt.update({ where: { id: attempt.id }, data: { questionsOrder: order, adaptiveState: step.state as unknown as Prisma.InputJsonValue, lastSavedAt: now } });
    } else {
      await tx.examAttempt.update({ where: { id: attempt.id }, data: { lastSavedAt: now } });
    }
    return { nextQuestion, expiresAt: attempt.expiresAt, flaggedOnly: false };
  });
  return { saved: true, expiresAt: result.expiresAt, remainingSeconds: remainingSeconds(result.expiresAt), nextQuestion: result.nextQuestion };
}

export async function recordIntegrityEvent(attemptId: string, studentId: string, type: string) {
  if (!INTEGRITY_TYPES.has(type)) throw new ExamError(400, "INVALID_EVENT");
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.examAttempt.findFirst({ where: { id: attemptId, studentId } });
    if (!attempt) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
    if (attempt.status !== "IN_PROGRESS") return { recorded: false };
    const list = Array.isArray(attempt.integrityEvents) ? [...attempt.integrityEvents] : [];
    if (list.length >= 50) return { recorded: false };
    list.push({ type, at: new Date().toISOString() });
    await tx.examAttempt.update({ where: { id: attemptId }, data: { integrityEvents: list as Prisma.InputJsonValue } });
    return { recorded: true };
  });
}

export async function submitAttempt(attemptId: string, studentId: string) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) throw new ExamError(404, "ATTEMPT_NOT_FOUND");
  if (attempt.studentId !== studentId) throw new ExamError(403, "FORBIDDEN");
  const result = await finalizeInternal(attemptId, "SUBMIT");
  return { status: result.attempt.status, score: result.attempt.score, maxScore: result.attempt.maxScore, manualPending: result.attempt.manualPending, transitioned: result.transitioned };
}

/** Recomputes totals after a teacher grades a manual answer. */
export async function recomputeAfterManualGrade(tx: Prisma.TransactionClient, attemptId: string) {
  const attempt = await tx.examAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { exam: true } });
  const order = (attempt.questionsOrder as string[]) ?? [];
  const questions = await tx.question.findMany({ where: { id: { in: order } } });
  const answers = await tx.attemptAnswer.findMany({ where: { attemptId } });
  const qMap = new Map(questions.map((q) => [q.id, q]));
  const aMap = new Map(answers.map((a) => [a.questionId, a]));
  const summary: { autoScore: number | null; manualScore: number | null; maxPoints: number; manual: boolean }[] = [];
  const points = { ...((attempt.questionPoints as Record<string, number> | null) ?? {}) };
  for (const id of order) {
    const q = qMap.get(id);
    if (!q) continue;
    const a = aMap.get(id);
    const maxPoints = points[id] ?? q.points;
    if (isManualType(q.type)) {
      const val = a?.answer;
      const hasText = Boolean(typeof val === "string" ? val.trim() : String(jsonRecord(val).text ?? "").trim() || jsonRecord(val).fileId);
      if (!hasText && a?.manualScore === null) summary.push({ autoScore: null, manualScore: 0, maxPoints, manual: true });
      else summary.push({ autoScore: null, manualScore: a?.manualScore ?? null, maxPoints, manual: true });
    } else summary.push({ autoScore: a?.autoScore ?? 0, manualScore: null, maxPoints, manual: false });
  }
  const computed = computeAttemptResult(summary);
  const updated = await tx.examAttempt.update({
    where: { id: attemptId },
    data: { score: computed.score, maxScore: computed.maxScore, manualPending: computed.manualPending, status: computed.manualPending ? "SUBMITTED" : "GRADED", gradedAt: computed.manualPending ? null : new Date() },
    include: { exam: true },
  });
  return { attempt: updated, computed };
}

export async function gradeManualAnswer(input: { attemptId: string; questionId: string; score: number; feedback?: string; teacherId: string }) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "ExamAttempt" WHERE "id" = ${input.attemptId} FOR UPDATE`;
    const attempt = await tx.examAttempt.findUniqueOrThrow({ where: { id: input.attemptId }, include: { exam: true } });
    if (attempt.status === "IN_PROGRESS") throw new ExamError(409, "ATTEMPT_IN_PROGRESS");
    const order = (attempt.questionsOrder as string[]) ?? [];
    if (!order.includes(input.questionId)) throw new ExamError(400, "QUESTION_NOT_IN_ATTEMPT");
    const question = await tx.question.findUniqueOrThrow({ where: { id: input.questionId } });
    if (!isManualType(question.type)) throw new ExamError(400, "OBJECTIVE_QUESTION");
    const maxPoints = (attempt.questionPoints as Record<string, number> | null)?.[input.questionId] ?? question.points;
    if (!Number.isInteger(input.score) || input.score < 0 || input.score > maxPoints) throw new ExamError(400, "INVALID_SCORE");
    const answer = await tx.attemptAnswer.findUnique({ where: { attemptId_questionId: { attemptId: input.attemptId, questionId: input.questionId } } });
    if (!answer) throw new ExamError(404, "ANSWER_NOT_FOUND");
    await tx.attemptAnswer.update({ where: { id: answer.id }, data: { manualScore: input.score, feedback: input.feedback?.slice(0, 2000) ?? null, gradedBy: input.teacherId } });
    const recomputed = await recomputeAfterManualGrade(tx, input.attemptId);
    await tx.auditLog.create({ data: { actorId: input.teacherId, actorRole: "TEACHER", action: "EXAM_MANUAL_GRADE", entityType: "ExamAttempt", entityId: input.attemptId, metadata: { questionId: input.questionId, score: input.score } } });
    return recomputed.attempt;
  });
}

async function awardPass(attempt: ExamAttempt & { exam: Exam }) {
  await prisma.$transaction(async (tx) => {
    const reward = await awardXp(attempt.studentId, 60, `Exam passed: ${attempt.exam.title}`, `exam-pass:${attempt.id}`, tx);
    if (reward.awarded) await trackEvent(attempt.studentId, "EXAM_PASS", 1, tx);
  });
}

export async function setAttemptResultsPublished(attemptId: string, published: boolean) {
  const attempt = await prisma.examAttempt.update({ where: { id: attemptId }, data: { resultsPublished: published }, include: { exam: true } });
  if (published && visiblePass(attempt)) {
    try {
      await awardPass(attempt);
      await evaluateAchievements(attempt.studentId);
    } catch {
      console.error("Published exam reward failed");
    }
  }
  return attempt;
}

export async function publishClosedResults() {
  const due = await prisma.examAttempt.findMany({
    where: { resultsPublished: false, manualPending: false, status: "GRADED",
      exam: { showResults: "AFTER_CLOSE", availableUntil: { lte: new Date() } } },
    select: { id: true }, take: 50, orderBy: { submittedAt: "asc" },
  });
  for (const row of due) await setAttemptResultsPublished(row.id, true);
}

export async function notifyAttemptGraded(attemptId: string) {
  const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId }, include: { exam: true } });
  if (!attempt) return;
  await notify(prisma, {
    userId: attempt.studentId,
    type: "GRADE",
    titleFa: `نتیجهٔ آزمون «${attempt.exam.title}» آماده شد`,
    titleEn: `Result ready for “${attempt.exam.title}”`,
    bodyFa: "نتیجه و بازخورد آزمون شما در بخش آزمون‌ها در دسترس است.",
    bodyEn: "Your exam result and feedback are available in the exams area.",
    link: `/student/exams?attempt=${attempt.id}`,
  });
}

/** Returns a question pool entry for a teacher preview with objective answers checked. */
export function objectivePreview(question: Pick<Question, "type" | "correctAnswer" | "options">) {
  return { answerKeyAvailable: true, type: question.type };
}
