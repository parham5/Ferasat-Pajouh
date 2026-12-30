import { describe, expect, it } from "vitest";
import {
  normalizeMobile,
  validateIranMobile,
  validateNationalId,
  registerSchema,
  passwordSchema,
} from "@/lib/validation";

describe("mobile normalization", () => {
  it.each([
    ["09144102354", "09144102354"],
    ["+989144102354", "09144102354"],
    ["00989144102354", "09144102354"],
    ["989144102354", "09144102354"],
    ["9144102354", "09144102354"],
    ["۰۹۱۴۴۱۰۲۳۵۴", "09144102354"],
    ["0914 410 2354", "09144102354"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeMobile(input)).toBe(expected);
  });
});

describe("mobile validation", () => {
  it.each(["09144102354", "+989144102354", "۰۹۱۴۴۱۰۲۳۵۴"])("accepts %s", (v) => {
    expect(validateIranMobile(v)).toBe(true);
  });
  it.each(["0914410235", "08144102354", "abc", ""])("rejects %s", (v) => {
    expect(validateIranMobile(v)).toBe(false);
  });
});

describe("national ID validation", () => {
  it("accepts a valid national id and rejects common patterns", () => {
    // 0037643455 is a commonly cited valid example for the algorithm.
    expect(validateNationalId("0037643452")).toBe(true);
    expect(validateNationalId("1111111111")).toBe(false);
    expect(validateNationalId("12345")).toBe(false);
    expect(validateNationalId("abcdefghij")).toBe(false);
  });
});

describe("password schema", () => {
  it("requires a letter and a digit", async () => {
    await expect(passwordSchema.parseAsync("Abcdef12")).resolves.toBe("Abcdef12");
    await expect(passwordSchema.parseAsync("abcdefgh")).rejects.toThrow();
    await expect(passwordSchema.parseAsync("12345678")).rejects.toThrow();
    await expect(passwordSchema.parseAsync("Abcdefghijklmnopqrstuvwxyz0123456789!@#$")).resolves.toBeDefined();
  });
});

describe("register schema", () => {
  const base = {
    firstName: "MARYAM",
    lastName: "ALAVI",
    mobile: "09144102354",
    nationalId: "0037643452",
    password: "Complex123",
    acceptTerms: true,
  };

  it("normalizes mobile and national id", async () => {
    const data = await registerSchema.parseAsync({ ...base, mobile: "+989144102354", ageGroup: "ADULTS" });
    expect(data.mobile).toBe("09144102354");
    expect(data.nationalId).toBe("0037643452");
    expect(data.locale).toBe("FA");
  });

  it("rejects invalid mobile and national id", async () => {
    await expect(registerSchema.parseAsync({ ...base, mobile: "0123" })).rejects.toThrow();
    await expect(registerSchema.parseAsync({ ...base, nationalId: "1111111111" })).rejects.toThrow();
  });

  it("requires acceptTerms to be exactly true", async () => {
    await expect(registerSchema.parseAsync({ ...base, acceptTerms: false })).rejects.toThrow();
  });
});
