import { prisma } from "@/lib/db";
import { contactSchema, consultationSchema, normalizeMobile, placementAppointmentSchema } from "@/lib/validation";
import { json, route, ApiError, parseWith, rateLimit, audit } from "@/lib/api/core";
import { getContactSettings } from "@/lib/services/settings";
import { shrink } from "@/lib/content/editorial";

// Public content read endpoints. Editorial pages are code-based; academy data comes from the database.

route("GET", "public/bootstrap", {
  auth: "public",
  handler: async () => {
    const [contact, languages, levels, courses, terms, announcements] = await Promise.all([
      getContactSettings(),
      prisma.language.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
      prisma.level.findMany({ orderBy: { order: "asc" } }),
      prisma.course.findMany({ where: { isPublished: true }, select: { slug: true, languageCode: true, levelCode: true, ageGroup: true, format: true, titleFa: true, titleEn: true, summaryFa: true, summaryEn: true, durationSessions: true, tuitionRial: true } }),
      prisma.academicTerm.findMany({ where: { isActive: true }, select: { id: true, nameFa: true, nameEn: true, startDate: true, endDate: true } }),
      prisma.announcement.findMany({ where: { isPublished: true, audience: "ALL" }, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], take: 10 }),
    ]);
    return json({ contact: { phone: contact.phone, email: contact.email, addressFa: contact.addressFa, addressEn: contact.addressEn, hoursFa: contact.hoursFa, hoursEn: contact.hoursEn }, languages, levels, courses, terms, announcements });
  },
});

route("GET", "public/courses", {
  auth: "public",
  handler: async ({ query }) => {
    const where: Record<string, unknown> = { isPublished: true };
    const language = query.get("language");
    const level = query.get("level");
    const age = query.get("age");
    const format = query.get("format");
    if (language) where.languageCode = language;
    if (level) where.levelCode = level;
    if (age) where.ageGroup = age;
    if (format) where.format = format;
    const courses = await prisma.course.findMany({
      where,
      include: { language: true, level: true, prerequisites: { include: { required: true } }, _count: { select: { classes: { where: { status: { in: ["PLANNED", "ACTIVE"] } } } } } },
      orderBy: [{ languageCode: "asc" }, { level: { order: "asc" } }, { ageGroup: "asc" }, { format: "asc" }],
    });
    return json({ courses });
  },
});

route("GET", "public/articles", {
  auth: "public",
  handler: async () => json({ articles: shrink() }),
});

route("GET", "public/health", {
  auth: "public",
  handler: async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return json({ ok: true, database: "up", time: new Date().toISOString() });
    } catch {
      throw new ApiError(503, "DATABASE_DOWN");
    }
  },
});

// ---------- Public forms ----------

route("POST", "public/consultation", {
  auth: "public",
  handler: async ({ body, ip }) => {
    await rateLimit(`consult:${ip}`, 12, 3600);
    const input = parseWith(consultationSchema, body);
    const row = await prisma.consultationRequest.create({
      data: {
        fullName: input.fullName,
        mobile: normalizeMobile(input.mobile),
        languageCode: input.languageCode || null,
        ageGroup: input.ageGroup || null,
        message: input.message,
      },
    });
    await audit({ action: "PUBLIC_CONSULTATION_CREATED", entityType: "ConsultationRequest", entityId: row.id, ip });
    return json({ ok: true, id: row.id }, 201);
  },
});

route("POST", "public/contact", {
  auth: "public",
  handler: async ({ body, ip }) => {
    await rateLimit(`contact:${ip}`, 12, 3600);
    const input = parseWith(contactSchema, body);
    const row = await prisma.contactMessage.create({
      data: { fullName: input.fullName, mobile: input.mobile ? normalizeMobile(input.mobile) : null, email: input.email || null, subject: input.subject, message: input.message },
    });
    await audit({ action: "PUBLIC_CONTACT_CREATED", entityType: "ContactMessage", entityId: row.id, ip });
    return json({ ok: true, id: row.id }, 201);
  },
});

route("POST", "public/placement-appointment", {
  auth: "public",
  handler: async ({ body, ip }) => {
    await rateLimit(`placement-appt:${ip}`, 12, 3600);
    const input = parseWith(placementAppointmentSchema, body);
    const preferred = input.preferredDate ? new Date(input.preferredDate) : null;
    const row = await prisma.placementAppointment.create({
      data: {
        fullName: input.fullName,
        mobile: normalizeMobile(input.mobile),
        languageCode: input.languageCode,
        ageGroup: input.ageGroup || null,
        preferredDate: preferred && !Number.isNaN(preferred.getTime()) ? preferred : null,
        note: input.note || null,
      },
    });
    await audit({ action: "PUBLIC_PLACEMENT_APPOINTMENT_CREATED", entityType: "PlacementAppointment", entityId: row.id, ip });
    return json({ ok: true, id: row.id }, 201);
  },
});
