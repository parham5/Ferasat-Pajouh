import { prisma } from "@/lib/db";
import { minutesToTime } from "@/lib/format";

/** Iran has used UTC+03:30 without daylight saving since 2022. All academy wall-clock times use it. */
export const TEHRAN_OFFSET_MINUTES = 210;

export type Interval = { startsAt: Date; endsAt: Date };

export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && b.startsAt.getTime() < a.endsAt.getTime();
}

/** Converts a Tehran wall-clock date (YYYY-MM-DD) and minute-of-day into the corresponding UTC instant. */
export function tehranWallTimeToInstant(date: string, minuteOfDay: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) + minuteOfDay * 60000 - TEHRAN_OFFSET_MINUTES * 60000);
}

export function instantToTehran(date: Date): { date: string; weekday: number; minute: number } {
  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MINUTES * 60000);
  return {
    date: shifted.toISOString().slice(0, 10),
    weekday: shifted.getUTCDay(),
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

export function addDaysToDateString(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export function weekdayOfDateString(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export type AvailabilityWindow = { weekday: number; startMinute: number; endMinute: number };

export type ScheduleCandidate = {
  classId: string;
  teacherId: string;
  roomName: string | null;
  startsAt: Date;
  endsAt: Date;
  ignoreSessionId?: string;
  capacity?: number;
  enrolledCount?: number;
};

export type ExistingSession = {
  id: string;
  classId: string;
  teacherId: string;
  roomName: string | null;
  startsAt: Date;
  endsAt: Date;
  status: string;
};

export type Conflict = {
  code: "TEACHER_BUSY" | "ROOM_BUSY" | "CLASS_BUSY" | "TEACHER_UNAVAILABLE" | "CAPACITY_EXCEEDED" | "INVALID_INTERVAL";
  messageFa: string;
  messageEn: string;
  sessionId?: string;
  conflictClassId?: string;
};

/**
 * Pure conflict detector. It returns every conflict so the administrator can see why a slot failed.
 */
export function detectConflicts(
  candidate: Pick<ScheduleCandidate, "classId" | "teacherId" | "roomName" | "startsAt" | "endsAt" | "ignoreSessionId">,
  existing: ExistingSession[],
  availability?: AvailabilityWindow[],
  options: { capacity?: number; enrolledCount?: number; checkAvailability?: boolean; ignoreCapacity?: boolean } = {},
): Conflict[] {
  const conflicts: Conflict[] = [];
  if (candidate.endsAt.getTime() <= candidate.startsAt.getTime()) {
    return [{ code: "INVALID_INTERVAL", messageFa: "زمان پایان باید بعد از شروع باشد.", messageEn: "End time must be after start time." }];
  }
  if (!options.ignoreCapacity && options.capacity !== undefined && options.enrolledCount !== undefined && options.enrolledCount > options.capacity) {
    conflicts.push({ code: "CAPACITY_EXCEEDED", messageFa: "ظرفیت کلاس از ظرفیت اتاق کمتر است.", messageEn: "Class capacity exceeds room capacity." });
  }

  const candidateWall = instantToTehran(candidate.startsAt);
  const candidateEndWall = instantToTehran(candidate.endsAt);
  const endMinute = candidateEndWall.date === candidateWall.date ? candidateEndWall.minute : candidateWall.minute + Math.round((candidate.endsAt.getTime() - candidate.startsAt.getTime()) / 60000);
  if (options.checkAvailability && availability && availability.length > 0) {
    const windows = availability.filter((a) => a.weekday === candidateWall.weekday);
    const fits = windows.some((w) => candidateWall.minute >= w.startMinute && endMinute <= w.endMinute);
    if (!fits) {
      conflicts.push({
        code: "TEACHER_UNAVAILABLE",
        messageFa: `مدرس ${minutesToTime(candidateWall.minute)} تا ${minutesToTime(endMinute)} در دسترس نیست.`,
        messageEn: `The teacher is not available from ${minutesToTime(candidateWall.minute)} to ${minutesToTime(endMinute)}.`,
      });
    }
  }

  for (const session of existing) {
    if (session.status === "CANCELLED") continue;
    if (candidate.ignoreSessionId && session.id === candidate.ignoreSessionId) continue;
    if (!intervalsOverlap(candidate, session)) continue;
    if (session.teacherId === candidate.teacherId) {
      conflicts.push({ code: "TEACHER_BUSY", sessionId: session.id, conflictClassId: session.classId, messageFa: "مدرس در این زمان کلاس دیگری دارد.", messageEn: "The teacher already teaches another class at this time." });
    }
    if (session.classId === candidate.classId) {
      conflicts.push({ code: "CLASS_BUSY", sessionId: session.id, messageFa: "این کلاس در این زمان جلسهٔ دیگری دارد.", messageEn: "This class already has another session at this time." });
    }
    if (candidate.roomName && session.roomName && session.roomName === candidate.roomName && session.classId !== candidate.classId) {
      conflicts.push({ code: "ROOM_BUSY", sessionId: session.id, conflictClassId: session.classId, messageFa: `اتاق «${candidate.roomName}» در این زمان اشغال است.`, messageEn: `Room “${candidate.roomName}” is occupied at this time.` });
    }
  }
  return conflicts;
}

export type Slot = { weekday: number; startMinute: number; durationMinutes: number };

export type AutoScheduleInput = {
  classId: string;
  teacherId: string;
  roomName: string | null;
  startDate: string; // YYYY-MM-DD, Tehran
  sessionCount: number;
  slots: Slot[];
  availability: AvailabilityWindow[];
  existing: ExistingSession[];
  maxWeeks?: number;
};

export type AutoScheduleResult = {
  created: { startsAt: Date; endsAt: Date }[];
  skipped: { date: string; slot: Slot; conflicts: Conflict[] }[];
};

/** Pure automatic scheduler used by both the API and unit tests. */
export function planAutomaticSchedule(input: AutoScheduleInput): AutoScheduleResult {
  const maxWeeks = input.maxWeeks ?? 52;
  const sessions = [...input.existing];
  const created: { startsAt: Date; endsAt: Date }[] = [];
  const skipped: AutoScheduleResult["skipped"] = [];
  const sortedSlots = [...input.slots].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);

  for (let week = 0; week < maxWeeks && created.length < input.sessionCount; week++) {
    for (const slot of sortedSlots) {
      if (created.length >= input.sessionCount) break;
      let date = addDaysToDateString(input.startDate, week * 7);
      const current = weekdayOfDateString(date);
      const shift = (slot.weekday - current + 7) % 7;
      date = addDaysToDateString(date, shift);
      const startsAt = tehranWallTimeToInstant(date, slot.startMinute);
      const endsAt = new Date(startsAt.getTime() + slot.durationMinutes * 60000);
      const candidate = { classId: input.classId, teacherId: input.teacherId, roomName: input.roomName, startsAt, endsAt };
      const conflicts = detectConflicts(candidate, sessions, input.availability, { checkAvailability: true });
      if (conflicts.length > 0) {
        skipped.push({ date, slot, conflicts });
        continue;
      }
      created.push({ startsAt, endsAt });
      sessions.push({ id: `planned-${created.length}`, classId: input.classId, teacherId: input.teacherId, roomName: input.roomName, startsAt, endsAt, status: "SCHEDULED" });
    }
  }
  return { created, skipped };
}

/**
 * Generates and stores sessions for a class. Re-checks conflicts inside the transaction
 * so two concurrent planners cannot double-book the same teacher or room.
 */
export async function autoScheduleClass(input: {
  classId: string;
  startDate: string;
  sessionCount: number;
  slots: Slot[];
  actorId: string;
  replacePlanned?: boolean;
}) {
  if (input.sessionCount < 1 || input.sessionCount > 80) throw new Error("INVALID_SESSION_COUNT");
  if (input.slots.length === 0) throw new Error("SLOTS_REQUIRED");
  return prisma.$transaction(async (tx) => {
    // Serialise scheduling decisions for this teacher with an advisory transaction lock.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.classId}))`;
    const cls = await tx.classGroup.findUniqueOrThrow({ where: { id: input.classId }, include: { classroom: true, course: true } });
    if (input.replacePlanned) await tx.classSession.deleteMany({ where: { classId: cls.id, kind: "REGULAR", status: "SCHEDULED", startsAt: { gte: new Date() } } });
    const availability = await tx.teacherAvailability.findMany({ where: { teacherId: cls.teacherId } });
    const existingRows = await tx.classSession.findMany({
      where: { status: { not: "CANCELLED" }, startsAt: { gte: new Date(Date.now() - 12 * 3600_000) } },
      include: { class: { select: { teacherId: true } } },
    });
    const existing: ExistingSession[] = existingRows.map((row) => ({
      id: row.id,
      classId: row.classId,
      teacherId: row.class.teacherId,
      roomName: row.roomName,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      status: row.status,
    }));
    const plan = planAutomaticSchedule({
      classId: cls.id,
      teacherId: cls.teacherId,
      roomName: cls.classroom?.name ?? null,
      startDate: input.startDate,
      sessionCount: input.sessionCount,
      slots: input.slots,
      availability,
      existing,
    });
    if (plan.created.length > 0) {
      await tx.classSession.createMany({
        data: plan.created.map((session) => ({ classId: cls.id, startsAt: session.startsAt, endsAt: session.endsAt, kind: "REGULAR" as const, roomName: cls.classroom?.name ?? null })),
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        actorRole: "ADMIN",
        action: "ACADEMIC_AUTO_SCHEDULE",
        entityType: "ClassGroup",
        entityId: cls.id,
        metadata: { requested: input.sessionCount, created: plan.created.length, skipped: plan.skipped.length },
      },
    });
    return { ...plan, requested: input.sessionCount, remaining: input.sessionCount - plan.created.length };
  });
}

/** Admin override: creates a session even when conflicts exist, recording the explanation and reason. */
export async function createSessionWithOverride(input: {
  classId: string;
  startsAt: Date;
  endsAt: Date;
  kind?: "REGULAR" | "MAKEUP" | "EXAM" | "PRIVATE";
  roomName?: string | null;
  notes?: string | null;
  actorId: string;
  overrideReason?: string;
  force?: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.classId}))`;
    const cls = await tx.classGroup.findUniqueOrThrow({ where: { id: input.classId }, include: { classroom: true } });
    const existingRows = await tx.classSession.findMany({
      where: { status: { not: "CANCELLED" }, startsAt: { lt: input.endsAt }, endsAt: { gt: input.startsAt } },
      include: { class: { select: { teacherId: true } } },
    });
    const existing: ExistingSession[] = existingRows.map((row) => ({ id: row.id, classId: row.classId, teacherId: row.class.teacherId, roomName: row.roomName, startsAt: row.startsAt, endsAt: row.endsAt, status: row.status }));
    const roomName = input.roomName ?? cls.classroom?.name ?? null;
    const conflicts = detectConflicts(
      { classId: cls.id, teacherId: cls.teacherId, roomName, startsAt: input.startsAt, endsAt: input.endsAt },
      existing,
      await tx.teacherAvailability.findMany({ where: { teacherId: cls.teacherId } }),
      { checkAvailability: true },
    ).filter((c) => c.code !== "CAPACITY_EXCEEDED");
    if (conflicts.length > 0 && !input.force) {
      throw Object.assign(new Error("SCHEDULE_CONFLICT"), { conflicts });
    }
    if (conflicts.length > 0 && (!input.overrideReason || input.overrideReason.trim().length < 5)) {
      throw Object.assign(new Error("OVERRIDE_REASON_REQUIRED"), { conflicts });
    }
    const session = await tx.classSession.create({
      data: { classId: cls.id, startsAt: input.startsAt, endsAt: input.endsAt, kind: input.kind ?? "REGULAR", roomName, notes: input.notes || null },
    });
    if (conflicts.length > 0) {
      await tx.auditLog.create({
        data: { actorId: input.actorId, actorRole: "ADMIN", action: "ACADEMIC_SCHEDULE_OVERRIDE", entityType: "ClassSession", entityId: session.id, metadata: { reason: input.overrideReason, conflicts: conflicts as unknown as object } },
      });
    }
    return { session, conflicts };
  });
}
