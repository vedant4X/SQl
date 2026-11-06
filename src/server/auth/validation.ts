import { z } from "zod";

/**
 * Normalizes email according to Section 6A:
 * NFKC normalize, trim, lowercase, max 254 characters.
 */
export function normalizeEmail(email: string): string {
  return email.normalize("NFKC").trim().toLowerCase();
}

/**
 * Normalizes username according to Section 6A:
 * NFKC normalize, trim, 3 to 24 chars, ASCII letters, digits, and underscore only.
 * Fullwidth characters are normalized to ASCII by NFKC.
 */
export function normalizeUsername(username: string): string {
  return username.normalize("NFKC").trim().toLowerCase();
}

/**
 * Normalizes display name according to Section 6A:
 * Trim, collapse runs of whitespace to a single space.
 * Rejects control characters (U+0000 to U+001F, U+007F to U+009F)
 * and bidirectional override characters (U+202A to U+202E, U+2066 to U+2069).
 */
export function cleanDisplayName(name: string): string {
  // Reject NUL
  if (name.includes("\0")) {
    throw new Error("Display name contains invalid NUL character");
  }

  // Reject control characters
  if (/[\u0000-\u001F\u007F-\u009F]/.test(name)) {
    throw new Error("Display name contains invalid control characters");
  }

  // Reject bidirectional override characters
  if (/[\u202A-\u202E\u2066-\u2069]/.test(name)) {
    throw new Error("Display name contains invalid directional override characters");
  }

  // Trim and collapse whitespace
  const cleaned = name.trim().replace(/\s+/g, " ");

  if (cleaned.length < 2 || cleaned.length > 64) {
    throw new Error("Display name must be between 2 and 64 characters");
  }

  return cleaned;
}

/**
 * Validates password according to Section 6A:
 * 8 to 72 bytes in UTF-8 (measured with Buffer.byteLength).
 * At least one letter and one digit.
 * Accept any printable characters, including spaces, quotes, backslashes, emoji, non-Latin scripts.
 * Do NOT trim. Leading and trailing spaces are part of the password.
 * Reject NUL characters.
 */
export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.includes("\0")) {
    return { valid: false, error: "Password cannot contain NUL character" };
  }

  const byteLength = Buffer.byteLength(password, "utf8");
  if (byteLength < 8) {
    return { valid: false, error: "Password must be at least 8 bytes" };
  }
  if (byteLength > 72) {
    return { valid: false, error: "Password cannot exceed 72 bytes" };
  }

  // At least one letter and at least one digit
  const hasLetter = /\p{L}/u.test(password);
  const hasDigit = /\p{N}/u.test(password);

  if (!hasLetter || !hasDigit) {
    return { valid: false, error: "Password must contain at least one letter and one number" };
  }

  return { valid: true };
}

// Zod schema for registration input
export const registerInputSchema = z.object({
  email: z
    .string()
    .max(254)
    .refine((val) => !val.includes("\0"), "Email cannot contain NUL character")
    .refine((val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(val)), "Invalid email address"),
  displayName: z
    .string()
    .refine((val) => {
      try {
        cleanDisplayName(val);
        return true;
      } catch {
        return false;
      }
    }, "Invalid display name format"),
  username: z
    .string()
    .optional()
    .nullable()
    .refine((val) => {
      if (!val) return true;
      const normalized = normalizeUsername(val);
      return /^[a-zA-Z0-9_]{3,24}$/.test(normalized);
    }, "Username must be 3-24 characters containing letters, numbers, or underscore only"),
  password: z.string().refine((val) => validatePassword(val).valid, {
    message: "Password must be 8-72 bytes containing at least one letter and one number",
  }),
});

// Zod schema for login input
export const loginInputSchema = z.object({
  identifier: z
    .string()
    .max(254, "Identifier exceeds maximum length")
    .refine((val) => !val.includes("\0"), "Identifier cannot contain NUL character"),
  password: z
    .string()
    .refine((val) => !val.includes("\0"), "Password cannot contain NUL character"),
});

// Zod schema for forgot password input
export const forgotInputSchema = z.object({
  email: z
    .string()
    .max(254)
    .refine((val) => !val.includes("\0"), "Email cannot contain NUL character")
    .refine((val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(val)), "Invalid email address"),
});

// Zod schema for reset password input
export const resetInputSchema = z.object({
  email: z
    .string()
    .max(254)
    .refine((val) => !val.includes("\0"), "Email cannot contain NUL character")
    .refine((val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(val)), "Invalid email address"),
  code: z
    .string()
    .regex(/^\d{6}$/, "Code must be a 6-digit number"),
  newPassword: z.string().refine((val) => validatePassword(val).valid, {
    message: "Password must be 8-72 bytes containing at least one letter and one number",
  }),
});

/**
 * Formats Zod errors into a clean key-value record for field-specific error reporting.
 */
export function formatZodErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

