import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

test("login throttle has a 15-minute window and resets after expiry", async ({ request, baseURL }) => {
  const ip = "192.0.2.31";
  const key = "login:" + ip;
  const db = new PrismaClient();
  const login = () => request.post("/api/v1/auth/login", {
    headers: { origin: baseURL!, "x-forwarded-for": ip },
    data: { identifier: "09149999888", password: "InvalidExample123" },
  });
  try {
    expect((await login()).status()).toBe(401);
    const bucket = await db.rateLimitBucket.findUniqueOrThrow({ where: { key } });
    expect(bucket.resetAt.getTime() - bucket.updatedAt.getTime()).toBe(900000);
    await db.rateLimitBucket.update({ where: { key }, data: { count: 29 } });
    expect((await login()).status()).toBe(401);
    const rejected = await login();
    expect(rejected.status()).toBe(429);
    const { details } = await rejected.json();
    expect(details.retryAfter).toBeGreaterThan(0);
    expect(details.retryAfter).toBeLessThanOrEqual(900);
    await db.rateLimitBucket.update({ where: { key }, data: { resetAt: new Date(0) } });
    expect((await login()).status()).toBe(401);
    expect((await db.rateLimitBucket.findUniqueOrThrow({ where: { key } })).count).toBe(1);
  } finally {
    await db.$disconnect();
  }
});
