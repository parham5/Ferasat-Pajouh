import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import type { Role, User } from "@prisma/client";
import { prisma } from "@/lib/db";

export const SESSION_COOKIE = "ferasat_session";
export const SESSION_DAYS = 7;

export type SessionUser = Pick<
  User,
  "id" | "role" | "status" | "firstName" | "lastName" | "mobile" | "nationalId" | "email" | "locale" | "theme" | "notifyInApp" | "notifyPush"
>;

export const hashSessionToken = (token: string) => createHash("sha256").update(token).digest("hex");

function expiry() {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

/** Creates a database-backed session and returns the opaque cookie token. */
export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null } = {}) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = expiry();
  await prisma.session.create({
    data: { userId, tokenHash: hashSessionToken(token), expiresAt, ip: meta.ip?.slice(0, 100), userAgent: meta.userAgent?.slice(0, 300) },
  });
  return { token, expiresAt };
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.FERASAT_ALLOW_INSECURE_COOKIES !== "1",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.FERASAT_ALLOW_INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: 0,
  });
}

/** Reads the current user from the session cookie. Server components and route handlers use this. */
export async function getCurrentSession(): Promise<{ user: SessionUser; sessionId: string } | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return sessionFromToken(token);
}

export async function sessionFromToken(token: string) {
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: { select: { id: true, role: true, status: true, firstName: true, lastName: true, mobile: true, nationalId: true, email: true, locale: true, theme: true, notifyInApp: true, notifyPush: true } } },
  });
  if (!session) return null;
  if (session.revokedAt || session.expiresAt.getTime() <= Date.now() || session.user.status !== "ACTIVE") return null;
  return { user: session.user, sessionId: session.id };
}

export async function revokeSessionByToken(token: string) {
  await prisma.session.updateMany({ where: { tokenHash: hashSessionToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllUserSessions(userId: string, exceptSessionId?: string) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date() },
  });
}

export const ROLE_HOME: Record<Role, string> = {
  STUDENT: "/student",
  TEACHER: "/teacher",
  ADMIN: "/admin",
};

export function localePath(locale: "FA" | "EN" | "fa" | "en", path = "") {
  const isEn = locale === "EN" || locale === "en";
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (isEn) return clean === "/" ? "/en" : `/en${clean}`;
  return clean === "/" ? "/" : clean;
}

/** Reads a session in route handlers, optionally requiring a role. */
export async function requireApiUser(roles?: Role[]) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const current = token ? await sessionFromToken(token) : null;
  if (!current) throw new AuthError(401, "UNAUTHENTICATED");
  if (roles && !roles.includes(current.user.role)) throw new AuthError(403, "FORBIDDEN");
  return current;
}

export class AuthError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export function getRequestIp(request: NextRequest | Request) {
  if (process.env.TRUST_PROXY !== "1") return "local";
  const headers = request.headers;
  return (headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "127.0.0.1").slice(0, 80);
}
