import type { Locale } from "@/content/levels";

export type VirtualZone =
  | "hall"
  | "path"
  | "reading"
  | "writing"
  | "speaking"
  | "listening"
  | "achievements"
  | "certificates"
  | "avatar"
  | "shop"
  | "missions"
  | "seasons";

export type EquipSlot = "HAIR" | "OUTFIT" | "ACCESSORY" | "HAT" | "BACKGROUND" | "FRAME" | "THEME" | "TITLE";

export type EquippedMap = Partial<Record<EquipSlot, string>>;

export type GameItem = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  kind: "AVATAR_ITEM" | "THEME" | "FRAME" | "TITLE" | "CHEST";
  slot: EquipSlot | "CHEST";
  rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  priceCoins: number | null;
  cssValue: string | null;
  icon: string | null;
};

export type InventoryRow = {
  itemId: string;
  equipped: boolean;
  openedAt: string | null;
  acquiredAt: string;
  item: GameItem;
};

export type MissionRow = {
  id: string;
  code: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  period: "DAILY" | "WEEKLY" | "SEASONAL" | "ONBOARDING";
  eventType: string;
  target: number;
  rewardXp: number;
  rewardCoins: number;
  periodKey: string;
  progress: { id: string; progress: number; target: number; completedAt: string | null; claimedAt: string | null } | null;
};

export type AchievementRow = {
  id: string;
  code: string | null;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  icon: string;
  xpReward: number;
  coinReward: number;
  isHidden: boolean;
  hidden: boolean;
  unlockedAt: string | null;
};

export type ChestRow = GameItem & { owned: boolean; openedAt: string | null };

export type SeasonRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  theme: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export type LeaderRow = { rank: number; xp: number; level: number; isMe: boolean };

export type Gamification = {
  profile: {
    xp: number;
    coins: number;
    level: number;
    equipped: EquippedMap;
    progress: { level: number; start: number; next: number; current: number; needed: number; percent: number };
    onboardingDone: boolean;
  };
  streak:{current:number;best:number;activeToday:boolean};
  missions: MissionRow[];
  achievements: AchievementRow[];
  inventory: InventoryRow[];
  shop: (GameItem & { owned: boolean })[];
  chests: ChestRow[];
  events: SeasonRow[];
  activeSeason: SeasonRow | null;
  xpLedger: { id: string; amount: number; reason: string; createdAt: string }[];
  coinLedger: { id: string; amount: number; reason: string; createdAt: string }[];
  leaderboard: { enabled: boolean; history: {createdAt:string;rank:number;xp:number}[]; rows: LeaderRow[]; me: LeaderRow | null; scope: string };
  classLeaderboard: { enabled: boolean; history: {createdAt:string;rank:number;xp:number}[]; rows: LeaderRow[]; me: LeaderRow | null; scope: string } | null;
  classes: { classId: string; titleFa: string; titleEn: string }[];
};

export type SkillTreeRow = {
  level: string;
  status: "COMPLETED" | "CURRENT" | "LOCKED";
  prerequisiteMet: boolean;
  coursesHref: string;
};

export type RecommendationRow = {
  id: string;
  type: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  titleFa: string;
  titleEn: string;
  reasonFa: string;
  reasonEn: string;
  href: string;
  rule: string;
};

export type Roadmap = {
  input: {
    languageCode: string | null;
    currentLevel: string | null;
    completedLevels: string[];
    skills: { reading: number; writing: number; speaking: number; listening: number } | null;
    pendingAssignments: number;
    examAverage: number | null;
    examsTaken: number;
    hasCertificateForCompletedLevel: boolean;
    passScore: number;
  };
  recommendations: RecommendationRow[];
  skillTree: SkillTreeRow[];
  progress: { xpAverage: number; cefrIndex: number; total: number };
  latestReport: { id: string; overall: number | null; reading: number; writing: number; speaking: number; listening: number; status: string } | null;
};

export type CertificateRow = {
  id: string;
  certificateNumber: string;
  verificationCode: string;
  titleFa: string;
  titleEn: string;
  languageCode: string;
  levelCode: string;
  courseTitleFa: string;
  courseTitleEn: string;
  issueDate: string;
  status: "VALID" | "REVOKED";
  version: number;
};

export type AvatarLook = {
  hair: string;
  outfit: string;
  hat: string | null;
  hatKind: string | null;
  accessory: string | null;
  accessoryKind: string | null;
  frame: string | null;
  title: string | null;
  background: string | null;
};

const DEFAULT_LOOK: AvatarLook = {
  hair: "#2b1d16",
  outfit: "#5c554a",
  hat: null,
  hatKind: null,
  accessory: null,
  accessoryKind: null,
  frame: null,
  title: null,
  background: null,
};

function slotItem(equipped: EquippedMap, inventory: InventoryRow[], slot: EquipSlot): InventoryRow | null {
  const slug = equipped[slot];
  if (!slug) return null;
  return inventory.find((row) => row.item.slot === slot && row.item.slug === slug) ?? null;
}

/** Derives the avatar's colours and accessories from real equipped items. Nothing is invented. */
export function deriveLook(equipped: EquippedMap, inventory: InventoryRow[]): AvatarLook {
  const look: AvatarLook = { ...DEFAULT_LOOK };
  const hair = slotItem(equipped, inventory, "HAIR");
  if (hair?.item.cssValue) look.hair = hair.item.cssValue;
  const outfit = slotItem(equipped, inventory, "OUTFIT");
  if (outfit?.item.cssValue) look.outfit = outfit.item.cssValue;
  const hat = slotItem(equipped, inventory, "HAT");
  if (hat?.item.cssValue) {
    look.hat = hat.item.cssValue;
    look.hatKind = hat.item.slug;
  }
  const accessory = slotItem(equipped, inventory, "ACCESSORY");
  if (accessory?.item.cssValue) {
    look.accessory = accessory.item.cssValue;
    look.accessoryKind = accessory.item.slug;
  }
  const frame = slotItem(equipped, inventory, "FRAME");
  if (frame?.item.cssValue) look.frame = frame.item.cssValue;
  const title = slotItem(equipped, inventory, "TITLE");
  if (title) look.title = title.item.slug;
  const background = slotItem(equipped, inventory, "BACKGROUND");
  if (background?.item.cssValue) look.background = background.item.cssValue;
  return look;
}

export function seasonColor(theme: string | null | undefined): string {
  switch ((theme ?? "").toLowerCase()) {
    case "autumn":
      return "#e9b872";
    case "winter":
      return "#cfe8ff";
    case "spring":
      return "#7fc8a9";
    case "summer":
      return "#ffb347";
    case "yalda":
      return "#ff7b6b";
    case "nowruz":
      return "#4bbdb6";
    default:
      return "#e9b872";
  }
}

export function rarityLabel(rarity: string, locale: Locale | string): string {
  const map: Record<string, [string, string]> = {
    COMMON: ["معمولی", "Common"],
    RARE: ["کمیاب", "Rare"],
    EPIC: ["حماسی", "Epic"],
    LEGENDARY: ["افسانه‌ای", "Legendary"],
  };
  const row = map[rarity] ?? [rarity, rarity];
  return locale === "fa" ? row[0] : row[1];
}

export const ZONES: VirtualZone[] = [
  "hall",
  "path",
  "reading",
  "writing",
  "speaking",
  "listening",
  "achievements",
  "certificates",
  "avatar",
  "shop",
  "missions",
  "seasons",
];

export const AREA_ZONES: VirtualZone[] = ["reading", "writing", "speaking", "listening"];
