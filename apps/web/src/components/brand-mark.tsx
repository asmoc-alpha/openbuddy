import { Sparkles } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

/** The mark in the corner of every screen: a tile with a spark on it. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-[linear-gradient(140deg,#7b86e6,#4f5bc7)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(46,52,130,0.35)]",
        className,
      )}
    >
      <Sparkles className="size-3.5" strokeWidth={2.2} />
    </span>
  );
}
