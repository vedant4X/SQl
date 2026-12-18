import { describe, it, expect } from "vitest";
import {
  BRAND_COLORS,
  DOOMSDAY_PALETTE,
  contrastRatio,
  blendOver,
} from "@/config/tokens";

describe("WCAG AA Contrast Verification (14.1 & 14.4)", () => {
  const graphite = BRAND_COLORS.graphite.rgb;
  const cloud = BRAND_COLORS.cloud.rgb;
  const sun = BRAND_COLORS.sun.rgb;

  it("Dark theme: Cloud text on Graphite background meets AA body (> 4.5:1)", () => {
    const ratio = contrastRatio(cloud, graphite);
    expect(ratio).toBeGreaterThan(16);
    expect(ratio).toBeGreaterThan(4.5);
  });

  it("Dark theme: Muted Cloud text (70% opacity) on Graphite background meets AA body (> 4.5:1)", () => {
    const mutedCloud = blendOver(cloud, 0.7, graphite);
    const ratio = contrastRatio(mutedCloud, graphite);
    expect(ratio).toBeGreaterThan(8.0);
    expect(ratio).toBeGreaterThan(4.5);
  });

  it("Dark theme: Graphite text on Sun accent meets AA body (> 4.5:1)", () => {
    const ratio = contrastRatio(graphite, sun);
    expect(ratio).toBeGreaterThan(11.0);
    expect(ratio).toBeGreaterThan(4.5);
  });

  it("Dark theme: Sun accent on Graphite background meets AA UI components (> 3.0:1)", () => {
    const ratio = contrastRatio(sun, graphite);
    expect(ratio).toBeGreaterThan(11.0);
    expect(ratio).toBeGreaterThan(3.0);
  });

  it("Light theme: Graphite text on Cloud background meets AA body (> 4.5:1)", () => {
    const ratio = contrastRatio(graphite, cloud);
    expect(ratio).toBeGreaterThan(16);
    expect(ratio).toBeGreaterThan(4.5);
  });

  it("Light theme: Muted Graphite text (70% opacity) on Cloud background meets AA body (> 4.5:1)", () => {
    const mutedGraphite = blendOver(graphite, 0.7, cloud);
    const ratio = contrastRatio(mutedGraphite, cloud);
    expect(ratio).toBeGreaterThan(6.0);
    expect(ratio).toBeGreaterThan(4.5);
  });

  it("Verifies rule: Sun text on Cloud is disallowed due to poor contrast (< 3.0:1)", () => {
    const ratio = contrastRatio(sun, cloud);
    expect(ratio).toBeLessThan(2.0);
  });
});

describe("Doomsday Palette WCAG AA Contrast Verification", () => {
  for (const mode of ["light", "dark"] as const) {
    const t = DOOMSDAY_PALETTE[mode];

    it(`${mode}: body fg, muted, green, goldInk, and danger meet >= 4.5:1 on bg and surface`, () => {
      for (const base of [t.bg, t.surface, t.surface2]) {
        expect(contrastRatio(t.fg, base)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.muted, base)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.green, base)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.goldInk, base)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.danger, base)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${mode}: button inks onGreen/green and onGold/gold meet >= 4.5:1`, () => {
      expect(contrastRatio(t.onGreen, t.green)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.onGold, t.gold)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode}: interactive control borders (lineCtl) and steel icons meet >= 3.0:1`, () => {
      expect(contrastRatio(t.lineCtl, t.bg)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(t.lineCtl, t.surface)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(t.steel, t.bg)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(t.steel, t.surface)).toBeGreaterThanOrEqual(3.0);
    });
  }
});
