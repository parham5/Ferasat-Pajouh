import { expect, test } from "vitest";
import { visibleGrade, visiblePass } from "@/lib/services/results";

const now = new Date("2030-01-01T10:00:00Z");
const attempt = {
  status: "GRADED", manualPending: false, resultsPublished: false, score: 8, maxScore: 10,
  exam: { kind: "QUIZ", showResults: "MANUAL", availableUntil: now, passScore: 60 },
} as const;

test("manual grades affect progress and rewards only after publication", () => {
  expect(visibleGrade(attempt, now)).toBe(false);
  expect(visiblePass(attempt, now)).toBe(false);
  const released = { ...attempt, resultsPublished: true };
  expect(visiblePass(released, now)).toBe(true);
  expect(visiblePass({ ...released, score: 5 }, now)).toBe(false);
  expect(visiblePass({ ...released, manualPending: true }, now)).toBe(false);
});

test("scheduled results become visible at the closing instant", () => {
  const scheduled = { ...attempt, exam: { ...attempt.exam, showResults: "AFTER_CLOSE" as const } };
  expect(visiblePass(scheduled, new Date(now.getTime() - 1))).toBe(false);
  expect(visiblePass(scheduled, now)).toBe(true);
});
