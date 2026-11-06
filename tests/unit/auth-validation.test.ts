import { describe, it, expect } from "vitest";
import {
  normalizeEmail,
  normalizeUsername,
  cleanDisplayName,
  validatePassword,
  registerInputSchema,
  loginInputSchema,
  forgotInputSchema,
  resetInputSchema,
} from "@/server/auth/validation";
import { HOSTILE_STRINGS } from "../fixtures/hostile-strings";

describe("Auth Validation Unit Tests (Section 6 & 6A)", () => {
  describe("normalizeEmail", () => {
    it("converts uppercase to lowercase and trims whitespace", () => {
      expect(normalizeEmail("  USER@Example.COM  ")).toBe("user@example.com");
    });

    it("applies NFKC normalization to email", () => {
      // Fullwidth letters in email domain
      expect(normalizeEmail("test@ＥXAMPLE.com")).toBe("test@example.com");
    });
  });

  describe("normalizeUsername", () => {
    it("converts fullwidth letters to standard ASCII (Section 6A)", () => {
      expect(normalizeUsername(HOSTILE_STRINGS.fullwidthLetters)).toBe("admin");
    });

    it("lowercases and trims", () => {
      expect(normalizeUsername("  DevUser_42  ")).toBe("devuser_42");
    });
  });

  describe("cleanDisplayName", () => {
    it("trims and collapses runs of whitespace to a single space", () => {
      expect(cleanDisplayName("  John    Fitzgerald   Kennedy  ")).toBe("John Fitzgerald Kennedy");
    });

    it("rejects NUL characters", () => {
      expect(() => cleanDisplayName(HOSTILE_STRINGS.nulCharacter)).toThrow(/NUL/i);
    });

    it("rejects control characters (U+0000 to U+001F, U+007F to U+009F)", () => {
      expect(() => cleanDisplayName("User\u001Fname")).toThrow(/control/i);
      expect(() => cleanDisplayName("User\u0085name")).toThrow(/control/i);
    });

    it("rejects bidirectional override characters (U+202A to U+202E, U+2066 to U+2069)", () => {
      expect(() => cleanDisplayName(HOSTILE_STRINGS.rtlOverride)).toThrow(/override/i);
    });

    it("enforces length between 2 and 64 characters", () => {
      expect(() => cleanDisplayName("a")).toThrow(/between 2 and 64/i);
      expect(() => cleanDisplayName("a".repeat(65))).toThrow(/between 2 and 64/i);
      expect(cleanDisplayName("ab")).toBe("ab");
      expect(cleanDisplayName("a".repeat(64))).toBe("a".repeat(64));
    });
  });

  describe("validatePassword", () => {
    it("accepts valid passwords between 8 and 72 bytes with letter and digit", () => {
      expect(validatePassword("password123").valid).toBe(true);
      expect(validatePassword("SecureP@ssw0rd!").valid).toBe(true);
    });

    it("does not trim: leading and trailing spaces count toward length and are preserved", () => {
      const pwd = "  pass1  ";
      expect(validatePassword(pwd).valid).toBe(true);
      expect(Buffer.byteLength(pwd, "utf8")).toBe(9);
    });

    it("rejects passwords shorter than 8 bytes", () => {
      expect(validatePassword("p1").valid).toBe(false);
      expect(validatePassword("1234567").valid).toBe(false);
    });

    it("accepts exactly 72 bytes, rejects 76 bytes (Section 6A)", () => {
      const valid72 = "🚀".repeat(17) + "A1!!";
      expect(Buffer.byteLength(valid72, "utf8")).toBe(72);
      expect(validatePassword(valid72).valid).toBe(true);

      const invalid76 = "🚀".repeat(18) + "A1!!";
      expect(Buffer.byteLength(invalid76, "utf8")).toBe(76);
      expect(validatePassword(invalid76).valid).toBe(false);
    });

    it("rejects password without letter or without digit", () => {
      expect(validatePassword("123456789").valid).toBe(false);
      expect(validatePassword("abcdefghij").valid).toBe(false);
    });

    it("rejects NUL character", () => {
      expect(validatePassword("pass\0word123").valid).toBe(false);
    });
  });

  describe("Zod input schemas", () => {
    it("validates registration schema", () => {
      const valid = registerInputSchema.safeParse({
        email: "user@example.com",
        displayName: "Ada Lovelace",
        username: "adalovelace",
        password: "Password123!",
      });
      expect(valid.success).toBe(true);
    });

    it("validates login schema and rejects > 254 length or NUL", () => {
      expect(loginInputSchema.safeParse({ identifier: "user@example.com", password: "pwd" }).success).toBe(true);
      expect(loginInputSchema.safeParse({ identifier: "a".repeat(255), password: "pwd" }).success).toBe(false);
      expect(loginInputSchema.safeParse({ identifier: "user\0name", password: "pwd" }).success).toBe(false);
    });

    it("validates forgot password schema", () => {
      expect(forgotInputSchema.safeParse({ email: "user@example.com" }).success).toBe(true);
      expect(forgotInputSchema.safeParse({ email: "invalid-email" }).success).toBe(false);
    });

    it("validates reset password schema with 6-digit code", () => {
      expect(
        resetInputSchema.safeParse({
          email: "user@example.com",
          code: "123456",
          newPassword: "NewPassword123!",
        }).success
      ).toBe(true);

      expect(
        resetInputSchema.safeParse({
          email: "user@example.com",
          code: "12345", // only 5 digits
          newPassword: "NewPassword123!",
        }).success
      ).toBe(false);
    });
  });
});
