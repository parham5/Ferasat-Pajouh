import type { Exam, ExamAttempt, ReportCard } from "@prisma/client";

type GradedAttempt = Pick<ExamAttempt, "status" | "manualPending" | "resultsPublished" | "score" | "maxScore"> & {
  exam: Pick<Exam, "kind" | "showResults" | "availableUntil" | "passScore">;
};

export function visibleGrade(attempt: GradedAttempt, now = new Date()) {
  return attempt.status === "GRADED" && !attempt.manualPending &&
    (attempt.resultsPublished || pollResultsVisible(attempt.exam, now));
}

export function visiblePass(attempt: GradedAttempt, now = new Date()) {
  return visibleGrade(attempt, now) && attempt.score !== null && !!attempt.maxScore &&
    Math.round(100 * attempt.score / attempt.maxScore) >= (attempt.exam.passScore ?? 60);
}

/** Whether a student may see an exam's scores right now. */
export function pollResultsVisible(exam: Pick<Exam, "showResults" | "availableUntil" | "kind">, now = new Date()): boolean {
  if (exam.kind === "PLACEMENT" || exam.showResults === "IMMEDIATELY") return true;
  if (exam.showResults === "AFTER_CLOSE") return Boolean(exam.availableUntil && exam.availableUntil.getTime() <= now.getTime());
  return false;
}

export function percentToGrade(scores: { score: number | null; maxScore: number | null }[]): number | null {
  const valid = scores.filter((s) => s.score !== null && s.maxScore !== null && s.maxScore > 0);
  if (valid.length === 0) return null;
  return Math.max(...valid.map((s) => Math.round(((s.score ?? 0) / (s.maxScore ?? 1)) * 100)));
}

export type SkillScores = { reading: number; writing: number; speaking: number; listening: number };

export function overallFromSkills(skills: SkillScores): number {
  return Math.round((skills.reading + skills.writing + skills.speaking + skills.listening) / 4);
}

export function clampGrade(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function certificateNumberFor(languageCode: string, levelCode: string, sequence: number, year = new Date().getFullYear()): string {
  return `FP-${year}-${languageCode.toUpperCase()}-${levelCode.toUpperCase()}-${String(sequence).padStart(4, "0")}`;
}

export function isPassing(report: Pick<ReportCard, "overall">, passScore: number): boolean {
  return report.overall >= passScore;
}
