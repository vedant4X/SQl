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

// Pressings. Keep the public keys shared by Monaco and the Tailwind utilities.
export const DOOMSDAY_PALETTE = {
  light: {
    bg: [246, 245, 241],
    surface: [255, 255, 253],
    surface2: [233, 232, 228],
    line: [201, 200, 196],
    lineCtl: [125, 121, 117],
    fg: [25, 24, 23],
    muted: [81, 79, 77],
    green: [168, 47, 18],
    greenDeep: [141, 41, 19],
    onGreen: [255, 255, 255],
    gold: [255, 111, 66],
    goldInk: [118, 69, 12],
    onGold: [25, 24, 23],
    steel: [89, 85, 80],
    danger: [150, 24, 43],
  },
  dark: {
    bg: [12, 12, 13],
    surface: [23, 23, 24],
    surface2: [36, 36, 37],
    line: [61, 60, 61],
    lineCtl: [139, 138, 140],
    fg: [246, 245, 241],
    muted: [184, 182, 180],
    green: [255, 139, 102],
    greenDeep: [250, 177, 148],
    onGreen: [28, 17, 12],
    gold: [255, 111, 66],
    goldInk: [255, 202, 136],
    onGold: [25, 24, 23],
    steel: [184, 184, 194],
    danger: [255, 154, 176],
  },
} as const;

export const blueprint = {
  "--foil": "255 255 255",
  "--carbon": "9 9 10",
  "--row-1": "255 161 125",
  "--row-2": "230 223 196",
  "--row-3": "182 193 215",
  "--row-ink": "25 36 55",
  "--radius": "6px",
  "--gutter": "24px",
  "--step": "8px",
  "--headline": "clamp(2.65rem,5.35vw,4.75rem)",
  "--title": "clamp(2rem,3.2vw,3rem)",
  "--caption": "0.875rem",
  "--copy": "1.0625rem",
  "--quick": "140ms",
  "--move": "480ms",
  "--shadow": "0 8px 24px rgb(14 27 46 / .14)",
  "--backdrop-scrim": "rgb(14 27 46 / .65)",
  "--color-graphite-rgb": BRAND_COLORS.graphite.rgb.join(" "),
  "--color-sun-rgb": BRAND_COLORS.sun.rgb.join(" "),
  "--color-cloud-rgb": BRAND_COLORS.cloud.rgb.join(" "),
};

export function themeVariables(mode: keyof typeof DOOMSDAY_PALETTE) {
  const tokens: Record<string, string> = { "color-scheme": mode };
  for (const [name, value] of Object.entries(DOOMSDAY_PALETTE[mode])) {
    const key = "--" + name.replace(/[A-Z0-9]/g, (letter) => "-" + letter.toLowerCase());
    tokens[key + "-rgb"] = value.join(" ");
    tokens[key] = "rgb(var(" + key + "-rgb))";
  }
  return tokens;
}

export function rgbToHex([r, g, b]: RGB, withHash = true): string {
  const hex = [r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0")
    )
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
