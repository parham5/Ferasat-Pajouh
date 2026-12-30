import type { Difficulty, QuestionType } from "@prisma/client";

export type Rng = () => number;

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function seededRng(seed: number): Rng {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1_000_000) / 1_000_000;
  };
}

export function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىي]/g, "ی")
    .replace(/[ۀة]/g, "ه")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/ـ/g, "")
    .replace(/[.,!?;:'"«»()[\]{}،؛؟]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const MANUAL_TYPES: QuestionType[] = ["SHORT_ANSWER", "ESSAY", "SPEAKING"];

export function isManualType(type: QuestionType): boolean {
  return MANUAL_TYPES.includes(type);
}

/**
 * Grades objective question types. Returns a score from 0..points, or null when a teacher must grade it.
 * Protected answer keys stay on the server; this function never runs in the browser.
 */
export function gradeObjective(type: QuestionType, correctAnswer: unknown, answer: unknown, points: number): number | null {
  if (isManualType(type)) return null;
  if (answer === null || answer === undefined || answer === "") return 0;
  switch (type) {
    case "MCQ":
    case "TRUE_FALSE":
      return normalizeText(answer) === normalizeText(correctAnswer) && normalizeText(answer) !== "" ? points : 0;
    case "MULTI": {
      const correct = Array.isArray(correctAnswer) ? correctAnswer.map(normalizeText).sort() : [];
      const given = Array.isArray(answer) ? answer.map(normalizeText).sort() : [];
      return correct.length === given.length && correct.every((v, i) => v === given[i]) ? points : 0;
    }
    case "MATCHING": {
      const correct = (correctAnswer ?? {}) as Record<string, unknown>;
      const given = (answer ?? {}) as Record<string, unknown>;
      const keys = Object.keys(correct);
      if (keys.length === 0) return 0;
      const matched = keys.filter((key) => normalizeText(correct[key]) === normalizeText(given[key])).length;
      return Math.round((matched / keys.length) * points);
    }
    case "FILL_BLANK": {
      const accepted = (Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer]).map(normalizeText);
      return accepted.includes(normalizeText(answer)) ? points : 0;
    }
    default:
      return null;
  }
}

export type PoolQuestion = { id: string; difficulty: Difficulty; points: number };

/** Chooses the initial question sequence. Adaptive attempts start with one medium question and reveal the rest one by one. */
export function chooseInitialQuestions(
  pool: PoolQuestion[],
  mode: "FIXED" | "RANDOMIZED" | "ADAPTIVE",
  options: { questionCount?: number | null; shuffle?: boolean; rng?: Rng },
): { order: string[]; adaptiveState: { remaining: Record<Difficulty, string[]>; nextDifficulty: Difficulty; points: Record<string, number> } | null } {
  const rng = options.rng ?? Math.random;
  const points: Record<string, number> = Object.fromEntries(pool.map((q) => [q.id, q.points]));
  if (mode === "ADAPTIVE") {
    const remaining: Record<Difficulty, string[]> = { EASY: [], MEDIUM: [], HARD: [] };
    for (const q of pool) remaining[q.difficulty].push(q.id);
    (Object.keys(remaining) as Difficulty[]).forEach((k) => {remaining[k] = shuffle(remaining[k], rng)});
    const first = remaining.MEDIUM.shift() ?? remaining.EASY.shift() ?? remaining.HARD.shift();
    return {
      order: first ? [first] : [],
      adaptiveState: { remaining, nextDifficulty: "MEDIUM", points },
    };
  }
  const ordered = options.shuffle ? shuffle(pool, rng) : [...pool];
  const count = options.questionCount && options.questionCount > 0 ? Math.min(options.questionCount, ordered.length) : ordered.length;
  return { order: ordered.slice(0, count).map((q) => q.id), adaptiveState: null };
}

/**
 * Rule-based adaptive step: a correct answer moves one difficulty up, an incorrect answer moves one down.
 * The next unseen question is drawn from that bucket, falling back to the nearest non-empty bucket.
 */
export function nextAdaptiveQuestion(
  state: { remaining: Record<Difficulty, string[]>; nextDifficulty: Difficulty; points: Record<string, number> },
  wasCorrect: boolean,
  questionCount: number,
  currentCount: number,
  rng: Rng = Math.random,
): { nextQuestionId: string | null; state: typeof state; nextDifficulty: Difficulty } {
  const order: Difficulty[] = ["EASY", "MEDIUM", "HARD"];
  // state.nextDifficulty is the difficulty of the question that was just answered.
  const currentIndex = order.indexOf(state.nextDifficulty);
  const targetIndex = Math.max(0, Math.min(2, currentIndex + (wasCorrect ? 1 : -1)));
  const remaining: Record<Difficulty, string[]> = { EASY: [...state.remaining.EASY], MEDIUM: [...state.remaining.MEDIUM], HARD: [...state.remaining.HARD] };
  if (currentCount >= questionCount) {
    return { nextQuestionId: null, state: { ...state, remaining, nextDifficulty: order[targetIndex] as Difficulty }, nextDifficulty: order[targetIndex] as Difficulty };
  }
  // Draw from the target bucket first, then the nearest non-empty bucket if it has run out.
  const candidates = [targetIndex, targetIndex - 1, targetIndex + 1, targetIndex - 2, targetIndex + 2].filter((i) => i >= 0 && i <= 2);
  for (const index of candidates) {
    const bucket = remaining[order[index]];
    if (bucket.length > 0) {
      const nextId = bucket.shift() ?? null;
      // The drawn question's own difficulty drives the next step.
      const drawnDifficulty = order[index] as Difficulty;
      void rng;
      return { nextQuestionId: nextId, state: { ...state, remaining, nextDifficulty: drawnDifficulty }, nextDifficulty: drawnDifficulty };
    }
  }
  return { nextQuestionId: null, state: { ...state, remaining, nextDifficulty: order[targetIndex] as Difficulty }, nextDifficulty: order[targetIndex] as Difficulty };
}

export function isAttemptExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function remainingSeconds(expiresAt: Date, now = new Date()): number {
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
}

export type SanitizedQuestion = {
  id: string;
  skill: string;
  type: string;
  difficulty: string;
  prompt: string;
  promptFa: string | null;
  options: unknown;
  audioUrl: string | null;
  audioText: string | null;
  points: number;
};

/** Removes answer keys, explanations and teacher metadata before a question is sent to a student. */
export function sanitizeQuestion(question: {
  id: string;
  skill: string;
  type: string;
  difficulty: string;
  prompt: string;
  promptFa: string | null;
  options: unknown;
  audioFileId: string | null;
  audioText: string | null;
  points: number;
}, shuffleOptions = false, rng: Rng = Math.random): SanitizedQuestion {
  let options = question.options;
  if (shuffleOptions && Array.isArray(options)) options = shuffle(options, rng);
  else if (shuffleOptions && options && typeof options === "object" && Array.isArray((options as { choices?: unknown[] }).choices)) {
    options = { ...(options as object), choices: shuffle((options as { choices: unknown[] }).choices, rng) };
  }
  return {
    id: question.id,
    skill: question.skill,
    type: question.type,
    difficulty: question.difficulty,
    prompt: question.prompt,
    promptFa: question.promptFa,
    options,
    audioUrl: question.audioFileId ? `/api/files/${question.audioFileId}` : null,
    audioText: question.audioText,
    points: question.points,
  };
}

export function computeAttemptResult(answers: { autoScore: number | null; manualScore: number | null; maxPoints: number; manual: boolean }[]) {
  const maxScore = answers.reduce((sum, a) => sum + a.maxPoints, 0);
  const earned = answers.reduce((sum, a) => sum + (a.manual ? (a.manualScore ?? 0) : (a.autoScore ?? 0)), 0);
  const manualPending = answers.some((a) => a.manual && a.manualScore === null);
  return { score: earned, maxScore, manualPending };
}
