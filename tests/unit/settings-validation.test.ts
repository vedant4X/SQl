import { describe, it, expect } from "vitest";
import {
  getSupportedTimeZones,
  isValidTimeZone,
  settingsUpdateSchema,
} from "@/server/settings/validation";

describe("Settings Validation (src/server/settings/validation.ts)", () => {
  it("validates canonical IANA time zones and rejects invalid/offset strings", () => {
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Etc/GMT+5")).toBe(true);

    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone("   ")).toBe(false);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("Invalid/Zone")).toBe(false);
    expect(isValidTimeZone("+05:30")).toBe(false);
    expect(isValidTimeZone("America/New_York\0")).toBe(false);
    expect(isValidTimeZone("A".repeat(65))).toBe(false);
  });

  it("returns sorted supported time zones including UTC and Asia/Kolkata", () => {
    const zones = getSupportedTimeZones();
    expect(zones[0]).toBe("UTC");
    expect(zones).toContain("Asia/Kolkata");
    expect(zones.length).toBeGreaterThan(100);
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("accepts and normalizes full and partial settings updates", () => {
    const full = settingsUpdateSchema.safeParse({
      display_name: "  Ada   Lovelace ",
      timezone: " Asia/Kolkata ",
      theme: "light",
      practice_mode: true,
    });
    expect(full.success).toBe(true);
    if (full.success) {
      expect(full.data).toEqual({
        display_name: "Ada Lovelace",
        timezone: "Asia/Kolkata",
        theme: "light",
        practice_mode: true,
      });
    }

    const partial = settingsUpdateSchema.safeParse({
      practice_mode: false,
    });
    expect(partial.success).toBe(true);
  });

  it("rejects empty payloads, unknown fields, and invalid field values", () => {
    expect(settingsUpdateSchema.safeParse({}).success).toBe(false);

    // Prevent mass-assignment of role/email/id
    expect(
      settingsUpdateSchema.safeParse({
        display_name: "Ada Lovelace",
        role: "admin",
      }).success
    ).toBe(false);

    // Invalid display_name: too short, too long, control & bidi chars
    expect(settingsUpdateSchema.safeParse({ display_name: "A" }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ display_name: "A".repeat(65) }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ display_name: "Ada\u0007" }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ display_name: "Ada\u202ELovelace" }).success).toBe(false);

    // Invalid timezone
    expect(settingsUpdateSchema.safeParse({ timezone: "Not/ATimeZone" }).success).toBe(false);

    // Invalid theme
    expect(settingsUpdateSchema.safeParse({ theme: "midnight" }).success).toBe(false);

    // Non-boolean practice_mode must NOT be coerced
    expect(settingsUpdateSchema.safeParse({ practice_mode: "false" }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ practice_mode: 1 }).success).toBe(false);
  });
});
