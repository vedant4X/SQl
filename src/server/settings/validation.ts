import { z } from "zod";
import { cleanDisplayName } from "@/server/auth/validation";

export const VALID_THEMES = ["dark", "light", "system"] as const;
export type ThemePreference = (typeof VALID_THEMES)[number];

export interface UserSettingsPayload {
  display_name: string;
  timezone: string;
  theme: ThemePreference;
  practice_mode: boolean;
}

/**
 * Validates whether a string is a recognized IANA time zone identifier within 64 chars.
 * Rejects empty strings, whitespace, control characters, and raw numeric offset strings.
 */
export function isValidTimeZone(tz: string): boolean {
  if (typeof tz !== "string") return false;
  const trimmed = tz.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  // Require canonical letter-led IANA naming (excludes raw offsets like "+05:30")
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(trimmed)) return false;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns sorted supported IANA time zones including UTC.
 */
export function getSupportedTimeZones(): string[] {
  const zones = new Set<string>(["UTC", "Asia/Kolkata"]);
  if (typeof Intl.supportedValuesOf === "function") {
    for (const tz of Intl.supportedValuesOf("timeZone")) {
      if (tz.length <= 64) {
        zones.add(tz);
      }
    }
  }
  return Array.from(zones).sort((a, b) => {
    if (a === "UTC") return -1;
    if (b === "UTC") return 1;
    return a.localeCompare(b);
  });
}

export const settingsUpdateSchema = z
  .object({
    display_name: z
      .string()
      .refine((val) => {
        try {
          cleanDisplayName(val);
          return true;
        } catch {
          return false;
        }
      }, "Display name must be 2-64 characters without control or directional override characters")
      .transform((val) => cleanDisplayName(val))
      .optional(),
    timezone: z
      .string()
      .transform((val) => val.trim())
      .refine((val) => isValidTimeZone(val), "Must be a valid IANA time zone (e.g., UTC, America/New_York)")
      .optional(),
    theme: z
      .enum(VALID_THEMES, {
        errorMap: () => ({ message: "Theme must be dark, light, or system" }),
      })
      .optional(),
    practice_mode: z
      .boolean({
        invalid_type_error: "Practice mode must be a boolean",
      })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.display_name !== undefined ||
      data.timezone !== undefined ||
      data.theme !== undefined ||
      data.practice_mode !== undefined,
    { message: "At least one setting field must be provided" }
  );
