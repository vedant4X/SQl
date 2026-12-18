export const BRAND_COLORS = {
  graphite: {
    hex: "#1C1020",
    rgb: [28, 16, 32] as const,
  },
  cloud: {
    hex: "#F2F4F1",
    rgb: [242, 244, 241] as const,
  },
  sun: {
    hex: "#FFC928",
    rgb: [255, 201, 40] as const,
  },
} as const;

export type RGB = readonly [number, number, number];

export const DOOMSDAY_PALETTE = {
  light: {
    bg: [242, 244, 241] as const,
    surface: [255, 255, 255] as const,
    surface2: [230, 236, 231] as const,
    line: [201, 213, 205] as const,
    lineCtl: [131, 147, 137] as const,
    fg: [15, 26, 21] as const,
    muted: [79, 97, 88] as const,
    green: [11, 122, 72] as const,
    greenDeep: [15, 92, 58] as const,
    onGreen: [255, 255, 255] as const,
    gold: [255, 201, 40] as const,
    goldInk: [122, 89, 0] as const,
    onGold: [28, 16, 32] as const,
    steel: [110, 124, 117] as const,
    danger: [179, 38, 30] as const,
  },
  dark: {
    bg: [12, 17, 16] as const,
    surface: [20, 28, 25] as const,
    surface2: [27, 38, 34] as const,
    line: [42, 58, 52] as const,
    lineCtl: [90, 114, 105] as const,
    fg: [232, 239, 234] as const,
    muted: [143, 163, 154] as const,
    green: [43, 214, 123] as const,
    greenDeep: [15, 92, 58] as const,
    onGreen: [4, 19, 12] as const,
    gold: [255, 201, 40] as const,
    goldInk: [255, 201, 40] as const,
    onGold: [28, 16, 32] as const,
    steel: [154, 167, 162] as const,
    danger: [255, 107, 98] as const,
  },
} as const;

export function rgbToHex([r, g, b]: RGB, withHash = true): string {
  const hex = [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return withHash ? `#${hex}` : hex;
}

export function sRGBtoLin(colorChannel: number): number {
  const c = colorChannel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance([r, g, b]: RGB): number {
  return 0.2126 * sRGBtoLin(r) + 0.7152 * sRGBtoLin(g) + 0.0722 * sRGBtoLin(b);
}

export function contrastRatio(foreground: RGB, background: RGB): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function blendOver(fg: RGB, opacity: number, bg: RGB): RGB {
  return [
    Math.round(fg[0] * opacity + bg[0] * (1 - opacity)),
    Math.round(fg[1] * opacity + bg[1] * (1 - opacity)),
    Math.round(fg[2] * opacity + bg[2] * (1 - opacity)),
  ];
}
