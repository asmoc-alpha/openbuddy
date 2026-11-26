import type { CSSProperties } from "react";

import type { Settings } from "@openbuddy/core/client";

function normalizeHex(value: string | undefined): string | null {
  if (!value) return null;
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

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return (
    0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
  );
}

/**
 * Applies a user accent to the workspace subtree through the theme variables.
 * The foreground is chosen by luminance so light accents stay readable.
 */
export function workspaceThemeStyle(settings?: Settings): CSSProperties {
  const accent = normalizeHex(settings?.accentColor);
  if (!accent) return {};

  const foreground =
    relativeLuminance(accent) > 0.55 ? "#0a0a0a" : "#ffffff";

  return {
    "--primary": accent,
    "--ring": accent,
    "--primary-foreground": foreground,
  } as CSSProperties;
}
