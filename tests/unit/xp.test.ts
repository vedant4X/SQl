import { describe, it, expect } from "vitest";
import { calculateQuestionXp, calculateLevel, BASE_XP_BY_DIFFICULTY } from "@/server/xp";

describe("XP, Levels, and Hint Math (Section 10 & 17)", () => {
  // Base XP tests
  it("easy base XP is 20", () => {
    expect(BASE_XP_BY_DIFFICULTY.easy).toBe(20);
    expect(calculateQuestionXp("easy", 0, false)).toBe(20);
  });

  it("medium base XP is 40", () => {
    expect(BASE_XP_BY_DIFFICULTY.medium).toBe(40);
    expect(calculateQuestionXp("medium", 0, false)).toBe(40);
  });

  it("hard base XP is 60", () => {
    expect(BASE_XP_BY_DIFFICULTY.hard).toBe(60);
    expect(calculateQuestionXp("hard", 0, false)).toBe(60);
  });

  // Hint penalty tests
  it("1 hint cuts 20% on easy (16 XP)", () => {
    expect(calculateQuestionXp("easy", 1, false)).toBe(16);
  });

  it("2 hints cut 40% on easy (12 XP)", () => {
    expect(calculateQuestionXp("easy", 2, false)).toBe(12);
  });

  it("3 hints cut 60% on easy (8 XP)", () => {
    expect(calculateQuestionXp("easy", 3, false)).toBe(8);
  });

  it("1 hint cuts 20% on medium (32 XP)", () => {
    expect(calculateQuestionXp("medium", 1, false)).toBe(32);
  });

  it("2 hints cut 40% on medium (24 XP)", () => {
    expect(calculateQuestionXp("medium", 2, false)).toBe(24);
  });

  it("3 hints cut 60% on medium (16 XP)", () => {
    expect(calculateQuestionXp("medium", 3, false)).toBe(16);
  });

  it("3 hints cut 60% on hard (24 XP)", () => {
    expect(calculateQuestionXp("hard", 3, false)).toBe(24);
  });

  // Solution viewed
  it("viewing solution sets XP to 0 across all difficulties", () => {
    expect(calculateQuestionXp("easy", 0, true)).toBe(0);
    expect(calculateQuestionXp("medium", 1, true)).toBe(0);
    expect(calculateQuestionXp("hard", 0, true)).toBe(0);
  });

  // Clamping
  it("clamps hints above 3 and negative hints", () => {
    expect(calculateQuestionXp("easy", 5, false)).toBe(8); // max 3 hints penalty
    expect(calculateQuestionXp("easy", -1, false)).toBe(20);
  });

  // Level calculation boundaries specified in Section 10
  it("0 XP gives Level 1", () => {
    expect(calculateLevel(0)).toBe(1);
    expect(calculateLevel(-10)).toBe(1);
  });

  it("49 XP gives Level 1", () => {
    expect(calculateLevel(49)).toBe(1);
  });

  it("50 XP gives Level 2", () => {
    expect(calculateLevel(50)).toBe(2);
  });

  it("199 XP gives Level 2", () => {
    expect(calculateLevel(199)).toBe(2);
  });

  it("200 XP gives Level 3", () => {
    expect(calculateLevel(200)).toBe(3);
  });

  it("450 XP gives Level 4", () => {
    expect(calculateLevel(450)).toBe(4);
  });
});
