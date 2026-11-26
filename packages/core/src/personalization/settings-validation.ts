export const ACCENT_PRESETS = {
  blue: "#0ea5e9",
  green: "#10b981",
  purple: "#8b5cf6",
  orange: "#f97316",
  red: "#ef4444",
  cyan: "#06b6d4",
  pink: "#ec4899",
} as const;

const COLOR_WORDS: { pattern: RegExp; hex: string; label: string }[] = [
  { pattern: /蓝|blue/i, hex: ACCENT_PRESETS.blue, label: "蓝色" },
  { pattern: /绿|green/i, hex: ACCENT_PRESETS.green, label: "绿色" },
  { pattern: /紫|purple|violet/i, hex: ACCENT_PRESETS.purple, label: "紫色" },
  { pattern: /橙|orange/i, hex: ACCENT_PRESETS.orange, label: "橙色" },
  { pattern: /红|red/i, hex: ACCENT_PRESETS.red, label: "红色" },
  { pattern: /青|cyan|teal/i, hex: ACCENT_PRESETS.cyan, label: "青色" },
  { pattern: /粉|pink/i, hex: ACCENT_PRESETS.pink, label: "粉色" },
];

export type Density = "compact" | "comfortable";

/** #abc → #aabbcc; returns null when the value is not a hex color. */
export function normalizeAccentColor(value: string): string | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim());
  if (!match) return null;
  const hex = match[1]!;
  const expanded =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : hex;
  return `#${expanded.toLowerCase()}`;
}

export function findColorInText(text: string): string | null {
  const hexMatch = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/.exec(text);
  if (hexMatch) return normalizeAccentColor(`#${hexMatch[1]}`);
  for (const color of COLOR_WORDS) {
    if (color.pattern.test(text)) return color.hex;
  }
  return null;
}

export function findDensityInText(text: string): Density | null {
  if (/紧凑|紧凑些|compact/i.test(text)) return "compact";
  if (/舒适|宽松|舒适些|comfortable/i.test(text)) return "comfortable";
  return null;
}

export function isDensity(value: unknown): value is Density {
  return value === "compact" || value === "comfortable";
}
