/**
 * Student dashboard personalization and onboarding state.
 * Pure functions so validation can be unit tested and reused on the client.
 */

export const DASHBOARD_WIDGETS = [
  "upcoming",
  "week",
  "assignments",
  "exams",
  "grades",
  "progress",
  "cefr",
  "skills",
  "notifications",
  "achievements",
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGETS)[number];

export type DashboardLayout = { order: DashboardWidgetId[]; hidden: DashboardWidgetId[] };

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = {
  order: [...DASHBOARD_WIDGETS],
  hidden: [],
};

function isWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && (DASHBOARD_WIDGETS as readonly string[]).includes(value);
}

/**
 * Strict validation for a layout sent by the client.
 * Returns null when the input is malformed, contains unknown ids, duplicates,
 * or does not list every widget exactly once.
 */
export function parseDashboardLayout(input: unknown): DashboardLayout | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.order) || !Array.isArray(raw.hidden)) return null;
  if (raw.order.length !== DASHBOARD_WIDGETS.length) return null;
  if (raw.hidden.length > DASHBOARD_WIDGETS.length) return null;
  const seen = new Set<string>();
  const order: DashboardWidgetId[] = [];
  for (const id of raw.order) {
    if (!isWidgetId(id) || seen.has(id)) return null;
    seen.add(id);
    order.push(id);
  }
  const hiddenSeen = new Set<string>();
  const hidden: DashboardWidgetId[] = [];
  for (const id of raw.hidden) {
    if (!isWidgetId(id) || hiddenSeen.has(id)) return null;
    hiddenSeen.add(id);
    hidden.push(id);
  }
  return { order, hidden };
}

/**
 * Safe migration for stored layouts: null, malformed, partial or unknown values
 * fall back to the default order; missing widgets are appended in default order.
 */
export function normalizeStoredLayout(input: unknown): DashboardLayout {
  if (!input || typeof input !== "object" || Array.isArray(input)) return cloneDefault();
  const raw = input as Record<string, unknown>;
  const hidden = new Set<DashboardWidgetId>(
    Array.isArray(raw.hidden) ? raw.hidden.filter(isWidgetId) : [],
  );
  const order: DashboardWidgetId[] = [];
  const seen = new Set<DashboardWidgetId>();
  if (Array.isArray(raw.order)) {
    for (const id of raw.order) {
      if (isWidgetId(id) && !seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    }
  }
  for (const id of DASHBOARD_WIDGETS) {
    if (!seen.has(id)) order.push(id);
  }
  return { order, hidden: Array.from(hidden) };
}

function cloneDefault(): DashboardLayout {
  return { order: [...DEFAULT_DASHBOARD_LAYOUT.order], hidden: [...DEFAULT_DASHBOARD_LAYOUT.hidden] };
}

export const ONBOARDING_STEPS = [
  "profile",
  "enrollment",
  "schedule",
  "learning",
  "dashboard",
  "preferences",
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number];

export type OnboardingState = {
  completedSteps: OnboardingStepId[];
  skippedSteps: OnboardingStepId[];
  skipped: boolean;
  completedAt: string | null;
};

export function defaultOnboardingState(): OnboardingState {
  return { completedSteps: [], skippedSteps: [], skipped: false, completedAt: null };
}

export function isOnboardingStep(value: unknown): value is OnboardingStepId {
  return typeof value === "string" && (ONBOARDING_STEPS as readonly string[]).includes(value);
}

/** Safe parser for the stored onboarding state. Unknown or malformed data is discarded. */
export function normalizeOnboardingState(input: unknown): OnboardingState {
  const state = defaultOnboardingState();
  if (!input || typeof input !== "object" || Array.isArray(input)) return state;
  const raw = input as Record<string, unknown>;
  if (Array.isArray(raw.completedSteps)) {
    state.completedSteps = Array.from(new Set(raw.completedSteps.filter(isOnboardingStep)));
  }
  if (Array.isArray(raw.skippedSteps)) {
    state.skippedSteps = Array.from(new Set(raw.skippedSteps.filter(isOnboardingStep)));
  }
  state.skipped = raw.skipped === true;
  state.completedAt = typeof raw.completedAt === "string" && !Number.isNaN(Date.parse(raw.completedAt)) ? raw.completedAt : null;
  return state;
}

export const PROFILE_FIELDS = [
  "firstName",
  "lastName",
  "mobile",
  "ageGroup",
  "guardian",
] as const;

export type ProfileField = (typeof PROFILE_FIELDS)[number];

/** Lists the profile fields still needed. Guardian details are required only for minors. */
export function missingProfileFields(input: {
  firstName?: string | null;
  lastName?: string | null;
  mobile?: string | null;
  ageGroup?: string | null;
  guardianName?: string | null;
  guardianMobile?: string | null;
}): ProfileField[] {
  const missing: ProfileField[] = [];
  if (!input.firstName?.trim()) missing.push("firstName");
  if (!input.lastName?.trim()) missing.push("lastName");
  if (!input.mobile?.trim()) missing.push("mobile");
  if (!input.ageGroup) missing.push("ageGroup");
  else if ((input.ageGroup === "CHILDREN" || input.ageGroup === "TEENAGERS") && (!input.guardianName?.trim() || !input.guardianMobile?.trim())) {
    missing.push("guardian");
  }
  return missing;
}
