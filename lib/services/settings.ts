import { prisma } from "@/lib/db";

export type AcademicPolicy = {
  passScore: number;
  minAttendanceNote: string;
  allowAdminException: boolean;
  requirePrerequisite: boolean;
  autoPublishResults: boolean;
  certificateMinOverall: number;
  autoCertificateOnCompletion: boolean;
};

export type GamificationConfig = {
  xpPerExamPass: number;
  xpPerAssignment: number;
  xpPerMissionBonus: number;
  coinsPerLevelUp: number;
  leaderboardEnabled: boolean;
  leaderboardScope: "ACADEMY" | "CLASS";
  chestRewards: { coins: number; itemChance: number }[];
};

export type ExamPolicy = {
  defaultPassScore: number;
  maxIntegrityEventsBeforeNote: number;
  graceSecondsOnSubmit: number;
  allowAnswerReviewAfterClose: boolean;
  placementLevelBands: { A1: number; A2: number; B1: number; B2: number; C1: number; C2: number };
};

export const DEFAULT_ACADEMIC_POLICY: AcademicPolicy = {
  passScore: 60,
  minAttendanceNote: "Attendance is outside this platform's scope.",
  allowAdminException: true,
  requirePrerequisite: true,
  autoPublishResults: false,
  certificateMinOverall: 60,
  autoCertificateOnCompletion: true,
};

export const DEFAULT_GAMIFICATION_CONFIG: GamificationConfig = {
  xpPerExamPass: 120,
  xpPerAssignment: 40,
  xpPerMissionBonus: 10,
  coinsPerLevelUp: 25,
  leaderboardEnabled: true,
  leaderboardScope: "ACADEMY",
  chestRewards: [
    { coins: 15, itemChance: 0.5 },
    { coins: 30, itemChance: 0.35 },
    { coins: 50, itemChance: 0.15 },
  ],
};

export const DEFAULT_EXAM_POLICY: ExamPolicy = {
  defaultPassScore: 60,
  maxIntegrityEventsBeforeNote: 3,
  graceSecondsOnSubmit: 5,
  allowAnswerReviewAfterClose: true,
  placementLevelBands: { A1: 20, A2: 35, B1: 50, B2: 65, C1: 80, C2: 92 },
};

export const DEFAULT_CONTACT = {
  phone: "09144102354",
  email: null as string | null,
  addressFa: null as string | null,
  addressEn: null as string | null,
  hoursFa: null as string | null,
  hoursEn: null as string | null,
  location: "Tabriz, Iran",
};

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  if (!row) return fallback;
  if (fallback && typeof fallback === "object" && !Array.isArray(fallback) && row.value && typeof row.value === "object" && !Array.isArray(row.value)) {
    return { ...(fallback as object), ...(row.value as object) } as T;
  }
  return row.value as T;
}

export async function setSetting(key: string, value: unknown, updatedBy?: string) {
  return prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: value as object, updatedBy },
    update: { value: value as object, updatedBy },
  });
}

export const getAcademicPolicy = () => getSetting<AcademicPolicy>("academic.policy", DEFAULT_ACADEMIC_POLICY);
export const getGamificationConfig = () => getSetting<GamificationConfig>("gamification.config", DEFAULT_GAMIFICATION_CONFIG);
export const getExamPolicy = () => getSetting<ExamPolicy>("exam.policy", DEFAULT_EXAM_POLICY);
export const getContactSettings = () => getSetting<typeof DEFAULT_CONTACT>("academy.contact", DEFAULT_CONTACT);
