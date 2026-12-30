import { describe, expect, it } from "vitest";
import {
  DASHBOARD_WIDGETS,
  DEFAULT_DASHBOARD_LAYOUT,
  ONBOARDING_STEPS,
  missingProfileFields,
  normalizeOnboardingState,
  normalizeStoredLayout,
  parseDashboardLayout,
} from "@/lib/services/student-dashboard";

describe("dashboard layout validation", () => {
  it("accepts the default layout", () => {
    expect(parseDashboardLayout(DEFAULT_DASHBOARD_LAYOUT)).toEqual(DEFAULT_DASHBOARD_LAYOUT);
  });

  it("accepts a valid reordered layout with hidden widgets", () => {
    const order = [...DASHBOARD_WIDGETS].reverse();
    expect(parseDashboardLayout({ order, hidden: ["grades", "skills"] })).toEqual({ order, hidden: ["grades", "skills"] });
  });

  it("rejects unknown widget ids", () => {
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS.slice(0, -1), "attendance"], hidden: [] })).toBeNull();
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS], hidden: ["unknown"] })).toBeNull();
  });

  it("rejects duplicate widget ids", () => {
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS.slice(0, -1), "upcoming"], hidden: [] })).toBeNull();
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS], hidden: ["upcoming", "upcoming"] })).toBeNull();
  });

  it("rejects missing widgets and malformed payloads", () => {
    expect(parseDashboardLayout({ order: DASHBOARD_WIDGETS.slice(1), hidden: [] })).toBeNull();
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS] })).toBeNull();
    expect(parseDashboardLayout({ order: "upcoming", hidden: [] })).toBeNull();
    expect(parseDashboardLayout(null)).toBeNull();
    expect(parseDashboardLayout([])).toBeNull();
    expect(parseDashboardLayout({ order: [...DASHBOARD_WIDGETS, "extra"], hidden: [] })).toBeNull();
  });

  it("normalizes stored legacy data safely", () => {
    expect(normalizeStoredLayout(null)).toEqual(DEFAULT_DASHBOARD_LAYOUT);
    expect(normalizeStoredLayout("broken")).toEqual(DEFAULT_DASHBOARD_LAYOUT);
    expect(normalizeStoredLayout({ order: ["grades", "bogus", "grades"], hidden: ["skills", "nope", "skills"] })).toEqual({
      order: ["grades", ...DASHBOARD_WIDGETS.filter((w) => w !== "grades")],
      hidden: ["skills"],
    });
  });
});

describe("onboarding state", () => {
  it("normalizes malformed stored state", () => {
    expect(normalizeOnboardingState(null)).toEqual({ completedSteps: [], skippedSteps: [], skipped: false, completedAt: null });
    expect(normalizeOnboardingState({ completedSteps: ["profile", "bogus", "profile"], skippedSteps: ["schedule", 3], skipped: "yes", completedAt: "not-a-date" })).toEqual({
      completedSteps: ["profile"],
      skippedSteps: ["schedule"],
      skipped: false,
      completedAt: null,
    });
  });

  it("keeps valid steps and timestamp", () => {
    const at = "2026-12-29T10:00:00.000Z";
    expect(normalizeOnboardingState({ completedSteps: [...ONBOARDING_STEPS], skippedSteps: ["preferences"], skipped: true, completedAt: at })).toEqual({
      completedSteps: [...ONBOARDING_STEPS],
      skippedSteps: ["preferences"],
      skipped: true,
      completedAt: at,
    });
  });
});

describe("profile completeness", () => {
  it("requires guardian details only for minors", () => {
    const base = { firstName: "Sara", lastName: "Test", mobile: "09140000099" };
    expect(missingProfileFields({ ...base, ageGroup: "ADULTS" })).toEqual([]);
    expect(missingProfileFields({ ...base, ageGroup: "CHILDREN" })).toEqual(["guardian"]);
    expect(missingProfileFields({ ...base, ageGroup: "TEENAGERS", guardianName: "Parent", guardianMobile: "09140000098" })).toEqual([]);
    expect(missingProfileFields({ firstName: "", lastName: "Test", mobile: "", ageGroup: null })).toEqual(["firstName", "mobile", "ageGroup"]);
  });
});
