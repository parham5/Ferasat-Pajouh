import { createHash } from "node:crypto";
import { getSetting } from "@/lib/services/settings";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, hashToken, verifyPassword } from "@/lib/auth/password";
import { clearSessionCookie, createSession, ROLE_HOME, SESSION_COOKIE, setSessionCookie, revokeSessionByToken, revokeAllUserSessions } from "@/lib/auth/session";
import {
  identifierSchema,
  loginSchema,
  normalizeDigits,
  normalizeMobile,
  normalizeNationalId,
  passwordSchema,
  placementAnswersSchema,
  registerSchema,
} from "@/lib/validation";
import { suggestPlacementLevel } from "@/lib/services/placement";
import { trackEvent } from "@/lib/services/gamification";
import { ApiError, audit, json, parseWith, rateLimit, route } from "@/lib/api/core";

const DUMMY_HASH = hashPassword("not-a-real-password-1");

route("POST", "auth/register", {
  auth: "public",
  handler: async ({ request, ip, body }) => {
    await rateLimit(`register:${ip}`, 15, 3600);
    const policy = await getSetting("site.config", { allowRegistration: true });
    if (!policy.allowRegistration) throw new ApiError(403,"REGISTRATION_CLOSED");
    const input = parseWith(registerSchema, body);
    const existing = await prisma.user.findFirst({
      where: { OR: [{ mobile: input.mobile }, ...(input.nationalId ? [{ nationalId: input.nationalId }] : [])] },
      select: { id: true },
    });
    // Registration reveals only whether the identifier is already taken, which the user must know to log in.
    if (existing) throw new ApiError(409, "ACCOUNT_ALREADY_EXISTS");
    const birthDate = input.birthDate ? new Date(input.birthDate) : null;
    if (birthDate && Number.isNaN(birthDate.getTime())) throw new ApiError(400, "VALIDATION_ERROR", { birthDate: "INVALID_DATE" });
    const starterItems = await prisma.gameItem.findMany({ where: { slug: { in: ["theme-ivory", "hair-classic", "outfit-basic", "chest-welcome"] } } });
    const user = await prisma.user.create({
      data: {
        role: "STUDENT",
        status: "ACTIVE",
        firstName: input.firstName,
        lastName: input.lastName,
        mobile: input.mobile,
        nationalId: input.nationalId,
        birthDate,
        passwordHash: hashPassword(input.password),
        locale: input.locale,
        student: {
          create: {
            ageGroup: input.ageGroup ?? "ADULTS",
            coins: 20,
            xp: 0,
            level: 1,
            equipped: Object.fromEntries(starterItems.filter((i) => i.kind !== "CHEST" && i.slug !== "theme-ivory").map((i) => [i.slot, i.slug])),
          },
        },
        inventory: { create: starterItems.map((item) => ({ itemId: item.id })) },
      },
      select: { id: true, role: true, locale: true, firstName: true, lastName: true },
    });
    const session = await createSession(user.id, { ip, userAgent: request.headers.get("user-agent") });
    await audit({ actorId: user.id, actorRole: user.role, action: "AUTH_REGISTER", entityType: "User", entityId: user.id, ip });
    const response = json({ user: { id: user.id, role: user.role, firstName: user.firstName, lastName: user.lastName, locale: user.locale }, redirectTo: ROLE_HOME[user.role] }, 201);
    setSessionCookie(response, session.token, session.expiresAt);
    return response;
  },
});

route("POST", "auth/login", {
  auth: "public",
  handler: async ({ request, ip, body }) => {
    const input = parseWith(loginSchema, body);
    const identifier = parseWith(identifierSchema,input.identifier);
    await rateLimit(`login:${ip}`, 30, 900);
    const identity = createHash("sha256").update(normalizeMobile(identifier)).digest("hex");
    await rateLimit(`login:id:${identity}`, 10, 900);
    const looksMobile = /^(\+?98|0)?9\d{9}$/.test(identifier.replace(/\s/g, ""));
    const mobile = looksMobile ? normalizeMobile(identifier) : identifier;
    const nationalId = normalizeNationalId(identifier);
    const user = await prisma.user.findFirst({ where: { OR: [{ mobile }, { nationalId }, { mobile: identifier }, { nationalId: identifier }] } });
    if (!user) {
      verifyPassword(input.password, DUMMY_HASH);
      throw new ApiError(401, "INVALID_CREDENTIALS");
    }
    if (!verifyPassword(input.password, user.passwordHash)) throw new ApiError(401, "INVALID_CREDENTIALS");
    if (user.status === "SUSPENDED") throw new ApiError(403, "ACCOUNT_SUSPENDED");
    if (user.status === "PENDING") throw new ApiError(403, "ACCOUNT_PENDING");
    const session = await createSession(user.id, { ip, userAgent: request.headers.get("user-agent") });
    if (user.role === "STUDENT") {
      try {
        await trackEvent(user.id, "DAILY_LOGIN", 1);
      } catch {
        console.error("login mission tracking failed");
      }
    }
    await audit({ actorId: user.id, actorRole: user.role, action: "AUTH_LOGIN", entityType: "User", entityId: user.id, ip });
    const response = json({
      user: { id: user.id, role: user.role, firstName: user.firstName, lastName: user.lastName, locale: user.locale },
      redirectTo: ROLE_HOME[user.role],
    });
    setSessionCookie(response, session.token, session.expiresAt);
    return response;
  },
});

route("POST", "auth/logout", {
  auth: "optional",
  handler: async ({ request, user, ip }) => {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (token) await revokeSessionByToken(token);
    if (user) await audit({ actorId: user.id, actorRole: user.role, action: "AUTH_LOGOUT", entityType: "User", entityId: user.id, ip });
    const response = json({ ok: true });
    clearSessionCookie(response);
    return response;
  },
});

route("GET", "auth/me", {
  auth: "optional",
  handler: async ({ user }) => {
    if (!user) return json({ user: null });
    const student = user.role === "STUDENT" ? await prisma.studentProfile.findUnique({ where: { userId: user.id } }) : null;
    return json({ user, student: student ? { xp: student.xp, coins: student.coins, level: student.level, equipped: student.equipped, onboardingDone: student.onboardingDone, ageGroup: student.ageGroup } : null });
  },
});

route("POST", "auth/change-password", {
  auth: ["STUDENT", "TEACHER", "ADMIN"],
  handler: async ({ body, user, ip }) => {
    const input = parseWith(z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }), body);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user!.id } });
    if (!verifyPassword(input.currentPassword, row.passwordHash)) throw new ApiError(400, "CURRENT_PASSWORD_INCORRECT");
    await prisma.user.update({ where: { id: user!.id }, data: { passwordHash: hashPassword(input.newPassword) } });
    const current = await prisma.session.findFirst({ where: { userId: user!.id, revokedAt: null }, orderBy: { createdAt: "desc" } });
    await revokeAllUserSessions(user!.id, current?.id);
    await audit({ actorId: user!.id, actorRole: user!.role, action: "AUTH_PASSWORD_CHANGED", entityType: "User", entityId: user!.id, ip });
    return json({ ok: true });
  },
});

route("GET", "auth/sessions", {
  auth: ["STUDENT", "TEACHER", "ADMIN"],
  handler: async ({ user }) => {
    const rows = await prisma.session.findMany({ where: { userId: user!.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
    return json({ sessions: rows.map((s) => ({ id: s.id, ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt, expiresAt: s.expiresAt })) });
  },
});

route("POST", "auth/sessions/revoke", {
  auth: ["STUDENT", "TEACHER", "ADMIN"],
  handler: async ({ user, body }) => {
    const { id } = parseWith(z.object({ id: z.string().min(1).max(60) }), body);
    const target = await prisma.session.findUnique({ where: { id } });
    if (!target) throw new ApiError(404, "SESSION_NOT_FOUND");
    if (target.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    await prisma.session.update({ where: { id }, data: { revokedAt: new Date() } });
    return json({ ok: true });
  },
});

route("POST", "auth/recovery/request", {
  auth: "public",
  handler: async ({ body, ip }) => {
    const input = parseWith(z.object({ identifier: z.string().trim().min(3).max(40) }), body);
    await rateLimit(`recovery:${ip}`, 10, 3600);
    const identifier = parseWith(identifierSchema,input.identifier);
    const looksMobile = /^(\+?98|0)?9\d{9}$/.test(identifier.replace(/\s/g, ""));
    const mobile = looksMobile ? normalizeMobile(identifier) : identifier;
    const nationalId = normalizeNationalId(identifier);
    const user = await prisma.user.findFirst({ where: { OR: [{ mobile }, { nationalId }, { mobile: identifier }, { nationalId: identifier }] } });
    if (user) {
      const recent = await prisma.passwordRecoveryRequest.findFirst({ where: { userId: user.id, status: "PENDING", createdAt: { gt: new Date(Date.now() - 10 * 60000) } } });
      if (!recent) {
        await prisma.passwordRecoveryRequest.create({ data: { userId: user.id, identifier: mobile || identifier } });
        await audit({ actorId: user.id, actorRole: user.role, action: "AUTH_RECOVERY_REQUESTED", entityType: "PasswordRecoveryRequest", entityId: user.id, ip });
      }
    }
    // Always the same answer so the endpoint cannot be used to discover registered accounts.
    return json({ ok: true, message: "RECOVERY_REQUEST_RECEIVED" });
  },
});

route("POST", "auth/recovery/complete", {
  auth: "public",
  handler: async ({ body, ip }) => {
    const input = parseWith(z.object({ token: z.string().trim().min(10).max(200), newPassword: passwordSchema }), body);
    await rateLimit(`recovery-complete:${ip}`, 15, 900);
    const request = await prisma.passwordRecoveryRequest.findUnique({ where: { tokenHash: hashToken(input.token) } });
    if (request?.status !== "APPROVED" || !request.expiresAt || request.expiresAt < new Date()) throw new ApiError(400, "RECOVERY_TOKEN_INVALID");
    const passwordHash = hashPassword(input.newPassword);
    await prisma.$transaction(async tx => {
      const claimed = await tx.passwordRecoveryRequest.updateMany({
        where: { id: request.id, status: "APPROVED", tokenHash: request.tokenHash, expiresAt: { gt: new Date() } },
        data: { status: "USED", usedAt: new Date(), tokenHash: null }
      });
      if (claimed.count !== 1) throw new ApiError(400, "RECOVERY_TOKEN_INVALID");
      await tx.user.update({ where: { id: request.userId }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId: request.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    });
    await audit({ actorId: request.userId, action: "AUTH_RECOVERY_COMPLETED", entityType: "PasswordRecoveryRequest", entityId: request.id, ip });
    return json({ ok: true });
  },
});

route("POST", "public/placement-self", {
  auth: "optional",
  handler: async ({ body, ip, user }) => {
    await rateLimit(`placement-self:${ip}`, 40, 3600);
    const input = parseWith(placementAnswersSchema, body);
    const result = suggestPlacementLevel(input.answers);
    let stored = false;
    if (user?.role === "STUDENT") {
      await prisma.placementResult.create({
        data: { userId: user.id, languageCode: input.languageCode, levelCode: result.level, score: result.score, answers: input.answers, source: "SELF_ASSESSMENT", status: "SUGGESTED" },
      });
      stored = true;
    } else if (input.leadName && input.leadMobile) {
      await prisma.placementResult.create({
        data: { leadName: input.leadName.slice(0, 100), leadMobile: normalizeMobile(input.leadMobile), languageCode: input.languageCode, levelCode: result.level, score: result.score, answers: input.answers, source: "SELF_ASSESSMENT", status: "SUGGESTED" },
      });
      stored = true;
    }
    return json({ level: result.level, score: result.score, stored, note: "SUGGESTED_LEVEL_REQUIRES_ACADEMY_CONFIRMATION" });
  },
});

route("GET", "public/certificates/:code", {
  auth: "public",
  handler: async ({ params, ip }) => {
    await rateLimit(`verify:${ip}`, 60, 600);
    const code = params.code.trim().toUpperCase();
    const cert = await prisma.certificate.findUnique({
      where: { verificationCode: code },
      include: { student: { select: { firstName: true, lastName: true } } },
    });
    if (!cert) throw new ApiError(404, "CERTIFICATE_NOT_FOUND");
    return json({
      certificate: {
        certificateNumber: cert.certificateNumber,
        verificationCode: cert.verificationCode,
        titleFa: cert.titleFa,
        titleEn: cert.titleEn,
        languageCode: cert.languageCode,
        levelCode: cert.levelCode,
        courseTitleFa: cert.courseTitleFa,
        courseTitleEn: cert.courseTitleEn,
        issueDate: cert.issueDate,
        status: cert.status,
        version: cert.version,
        holder: `${cert.student.firstName} ${cert.student.lastName.slice(0, 1)}.`,
      },
    });
  },
});

route("POST", "public/placement-self/confirm", {
  auth: ["ADMIN"],
  handler: async ({user,body,ip}) => {
    const { id, levelCode } = parseWith(z.object({id:z.string().min(1),levelCode:z.enum(["A1","A2","B1","B2","C1","C2"])}),body);
    const placement = await prisma.placementResult.update({where:{id},data:{levelCode,status:"CONFIRMED",confirmedBy:user!.id}});
    await audit({actorId:user!.id,actorRole:"ADMIN",action:"PLACEMENT_CONFIRMED",entityType:"PlacementResult",entityId:id,ip});
    return json({ok:true,placement});
  }
});

/** Utility for recovery: exported for tests. */
export const __test = { normalizeDigits, hashToken };
