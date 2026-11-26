import * as React from "react";

import { cn } from "../lib/utils";

/**
 * A letter on a colour. The colour comes from the name, so the same agent,
 * file or person keeps its colour everywhere without anyone assigning one.
 */
const HUES = [262, 300, 205, 345, 25, 52, 150, 190] as const;

type AvatarStatus = "ok" | "degraded" | "offline";
type AvatarVariant = "solid" | "soft" | "outline";

const STATUS_COLOR: Record<AvatarStatus, string> = {
  ok: "var(--calm)",
  degraded: "var(--urgent)",
  offline: "var(--muted-foreground)",
};

function hueOf(name: string): number {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return HUES[hash % HUES.length] ?? 262;
}

/** The first character, upper-cased for Latin; CJK names read well as-is. */
export function initialOf(name: string): string {
  const first = [...name.trim()][0];
  if (!first) return "?";
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

export function Avatar({
  name,
  size = 24,
  variant = "solid",
  status,
  className,
  style,
}: {
  name: string;
  size?: number;
  variant?: AvatarVariant;
  /** A presence dot pinned to the lower-right corner. */
  status?: AvatarStatus;
  className?: string;
  style?: React.CSSProperties;
}) {
  const hue = hueOf(name);
  const look: React.CSSProperties =
    variant === "solid"
      ? {
          backgroundImage: `linear-gradient(135deg, oklch(0.74 0.13 ${hue}), oklch(0.57 0.17 ${hue}))`,
          color: "oklch(0.99 0.002 90)",
        }
      : variant === "soft"
        ? {
            backgroundColor: `oklch(0.955 0.04 ${hue})`,
            color: `oklch(0.46 0.14 ${hue})`,
          }
        : {
            backgroundColor: "var(--card)",
            color: "var(--muted-foreground)",
            boxShadow: "inset 0 0 0 1px var(--border)",
          };

  const dot = Math.max(6, Math.round(size * 0.3));

  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium leading-none",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.44)),
        ...look,
        ...style,
      }}
    >
      {initialOf(name)}
      {status ? (
        <span
          className="absolute -right-px -bottom-px block rounded-full ring-2 ring-card"
          style={{
            width: dot,
            height: dot,
            background: STATUS_COLOR[status],
          }}
        />
      ) : null}
    </span>
  );
}
