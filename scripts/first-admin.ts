import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { hashPassword } from "../lib/auth/password";
import { normalizeMobile, passwordSchema, validateIranMobile } from "../lib/validation";

// Operator-only. Never accept credentials in argv or expose this as an HTTP route.
const input = z.object({
  FIRST_ADMIN_FIRST_NAME: z.string().trim().min(1).max(80),
  FIRST_ADMIN_LAST_NAME: z.string().trim().min(1).max(80),
  FIRST_ADMIN_MOBILE: z.string().refine(validateIranMobile).transform(normalizeMobile),
  FIRST_ADMIN_PASSWORD: passwordSchema.refine((value) => value.length >= 16),
  CONFIRM_ADMIN_DB: z.string().min(1),
  DATABASE_URL: z.string().url(),
}).safeParse(process.env);

async function provision() {
  if (!input.success) throw new Error("CONFIG");
  const env = input.data;
  if (new URL(env.DATABASE_URL).pathname !== "/" + env.CONFIRM_ADMIN_DB) throw new Error("TARGET");
  const passwordHash = hashPassword(env.FIRST_ADMIN_PASSWORD);
  const db = new PrismaClient({ log: [] });
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE`;
      if (await tx.user.count({ where: { role: "ADMIN" } })) throw new Error("EXISTS");
      const admin = await tx.user.create({
        data: {
          role: "ADMIN", firstName: env.FIRST_ADMIN_FIRST_NAME, lastName: env.FIRST_ADMIN_LAST_NAME,
          mobile: env.FIRST_ADMIN_MOBILE, passwordHash,
        },
        select: { id: true },
      });
      await tx.auditLog.create({ data: { action: "FIRST_ADMIN_CREATED", entityType: "User", entityId: admin.id } });
    });
    console.log("First administrator created.");
  } finally {
    await db.$disconnect();
  }
}

provision().catch((error) => {
  console.error(error instanceof Error && error.message === "EXISTS"
    ? "Administrator already exists. No changes made."
    : "Provisioning failed. Check the target, operator inputs, permissions and migrations.");
  process.exitCode = 1;
});
