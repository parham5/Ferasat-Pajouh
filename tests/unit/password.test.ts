import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("password hashing", () => {
  it("verifies a correct password and rejects a wrong one", async () => {
    const stored = hashPassword("Complex123");
    expect(stored).toMatch(/^scrypt\$\d+\$\d+\$\d+\$/);
    expect(verifyPassword("Complex123", stored)).toBe(true);
    expect(verifyPassword("Wrong123", stored)).toBe(false);
    expect(verifyPassword("Complex123", "garbage")).toBe(false);
  });

  it("normalizes Unicode before hashing so canonically equal passwords match", async () => {
    const a = hashPassword("café");
    const b = hashPassword("cafe\u0301");
    expect(verifyPassword("café", a)).toBe(true);
    expect(verifyPassword("cafe\u0301", b)).toBe(true);
    expect(verifyPassword("café", b)).toBe(true);
  });

  it("rejects empty passwords", async () => {
    const stored = hashPassword("Complex123");
    expect(verifyPassword("", stored)).toBe(false);
  });
});
