import { z } from "zod";

/** Converts Persian/Arabic digits to ASCII and removes separators. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\-()]/g, "");
}

export function normalizeMobile(value: string): string {
  let digits = normalizeDigits(value);
  if (digits.startsWith("+98")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("0098")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("98") && digits.length === 12) digits = "0" + digits.slice(2);
  else if (digits.startsWith("9") && digits.length === 10) digits = "0" + digits;
  return digits;
}

export function normalizeNationalId(value: string): string {
  return normalizeDigits(value);
}

export function validateIranMobile(value: string): boolean {
  return /^09\d{9}$/.test(normalizeMobile(value));
}

export function validateNationalId(value: string): boolean {
  const id = normalizeNationalId(value);
  if (!/^\d{10}$/.test(id)) return false;
  if (/^(\d)\1{9}$/.test(id)) return false;
  const check = Number(id[9]);
  const sum = id
    .slice(0, 9)
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  return sum % 11 < 2 ? check === (sum % 11) : check === 11 - (sum % 11);
}

export const passwordSchema = z
  .string()
  .min(8, "PASSWORD_TOO_SHORT")
  .max(128, "PASSWORD_TOO_LONG")
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "PASSWORD_NEEDS_LETTER_AND_DIGIT");

export const identifierSchema = z
  .string()
  .trim()
  .min(4)
  .max(30)
  .transform((value) => value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().min(1).max(60),
    mobile: z.string().trim().min(4).max(20),
    nationalId: z.string().trim().min(4).max(20).optional().or(z.literal("")),
    birthDate: z.string().optional().or(z.literal("")),
    password: passwordSchema,
    ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional(),
    locale: z.enum(["FA", "EN"]).default("FA"),
    acceptTerms: z.literal(true),
  })
  .superRefine((data, ctx) => {
    if (!validateIranMobile(data.mobile)) {
      ctx.addIssue({ code: "custom", path: ["mobile"], message: "INVALID_MOBILE" });
    }
    if (data.nationalId && !validateNationalId(data.nationalId)) {
      ctx.addIssue({ code: "custom", path: ["nationalId"], message: "INVALID_NATIONAL_ID" });
    }
  })
  .transform((data) => ({
    ...data,
    mobile: normalizeMobile(data.mobile),
    nationalId: data.nationalId ? normalizeNationalId(data.nationalId) : null,
  }));

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(40),
  password: z.string().min(1).max(128),
});

export const consultationSchema = z.object({
  fullName: z.string().trim().min(2, "NAME_REQUIRED").max(100),
  mobile: z.string().trim().min(4).max(20).refine(validateIranMobile, "INVALID_MOBILE"),
  languageCode: z.enum(["en", "tr"]).optional().or(z.literal("")),
  ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional().or(z.literal("")),
  message: z.string().trim().min(5, "MESSAGE_REQUIRED").max(2000),
});

export const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  mobile: z.string().trim().max(20).optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  subject: z.string().trim().min(2).max(150),
  message: z.string().trim().min(5).max(3000),
});

export const placementAppointmentSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  mobile: z.string().trim().min(4).max(20).refine(validateIranMobile, "INVALID_MOBILE"),
  languageCode: z.enum(["en", "tr"]),
  ageGroup: z.enum(["CHILDREN", "TEENAGERS", "ADULTS"]).optional().or(z.literal("")),
  preferredDate: z.string().optional().or(z.literal("")),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const placementAnswersSchema = z.object({
  languageCode: z.enum(["en", "tr", "fa"]),
  answers: z.record(z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]), z.boolean()),
  leadName: z.string().trim().max(100).optional().or(z.literal("")),
  leadMobile: z.string().trim().max(20).optional().or(z.literal("")),
});

export const phoneSchema = z.string().trim().max(20).optional().or(z.literal(""));

export const moneySchema = z.number().int().min(0).max(2_000_000_000);

export const pagingSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional().default(""),
  status: z.string().trim().max(40).optional().default(""),
  sort: z.string().trim().max(40).optional().default(""),
});

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
