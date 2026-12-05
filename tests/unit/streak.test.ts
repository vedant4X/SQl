import { describe, it, expect } from "vitest";
import {
  calculateStreakDays,
  previousDateKey,
  toLocalDateKey,
} from "@/server/dashboard/stats";

describe("Timezone & Midnight Streak Logic (src/server/dashboard/stats.ts)", () => {
  it("returns 0 when user has no accepted solves", () => {
    expect(calculateStreakDays([], "UTC", new Date("2026-12-05T12:00:00Z"))).toBe(0);
  });

  it("handles UTC midnight crossing cleanly for positive offset (Asia/Kolkata +05:30)", () => {
    // 18:25Z = 23:55 IST on Dec 4; 18:35Z = 00:05 IST on Dec 5
    const solves = [
      new Date("2026-12-04T18:25:00.000Z"),
      new Date("2026-12-04T18:35:00.000Z"),
    ];
    const now = new Date("2026-12-05T05:00:00.000Z"); // 10:30 IST on Dec 5

    expect(toLocalDateKey(solves[0], "Asia/Kolkata")).toBe("2026-12-04");
    expect(toLocalDateKey(solves[1], "Asia/Kolkata")).toBe("2026-12-05");
    expect(calculateStreakDays(solves, "Asia/Kolkata", now)).toBe(2);

    // Same instants in UTC are both Dec 4 -> yesterday from Dec 5 UTC -> streak 1
    expect(calculateStreakDays(solves, "UTC", now)).toBe(1);
  });

  it("handles negative offset midnight crossing (America/Los_Angeles -08:00)", () => {
    // 07:50Z Dec 4 = Dec 3 23:50 PST; 07:55Z Dec 5 = Dec 4 23:55 PST
    const solves = [
      new Date("2026-12-04T07:50:00.000Z"),
      new Date("2026-12-05T07:55:00.000Z"),
    ];

    // At Dec 5 08:05Z (= Dec 5 00:05 PST), Dec 4 is yesterday -> active 2-day streak
    expect(
      calculateStreakDays(solves, "America/Los_Angeles", new Date("2026-12-05T08:05:00.000Z"))
    ).toBe(2);

    // Wait 24h to Dec 6 00:05 PST -> missed Dec 5 PST -> streak expired to 0
    expect(
      calculateStreakDays(solves, "America/Los_Angeles", new Date("2026-12-06T08:05:00.000Z"))
    ).toBe(0);
  });

  it("keeps yesterday grace period active up to 23:59:59 local and expires at 00:00:01 local", () => {
    const solves = [new Date("2026-12-04T23:59:59.000Z")];

    expect(
      calculateStreakDays(solves, "UTC", new Date("2026-12-05T23:59:59.000Z"))
    ).toBe(1);

    expect(
      calculateStreakDays(solves, "UTC", new Date("2026-12-06T00:00:01.000Z"))
    ).toBe(0);
  });

  it("deduplicates multiple solves within the same local calendar day", () => {
    const solves = [
      new Date("2026-12-05T00:01:00.000Z"),
      new Date("2026-12-05T10:00:00.000Z"),
      new Date("2026-12-05T23:59:00.000Z"),
    ];
    expect(
      calculateStreakDays(solves, "UTC", new Date("2026-12-05T23:59:30.000Z"))
    ).toBe(1);
  });

  it("preserves exact consecutive day streaks across DST spring-forward and fall-back transitions", () => {
    // America/New_York DST spring-forward is Sunday 2026-03-08 (23-hour local day)
    const springSolves = [
      new Date("2026-03-07T18:00:00.000Z"), // Mar 7 13:00 EST
      new Date("2026-03-08T18:00:00.000Z"), // Mar 8 14:00 EDT
      new Date("2026-03-09T18:00:00.000Z"), // Mar 9 14:00 EDT
    ];
    expect(
      calculateStreakDays(springSolves, "America/New_York", new Date("2026-03-09T20:00:00.000Z"))
    ).toBe(3);

    // America/New_York DST fall-back is Sunday 2026-11-01 (25-hour local day)
    const fallSolves = [
      new Date("2026-10-31T18:00:00.000Z"),
      new Date("2026-11-01T18:00:00.000Z"),
      new Date("2026-11-02T18:00:00.000Z"),
    ];
    expect(
      calculateStreakDays(fallSolves, "America/New_York", new Date("2026-11-02T20:00:00.000Z"))
    ).toBe(3);
  });

  it("handles year boundary across midnight Dec 31 -> Jan 1 cleanly", () => {
    const solves = [
      new Date("2025-12-31T23:59:00.000Z"),
      new Date("2026-01-01T00:01:00.000Z"),
    ];
    expect(previousDateKey("2026-01-01")).toBe("2025-12-31");
    expect(
      calculateStreakDays(solves, "UTC", new Date("2026-01-01T12:00:00.000Z"))
    ).toBe(2);
  });

  it("ignores timestamps in future local dates and safely falls back to UTC on invalid timezone", () => {
    const solves = [
      new Date("2026-12-05T12:00:00.000Z"),
      new Date("2026-12-06T12:00:00.000Z"), // future relative to now
    ];
    expect(
      calculateStreakDays(solves, "Invalid/Zone", new Date("2026-12-05T18:00:00.000Z"))
    ).toBe(1);
  });
});
