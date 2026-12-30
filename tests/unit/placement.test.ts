import { describe, expect, it } from "vitest";
import { suggestPlacementLevel, levelFromPlacementPercent, placementPercent } from "@/lib/services/placement";

describe("suggestPlacementLevel", () => {
  it("stops at the first not-yet statement", () => {
    expect(suggestPlacementLevel({ A1: true, A2: true, B1: false })).toEqual({ level: "B1", score: 2 });
  });

  it("all yes means C2", () => {
    expect(suggestPlacementLevel({ A1: true, A2: true, B1: true, B2: true, C1: true, C2: true })).toEqual({ level: "C2", score: 6 });
  });

  it("all no means A1 with score 0", () => {
    expect(suggestPlacementLevel({})).toEqual({ level: "A1", score: 0 });
  });
});

describe("levelFromPlacementPercent", () => {
  it.each([
    [10, "A1"],
    [20, "A1"],
    [35, "A2"],
    [50, "B1"],
    [65, "B2"],
    [80, "C1"],
    [92, "C2"],
  ])("percent %i -> %s", (percent, expected) => {
    expect(levelFromPlacementPercent(percent)).toBe(expected);
  });
});

describe("placementPercent", () => {
  it("clamps to 0..100 and rounds", () => {
    expect(placementPercent(30, 60)).toBe(50);
    expect(placementPercent(0, 100)).toBe(0);
    expect(placementPercent(100, 100)).toBe(100);
    expect(placementPercent(10, 0)).toBe(0);
  });
});
