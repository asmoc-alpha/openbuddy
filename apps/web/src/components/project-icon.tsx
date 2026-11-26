import {
  Boxes,
  Clapperboard,
  FileText,
  Kanban,
  Layers,
  PenTool,
  Presentation,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

const GLYPHS = [
  Boxes,
  Layers,
  Workflow,
  Kanban,
  Presentation,
  FileText,
  PenTool,
  Clapperboard,
  Sparkles,
] as const satisfies readonly LucideIcon[];

const COLOURS = [
  "#5e6ad2",
  "#6940a5",
  "#4ea7fc",
  "#4cb782",
  "#d9a514",
  "#f2994a",
  "#eb5757",
  "#d55e9b",
  "#55c1b2",
] as const;

function hash(key: string, salt: number): number {
  let value = salt;
  for (const char of key) {
    value = (value * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return value;
}

/**
 * A workspace's icon: a glyph in a ring, coloured by its id. Two workbench
 * desks that came from the same schema still tell apart in a switcher.
 */
export function ProjectIcon({
  id,
  size = 20,
  className,
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const key = id || "workspace";
  const Glyph = GLYPHS[hash(key, 7) % GLYPHS.length];
  const colour = COLOURS[hash(key, 13) % COLOURS.length];

  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[6px] border-[1.5px]",
        className,
      )}
      style={{ width: size, height: size, borderColor: colour, color: colour }}
    >
      <Glyph className="size-[62%]" />
    </span>
  );
}
