import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

/**
 * A status is one of eight tones. The tone drives the glyph, the dot and the
 * tint, so "waiting for you" reads the same wherever it appears.
 */
export type BadgeTone =
  | "neutral"
  | "accent"
  | "info"
  | "success"
  | "warning"
  | "progress"
  | "danger"
  | "violet";

export type BadgeAppearance = "outline" | "tinted";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full font-medium leading-none transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      appearance: {
        outline:
          "border border-border bg-card text-secondary-foreground shadow-xs",
        tinted: "border border-transparent",
      },
      size: {
        sm: "h-5 px-1.5 text-[11px]",
        md: "h-[22px] px-2 text-xs",
      },
    },
    defaultVariants: {
      appearance: "outline",
      size: "md",
    },
  },
);

/** The shadcn `variant` names, kept so older call sites still mean something. */
const toneByVariant: Record<string, BadgeTone> = {
  default: "accent",
  secondary: "neutral",
  destructive: "danger",
  outline: "neutral",
  ghost: "neutral",
  link: "accent",
};

export interface BadgeProps extends React.ComponentProps<"span"> {
  tone?: BadgeTone;
  appearance?: BadgeAppearance;
  size?: "sm" | "md";
  /** A leading dot in the tone's colour. */
  dot?: boolean;
  /** @deprecated use `tone`. */
  variant?: string;
  asChild?: boolean;
}

function Badge({
  className,
  tone,
  appearance,
  size,
  dot = false,
  variant,
  asChild = false,
  children,
  ...props
}: BadgeProps) {
  // A legacy `variant` that used to mean a solid colour keeps its colour.
  const resolvedAppearance =
    appearance ??
    (tone
      ? "outline"
      : variant === "destructive" || variant === "default"
        ? "tinted"
        : "outline");
  const resolvedTone = tone ?? (variant ? toneByVariant[variant] : "neutral");
  const classes = cn(
    badgeVariants({ appearance: resolvedAppearance, size }),
    resolvedAppearance === "tinted" && "tone-tint tone-ink",
    className,
  );
  const marker =
    resolvedAppearance === "outline" ? (
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: "var(--tone)" }}
      />
    ) : null;

  const content = (
    <>
      {dot ? marker : null}
      {children}
    </>
  );

  if (asChild) {
    return (
      <Slot
        data-slot="badge"
        data-tone={resolvedTone}
        data-appearance={resolvedAppearance}
        className={classes}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  return (
    <span
      data-slot="badge"
      data-tone={resolvedTone}
      data-appearance={resolvedAppearance}
      className={classes}
      {...props}
    >
      {content}
    </span>
  );
}

export { Badge, badgeVariants };
