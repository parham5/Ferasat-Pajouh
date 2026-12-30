import { visiblePass } from "./results";
import { randomInt } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getGamificationConfig, type GamificationConfig } from "@/lib/services/settings";
import { instantToTehran } from "@/lib/services/scheduling";

type Tx = Prisma.TransactionClient | PrismaClient;

export class GameError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** Cumulative XP required to reach a level. Level 1 starts at 0 XP. */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 50 * (n - 1) * n;
}

export function levelFromXp(xp: number): number {
  if (xp <= 0) return 1;
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 100) level += 1;
  return level;
}

export function levelProgress(xp: number) {
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, start, next, current: xp - start, needed: next - start, percent: Math.min(100, Math.round(((xp - start) / (next - start)) * 100)) };
}

export function periodKeyFor(period: "DAILY" | "WEEKLY" | "SEASONAL" | "ONBOARDING", now = new Date(), seasonSlug = "season"): string {
  const { date } = instantToTehran(now);
  if (period === "DAILY") return date;
  if (period === "WEEKLY") {
    const [y, m, d] = date.split("-").map(Number);
    const day = new Date(Date.UTC(y, m - 1, d));
    const weekday = (day.getUTCDay() + 6) % 7; // Monday = 0
    day.setUTCDate(day.getUTCDate() - weekday + 3); // Thursday of the ISO week
    const firstThursday = new Date(Date.UTC(day.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round(((day.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
    return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
  }
  if (period === "SEASONAL") return seasonSlug;
  return "once";
}

async function lockProfile(tx: Tx, userId: string) {
  const rows = await tx.$queryRaw<{ userId: string }[]>`SELECT "userId" FROM "StudentProfile" WHERE "userId" = ${userId} FOR UPDATE`;
  if (rows.length === 0) throw new GameError(404, "STUDENT_NOT_FOUND");
}

export async function notify(tx: Tx, input: { userId: string; type: "SYSTEM" | "CLASS" | "EXAM" | "ASSIGNMENT" | "GRADE" | "FINANCE" | "MESSAGE" | "ACHIEVEMENT" | "SOCIAL"; titleFa: string; titleEn: string; bodyFa: string; bodyEn: string; link?: string | null }) {
  return tx.notification.create({
    data: { userId: input.userId, type: input.type, titleFa: input.titleFa, titleEn: input.titleEn, bodyFa: input.bodyFa, bodyEn: input.bodyEn, link: input.link || null },
  });
}

async function addCoinsTx(tx: Tx, userId: string, amount: number, reason: string, refKey?: string) {
  if (amount === 0) return;
  if (refKey) {
    const existing = await tx.coinTransaction.findUnique({ where: { refKey } });
    if (existing) return;
  }
  const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId } });
  if (profile.coins + amount < 0) throw new GameError(409, "INSUFFICIENT_COINS");
  await tx.coinTransaction.create({ data: { userId, amount, reason, refKey: refKey ?? null } });
  await tx.studentProfile.update({ where: { userId }, data: { coins: { increment: amount } } });
}

async function addXpTx(tx: Tx, userId: string, amount: number, reason: string, refKey: string | null, config: GamificationConfig) {
  if (amount <= 0) return { awarded: 0, leveledUp: false, level: 0 };
  if (refKey) {
    const existing = await tx.xpTransaction.findUnique({ where: { refKey } });
    if (existing) {
      const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId } });
      return { awarded: 0, leveledUp: false, level: profile.level };
    }
  }
  const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId } });
  const before = profile.level;
  const after = levelFromXp(profile.xp + amount);
  await tx.xpTransaction.create({ data: { userId, amount, reason, refKey: refKey ?? null } });
  await tx.studentProfile.update({ where: { userId }, data: { xp: { increment: amount }, level: after } });
  let leveledUp = false;
  for (let level = before + 1; level <= after; level++) {
    leveledUp = true;
    const bonus = config.coinsPerLevelUp;
    if (bonus > 0) await addCoinsTx(tx, userId, bonus, `Level ${level} reward`, `level:${userId}:${level}`);
    await notify(tx, {
      userId,
      type: "ACHIEVEMENT",
      titleFa: `به سطح ${level} رسیدید!`,
      titleEn: `You reached level ${level}!`,
      bodyFa: "مسیر یادگیری شما یک پله بالاتر رفت.",
      bodyEn: "Your learning journey moved one step higher.",
      link: "/virtual-academy",
    });
  }
  return { awarded: amount, leveledUp, level: after };
}

export async function awardXp(userId: string, amount: number, reason: string, refKey?: string, tx?: Tx) {
  const run = async (client: Tx) => {
    const config = await getGamificationConfig();
    await lockProfile(client, userId);
    return addXpTx(client, userId, amount, reason, refKey ?? null, config);
  };
  return tx ? run(tx) : prisma.$transaction((t) => run(t));
}

export async function awardCoins(userId: string, amount: number, reason: string, refKey?: string, tx?: Tx) {
  const run = async (client: Tx) => {
    await lockProfile(client, userId);
    await addCoinsTx(client, userId, amount, reason, refKey);
    return client.studentProfile.findUniqueOrThrow({ where: { userId }, select: { coins: true } });
  };
  return tx ? run(tx) : prisma.$transaction((t) => run(t));
}

/** Records a real educational event against active missions. Duplicate period progress is prevented by a unique key. */
export async function trackEvent(userId: string, eventType: string, increment = 1, tx?: Tx, source?: string): Promise<void> {
  if (!tx) return prisma.$transaction(async client => { await trackEvent(userId,eventType,increment,client,source); });
  const client = tx;
  await lockProfile(tx,userId);
  const now = new Date();
  const day=periodKeyFor("DAILY",now);
  if (source || eventType === "DAILY_LOGIN") {
    const recorded=await client.studyActivity.createMany({
      data:[{userId,day,kind:eventType,source:source ?? "login"}],skipDuplicates:true,
    });
    if(!recorded.count)return;
  }
  const activeSeason = await client.seasonalEvent.findFirst({ where: { isActive: true, startsAt: { lte: now }, endsAt: { gte: now } }, orderBy: { startsAt: "desc" } });
  const missions = await client.mission.findMany({ where: { isActive: true, eventType } });
  for (const mission of missions) {
    if (mission.startsAt && mission.startsAt > now) continue;
    if (mission.endsAt && mission.endsAt < now) continue;
    const periodKey = periodKeyFor(mission.period, now, activeSeason?.slug ?? "season");
    const existing = await client.missionProgress.findUnique({ where: { userId_missionId_periodKey: { userId, missionId: mission.id, periodKey } } });
    const current = existing?.progress ?? 0;
    const next = Math.min(mission.target, current + increment);
    const completedAt = existing?.completedAt ?? (next >= mission.target ? now : null);
    await client.missionProgress.upsert({
      where: { userId_missionId_periodKey: { userId, missionId: mission.id, periodKey } },
      create: { userId, missionId: mission.id, periodKey, progress: next, target: mission.target, completedAt },
      update: { progress: next, target: mission.target, completedAt },
    });
  }
}

export async function claimMission(userId: string, progressId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfile(tx,userId);
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "MissionProgress" WHERE "id" = ${progressId} FOR UPDATE`;
    if (rows.length === 0) throw new GameError(404, "MISSION_NOT_FOUND");
    const progress = await tx.missionProgress.findUniqueOrThrow({ where: { id: progressId }, include: { mission: true } });
    if (progress.userId !== userId) throw new GameError(403, "FORBIDDEN");
    if (progress.progress < progress.target || !progress.completedAt) throw new GameError(409, "MISSION_NOT_COMPLETE");
    if (progress.claimedAt) throw new GameError(409, "ALREADY_CLAIMED");
    const updated = await tx.missionProgress.updateMany({ where: { id: progress.id, claimedAt: null }, data: { claimedAt: new Date() } });
    if (updated.count !== 1) throw new GameError(409, "ALREADY_CLAIMED");
    const config = await getGamificationConfig();
    const xp = progress.mission.rewardXp;
    const coins = progress.mission.rewardCoins;
    if (xp > 0) await addXpTx(tx, userId, xp, `Mission: ${progress.mission.code}`, `mission:${progress.id}`, config);
    if (coins > 0) await addCoinsTx(tx, userId, coins, `Mission: ${progress.mission.code}`, `mission:${progress.id}`);
    return { xp, coins };
  });
}

/** Evaluates every active achievement condition against real counts and unlocks new ones once. */
export async function evaluateAchievements(userId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfile(tx, userId);
    const config = await getGamificationConfig();
    const [profile, achievements, owned, submissions, claimedMissions, certCount, completedEnrollments, reports, quizAttempts] = await Promise.all([
      tx.studentProfile.findUniqueOrThrow({ where: { userId } }),
      tx.achievement.findMany({ where: { isActive: true } }),
      tx.studentAchievement.findMany({ where: { userId }, select: { achievementId: true } }),
      tx.assignmentSubmission.count({ where: { studentId: userId, status: { not: "RETURNED" } } }),
      tx.missionProgress.count({ where: { userId, claimedAt: { not: null } } }),
      tx.certificate.count({ where: { studentId: userId, status: "VALID" } }),
      tx.enrollment.count({ where: { studentId: userId, status: "COMPLETED" } }),
      tx.reportCard.findMany({ where: { studentId: userId, status: "PUBLISHED" }, select: { overall: true } }),
      tx.examAttempt.findMany({ where: { studentId: userId, status: "GRADED", score: { not: null } }, include: { exam: { select: { passScore: true, kind: true, availableUntil: true, showResults: true } } } }),
    ]);
    const passed = quizAttempts.filter((a) => visiblePass(a)).length;
    const metrics: Record<string, number> = {
      XP_TOTAL: profile.xp,
      LEVEL: profile.level,
      EXAMS_PASSED: Math.max(passed, 0),
      ASSIGNMENTS_SUBMITTED: submissions,
      MISSIONS_COMPLETED: claimedMissions,
      CERTIFICATES: certCount,
      COURSES_COMPLETED: completedEnrollments,
      REPORT_AVG: reports.length ? Math.round(reports.reduce((s, r) => s + r.overall, 0) / reports.length) : 0,
    };
    const have = new Set(owned.map((o) => o.achievementId));
    const unlocked: { code: string; titleFa: string; titleEn: string }[] = [];
    for (const achievement of achievements) {
      if (have.has(achievement.id)) continue;
      const value = metrics[achievement.conditionType] ?? 0;
      if (value < achievement.threshold) continue;
      const created = await tx.studentAchievement.createMany({ data: [{ userId, achievementId: achievement.id }], skipDuplicates: true });
      if (created.count === 0) continue;
      unlocked.push({ code: achievement.code, titleFa: achievement.titleFa, titleEn: achievement.titleEn });
      if (achievement.xpReward > 0) await addXpTx(tx, userId, achievement.xpReward, `Achievement: ${achievement.code}`, `achievement:${userId}:${achievement.code}`, config);
      if (achievement.coinReward > 0) await addCoinsTx(tx, userId, achievement.coinReward, `Achievement: ${achievement.code}`, `achievement:${userId}:${achievement.code}`);
      await notify(tx, {
        userId,
        type: "ACHIEVEMENT",
        titleFa: `دستاورد تازه: ${achievement.titleFa}`,
        titleEn: `New achievement: ${achievement.titleEn}`,
        bodyFa: achievement.descriptionFa,
        bodyEn: achievement.descriptionEn,
        link: "/virtual-academy",
      });
    }
    return unlocked;
  });
}

export async function purchaseItem(userId: string, itemId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfile(tx, userId);
    const item = await tx.gameItem.findUniqueOrThrow({ where: { id: itemId } });
    if (!item.isActive) throw new GameError(409, "ITEM_INACTIVE");
    if (item.priceCoins === null || item.kind === "CHEST") throw new GameError(409, "ITEM_NOT_FOR_SALE");
    const owned = await tx.studentInventory.findUnique({ where: { userId_itemId: { userId, itemId } } });
    if (owned) throw new GameError(409, "ALREADY_OWNED");
    const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId } });
    if (profile.coins < item.priceCoins) throw new GameError(409, "INSUFFICIENT_COINS");
    await addCoinsTx(tx, userId, -item.priceCoins, `Purchase: ${item.slug}`, `purchase:${userId}:${item.id}`);
    await tx.studentInventory.create({ data: { userId, itemId: item.id } });
    return { item, coins: profile.coins - item.priceCoins };
  });
}

export async function equipItem(userId: string, itemId: string | null, slot?: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfile(tx, userId);
    const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId } });
    const equipped = { ...((profile.equipped as Record<string, string>) ?? {}) };
    if (itemId === null) {
      if (!slot) throw new GameError(400, "SLOT_REQUIRED");
      delete equipped[slot];
      await tx.studentProfile.update({ where: { userId }, data: { equipped } });
      return equipped;
    }
    const row = await tx.studentInventory.findUnique({ where: { userId_itemId: { userId, itemId } }, include: { item: true } });
    if (!row) throw new GameError(403, "ITEM_NOT_OWNED");
    if (row.item.kind === "CHEST") throw new GameError(409, "CHEST_CANNOT_EQUIP");
    equipped[row.item.slot] = row.item.slug;
    await tx.studentProfile.update({ where: { userId }, data: { equipped } });
    return equipped;
  });
}

export async function openChest(userId: string, itemId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProfile(tx, userId);
    const row = await tx.studentInventory.findUnique({ where: { userId_itemId: { userId, itemId } }, include: { item: true } });
    if (!row) throw new GameError(403, "CHEST_NOT_OWNED");
    if (row.item.kind !== "CHEST") throw new GameError(409, "NOT_A_CHEST");
    if (row.openedAt) throw new GameError(409, "CHEST_ALREADY_OPENED");
    const marked = await tx.studentInventory.updateMany({ where: { userId, itemId, openedAt: null }, data: { openedAt: new Date() } });
    if (marked.count !== 1) throw new GameError(409, "CHEST_ALREADY_OPENED");
    const config = await getGamificationConfig();
    const roll = randomInt(0, 1000) / 1000;
    let bucket = config.chestRewards[0];
    let acc = 0;
    for (const entry of config.chestRewards) {
      acc += entry.itemChance;
      if (roll <= acc) {
        bucket = entry;
        break;
      }
    }
    let item = null;
    if (randomInt(0, 1000) / 1000 <= bucket.itemChance) {
      const candidates = await tx.gameItem.findMany({ where: { isActive: true, kind: "AVATAR_ITEM", priceCoins: { not: null }, owners: { none: { userId } } } });
      if (candidates.length > 0) {
        item = candidates[randomInt(0, candidates.length - 1)];
        await tx.studentInventory.create({ data: { userId, itemId: item.id } });
      }
    }
    const coins = item ? Math.max(5, Math.floor(bucket.coins / 2)) : bucket.coins;
    await addCoinsTx(tx, userId, coins, `Chest: ${row.item.slug}`, `chest:${userId}:${row.item.id}`);
    return { coins, item: item ? { id: item.id, slug: item.slug, nameFa: item.nameFa, nameEn: item.nameEn, slot: item.slot, rarity: item.rarity } : null };
  });
}

export async function getLeaderboard(currentUserId: string, options: { scope?: "ACADEMY" | "CLASS"; classId?: string; limit?: number } = {}) {
  const config = await getGamificationConfig();
  const scope = options.scope ?? "ACADEMY";
  const classId = scope === "CLASS" ? options.classId : null;
  const disabled = { enabled: false, rows: [], me: null, scope, history: [] };
  if (!config.leaderboardEnabled || (scope === "ACADEMY" && config.leaderboardScope === "CLASS")) return disabled;
  if (scope === "CLASS" && (!classId || !await prisma.enrollment.findFirst({
    where: { studentId: currentUserId, classId, status: "ACTIVE" }, select: { id: true },
  }))) return disabled;

  const limit = options.limit ?? 20;
  // Rank before filtering so a learner outside the top group sees an accurate position.
  const [scores, history] = await Promise.all([
    prisma.$queryRaw<{rank:number; xp:number; level:number; isMe:boolean}[]>`
      WITH ranked AS (
        SELECT (row_number() OVER (ORDER BY p.xp DESC,u."createdAt",u.id))::int AS rank,
               p.xp,p.level,u.id=${currentUserId} AS "isMe"
        FROM "StudentProfile" p JOIN "User" u ON p."userId"=u.id
        WHERE u.status='ACTIVE' AND u.role='STUDENT'
          AND (${classId ?? null}::text IS NULL OR EXISTS (
            SELECT 1 FROM "Enrollment" e WHERE e."studentId"=u.id AND e."classId"=${classId ?? null} AND e.status='ACTIVE'
          ))
      ) SELECT * FROM ranked WHERE rank <= ${limit} OR "isMe" ORDER BY rank`,
    prisma.rankingSnapshot.findMany({
      where: { userId: currentUserId, scope: classId ? "CLASS:"+classId : "ACADEMY" },
      orderBy: { createdAt: "desc" }, take: 7, select: { rank:true, xp:true, createdAt:true },
    }),
  ]);
  return { enabled:true, scope, rows:scores.filter(row => row.rank<=limit), me:scores.find(row => row.isMe) ?? null, history };
}
