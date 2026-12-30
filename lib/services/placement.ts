export const PLACEMENT_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

/**
 * Self-assessment rule: walk A1..C2 and stop at the first "not yet" item.
 * All "yes" means C2. The score is the count of confident statements.
 */
export function suggestPlacementLevel(answers: Partial<Record<PlacementLevel, boolean>>): { level: PlacementLevel; score: number } {
  let score = 0;
  for (const level of PLACEMENT_LEVELS) {
    if (answers[level]) score += 1;
    else return { level, score };
  }
  return { level: "C2", score };
}

/** Maps a placement examination percentage (0..100) to a CEFR entry level. */
export function levelFromPlacementPercent(percent: number, bands: Record<PlacementLevel, number> = { A1: 20, A2: 35, B1: 50, B2: 65, C1: 80, C2: 92 }): PlacementLevel {
  let level: PlacementLevel = "A1";
  for (const candidate of PLACEMENT_LEVELS) {
    if (percent >= bands[candidate]) level = candidate;
  }
  return level;
}

export function placementPercent(earned: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((earned / max) * 100)));
}
