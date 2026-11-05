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
