import { describe, expect, it } from "vitest";
import type { Difficulty } from "@prisma/client";
import {
  gradeObjective,
  normalizeText,
  chooseInitialQuestions,
  nextAdaptiveQuestion,
} from "@/lib/services/exams";

describe("normalizeText", () => {
  it("normalizes Persian/Arabic digits and letters and strips punctuation", () => {
    expect(normalizeText("۱۲۳، سلام!")).toBe("123 سلام");
    expect(normalizeText("آیــه")).toBe("\u0627\u06CC\u0647");
    expect(normalizeText("ي")).toBe("ی");
    expect(normalizeText("ة")).toBe("ه");
    expect(normalizeText(" 多个   spaces ")).toBe("多个 spaces");
  });
});

describe("gradeObjective", () => {
  it("grades MCQ exactly", () => {
    expect(gradeObjective("MCQ", "B", "B", 10)).toBe(10);
    expect(gradeObjective("MCQ", "B", "A", 10)).toBe(0);
    expect(gradeObjective("MCQ", "B", "", 10)).toBe(0);
  });

  it("grades true/false case-insensitively", () => {
    expect(gradeObjective("TRUE_FALSE", "true", "True", 5)).toBe(5);
    expect(gradeObjective("TRUE_FALSE", "false", "FALSE", 5)).toBe(5);
  });

  it("grades multi-answer as exact set match", () => {
    expect(gradeObjective("MULTI", ["A", "B"], ["B", "A"], 10)).toBe(10);
    expect(gradeObjective("MULTI", ["A", "B"], ["A"], 10)).toBe(0);
  });

  it("grades matching proportionally", () => {
    expect(gradeObjective("MATCHING", { a: "1", b: "2", c: "3" }, { a: "1", b: "2", c: "9" }, 9)).toBe(6);
  });

  it("grades fill-in-the-blank against accepted answers", () => {
    expect(gradeObjective("FILL_BLANK", ["tehran", "тегеран"], "Tehran", 4)).toBe(4);
    expect(gradeObjective("FILL_BLANK", ["tehran"], "Isfahan", 4)).toBe(0);
  });

  it("returns null for manual types", () => {
    expect(gradeObjective("ESSAY", "anything", "text", 10)).toBeNull();
    expect(gradeObjective("SHORT_ANSWER", "anything", "text", 10)).toBeNull();
    expect(gradeObjective("SPEAKING", "anything", "text", 10)).toBeNull();
  });
});

describe("chooseInitialQuestions", () => {
  const pool = [
    { id: "q1", difficulty: "EASY" as const, points: 1 },
    { id: "q2", difficulty: "MEDIUM" as const, points: 1 },
    { id: "q3", difficulty: "HARD" as const, points: 1 },
  ];

  it("fixed mode takes the whole pool", () => {
    expect(chooseInitialQuestions(pool, "FIXED", {}).order).toHaveLength(3);
  });

  it("randomized mode respects questionCount", () => {
    const { order } = chooseInitialQuestions(pool, "RANDOMIZED", { questionCount: 2 });
    expect(order).toHaveLength(2);
  });

  it("adaptive starts with one medium question", () => {
    const { order, adaptiveState } = chooseInitialQuestions(pool, "ADAPTIVE", {});
    expect(order).toHaveLength(1);
    expect(adaptiveState).not.toBeNull();
    expect(pool.map((q) => q.id)).toContain(order[0]);
  });
});

describe("nextAdaptiveQuestion", () => {
  const state: { remaining: Record<Difficulty, string[]>; nextDifficulty: Difficulty; points: Record<string, number> } = {
    remaining: { EASY: ["e1"], MEDIUM: ["m1"], HARD: ["h1"] },
    nextDifficulty: "MEDIUM",
    points: {},
  };

  it("moves up on correct and down on wrong", () => {
    const up = nextAdaptiveQuestion(state, true, 10, 1);
    expect(up.nextDifficulty).toBe("HARD");
    const down = nextAdaptiveQuestion(state, false, 10, 1);
    expect(down.nextDifficulty).toBe("EASY");
  });

  it("returns null when the question count is reached", () => {
    const result = nextAdaptiveQuestion(state, true, 1, 1);
    expect(result.nextQuestionId).toBeNull();
  });
});
