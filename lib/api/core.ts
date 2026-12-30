import { NextResponse, type NextRequest } from "next/server";
import type { Role } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthError, getRequestIp, requireApiUser, type SessionUser } from "@/lib/auth/session";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(code);
  }
}

export type ApiContext = {
  request: NextRequest;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  user: SessionUser | null;
  ip: string;
};

export type AuthedContext = ApiContext & { user: SessionUser };
export type Handler = (ctx: ApiContext) => Promise<unknown> | unknown;

export type RouteDef = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Path segments relative to /api/v1, e.g. "student/attempts/:id/answer" */
  path: string;
  auth?: Role[] | "public" | "optional";
  /** CSRF check applies to non-GET methods; pass false only for none (never used for state changes). */
  handler: Handler;
  /** Optional raw body limit in bytes (default 1 MB for JSON). */
  maxBytes?: number;
};

const routes: RouteDef[] = [];

export function route(method: RouteDef["method"], path: string, opts: Omit<RouteDef, "method" | "path">) {
  routes.push({ method, path, ...opts });
}

export function getRoutes() {
  return routes;
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(status: number, code: string, details?: unknown) {
  return json({ error: code, details: details ?? null }, status);
}

/** Converts Zod validation failures into a stable field map. */
export function parseWith<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new ApiError(400, "VALIDATION_ERROR", fields);
  }
  return result.data;
}

export async function readJson(request: NextRequest, maxBytes = 1_000_000): Promise<unknown> {
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ApiError(413,"BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  if (!size) return {};
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new ApiError(415,"INVALID_JSON");
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON");
  }
}

/**
 * CSRF defence for cookie-authenticated mutations: require a same-origin Origin or Sec-Fetch-Site.
 * Cross-site HTML forms cannot set a matching Origin, and JSON requests additionally require CORS preflight.
 */
export function verifySameOrigin(request: Request) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") throw new ApiError(403, "CSRF_BLOCKED");
  const host = request.headers.get("host");
  const allowInsecureLocal = process.env.NODE_ENV !== "production";
  if (origin) {
    try {
      const url = new URL(origin);
      const appUrl = process.env.APP_URL ? new URL(process.env.APP_URL) : null;
      if (!appUrl && host && url.host === host && url.protocol === new URL(request.url).protocol) return;
      if (appUrl && url.origin === appUrl.origin) return;
      if (allowInsecureLocal && host && url.host === host && ["localhost","127.0.0.1"].includes(url.hostname)) return;
    } catch {
      /* fallthrough */
    }
    throw new ApiError(403, "CSRF_ORIGIN_MISMATCH");
  }
  if (fetchSite === "same-origin") return;
  // Non-browser clients (server-to-server tests) have no Origin; allow only when not cookie-authenticated browser context.
  const cookie = request.headers.get("cookie") || "";
  if (cookie.includes("ferasat_session=")) throw new ApiError(403, "CSRF_ORIGIN_REQUIRED");
}

/** Database-backed fixed-window rate limiter shared across processes. */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  // Prisma DateTime columns are UTC timestamps without a time zone. Avoid
  // implicit conversion of bound timestamptz values by the PostgreSQL session.
  try {
    const rows = await prisma.$queryRaw<{ count: number; resetAt: Date }[]>`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "updatedAt")
      VALUES (${key.slice(0, 200)}, 1,
        (statement_timestamp() AT TIME ZONE 'UTC') + ${windowSeconds} * INTERVAL '1 second',
        statement_timestamp() AT TIME ZONE 'UTC')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitBucket"."resetAt" <= EXCLUDED."updatedAt" THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= EXCLUDED."updatedAt" THEN EXCLUDED."resetAt" ELSE "RateLimitBucket"."resetAt" END,
        "updatedAt" = EXCLUDED."updatedAt"
      RETURNING "count", "resetAt"`;
    const bucket = rows[0];
    if (bucket && bucket.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((new Date(bucket.resetAt).getTime() - Date.now()) / 1000));
      throw new ApiError(429, "RATE_LIMITED", { retryAfter });
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Rate limiter unavailable");
    throw new ApiError(503,"SERVICE_UNAVAILABLE");
  }
}

export async function audit(input: { actorId?: string | null; actorRole?: Role | null; action: string; entityType?: string; entityId?: string; metadata?: unknown; ip?: string }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        metadata: (input.metadata ?? undefined) as object | undefined,
        ip: input.ip ?? null,
      },
    });
  } catch {
    console.error("audit log failed");
  }
}

export function matchRoute(method: string, segments: string[]) {
  for (const def of routes) {
    if (def.method !== method) continue;
    const parts = def.path.split("/").filter(Boolean);
    if (parts.length !== segments.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.startsWith(":")) params[part.slice(1)] = segments[i];
      else if (part !== segments[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { def, params };
  }
  return null;
}

/**
 * Resolves the current user. Public routes still expose the user if present so we can personalise
 * and rate-limit by account. Ownership checks happen in handlers and helper queries.
 */
export async function resolveUser(): Promise<SessionUser | null> {
  try {
    const current = await requireApiUser();
    return current.user;
  } catch (error) {
    if (error instanceof AuthError) return null;
    throw error;
  }
}

export async function dispatch(request: NextRequest, segments: string[]) {
  const method = request.method.toUpperCase() as RouteDef["method"];
  const match = matchRoute(method, segments);
  if (!match) return errorResponse(404, "NOT_FOUND");
  const { def, params } = match;
  const ip = getRequestIp(request);
  try {
    verifySameOrigin(request);
    let user: SessionUser | null = null;
    if (def.auth === "public") {
      user = null;
    } else if (def.auth === "optional") {
      user = await resolveUser();
    } else {
      try {
        const current = await requireApiUser(def.auth);
        user = current.user;
      } catch (error) {
        if (error instanceof AuthError) throw new ApiError(error.status, error.code);
        throw error;
      }
    }
    let body: unknown = {};
    if (method !== "GET" && method !== "DELETE") body = await readJson(request, def.maxBytes ?? 1_000_000);
    return await def.handler({
      request,
      params,
      query: new URL(request.url).searchParams,
      body,
      user,
      ip,
    });
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error.status, error.code, error.details);
    if (error instanceof AuthError) return errorResponse(error.status, error.code);
    const anyError = error as { code?: string; status?: number; message?: string; conflicts?: unknown };
    if (anyError.code === "P2002") return errorResponse(409, "ALREADY_EXISTS");
    if (anyError.code === "P2025") return errorResponse(404, "NOT_FOUND");
    if (anyError.code === "P2003") return errorResponse(409, "RELATED_RECORD_MISSING");
    if (anyError.message === "SCHEDULE_CONFLICT") return errorResponse(409, "SCHEDULE_CONFLICT", anyError.conflicts);
    if (anyError.message === "OVERRIDE_REASON_REQUIRED") return errorResponse(400, "OVERRIDE_REASON_REQUIRED", anyError.conflicts);
    if (["INVALID_SESSION_COUNT", "SLOTS_REQUIRED"].includes(anyError.message ?? "")) return errorResponse(400, anyError.message as string);
    if (error instanceof Error && "status" in error && "code" in error) {
      const known = error as unknown as { status: number; code: string };
      return errorResponse(known.status, known.code);
    }
    console.error("API error", method, def.path);
    return errorResponse(500, "INTERNAL_ERROR");
  }
}
