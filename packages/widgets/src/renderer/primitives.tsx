"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Circle,
  CircleCheck,
  CircleDot,
  CirclePause,
  CircleX,
  Sparkles,
} from "lucide-react";

import type { TaskStatus } from "@openbuddy/core/client";
import { Avatar } from "@openbuddy/ui/components/avatar";
import { Badge, type BadgeTone } from "@openbuddy/ui/components/badge";
import { cn } from "@openbuddy/ui/lib/utils";

/**
 * Shared pieces of a workbench. Every list, badge and empty state is built
 * from these, so two widgets that were generated independently still look like
 * they came from the same desk.
 */

export type Tone = BadgeTone | "muted";

export const TASK_STATUS: Record<
  TaskStatus,
  { label: string; tone: BadgeTone }
> = {
  running: { label: "运行中", tone: "progress" },
  "waiting-approval": { label: "待审批", tone: "warning" },
  assigned: { label: "已分配", tone: "info" },
  queued: { label: "未分派", tone: "neutral" },
  done: { label: "已完成", tone: "success" },
  failed: { label: "失败", tone: "danger" },
  cancelled: { label: "已取消", tone: "neutral" },
};

export const APPROVAL: Record<
  "auto" | "ask" | "forbidden",
  { label: string; tone: BadgeTone }
> = {
  auto: { label: "免审", tone: "success" },
  ask: { label: "需审批", tone: "warning" },
  forbidden: { label: "只读", tone: "neutral" },
};

export const HEALTH: Record<
  "ok" | "degraded" | "offline",
  { label: string; tone: BadgeTone }
> = {
  ok: { label: "在线", tone: "success" },
  degraded: { label: "降级", tone: "warning" },
  offline: { label: "离线", tone: "neutral" },
};

/** A circle, half filled: the one glyph that means "someone is on it". */
function HalfCircle({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={cn("size-[15px] shrink-0", className)}
      fill="none"
      aria-hidden
    >
      <circle
        cx="8"
        cy="8"
        r="5.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" />
    </svg>
  );
}

const STATUS_GLYPH: Record<TaskStatus, LucideIcon | null> = {
  running: null,
  "waiting-approval": CirclePause,
  assigned: CircleDot,
  queued: Circle,
  done: CircleCheck,
  failed: CircleX,
  cancelled: CircleX,
};

/**
 * The status as a glyph rather than a word: a list of tasks is scanned by
 * colour and shape long before anyone reads a label.
 */
export function StatusGlyph({
  status,
  className,
}: {
  status: TaskStatus;
  className?: string;
}) {
  const tone = TASK_STATUS[status].tone;
  const Glyph = STATUS_GLYPH[status];
  const cls = cn("tone", className);

  return (
    <span
      data-tone={tone}
      aria-label={TASK_STATUS[status].label}
      className={cn("inline-flex shrink-0 items-center justify-center", cls)}
    >
      {Glyph ? (
        <Glyph strokeWidth={1.6} className="size-[15px]" />
      ) : (
        <HalfCircle />
      )}
    </span>
  );
}

/** A status pill: the glyph and the word, for the few places that need both. */
export function TaskStatusBadge({
  status,
  className,
}: {
  status: TaskStatus;
  className?: string;
}) {
  const view = TASK_STATUS[status];
  return (
    <Badge
      tone={view.tone}
      size="sm"
      appearance="tinted"
      className={className}
    >
      {view.label}
    </Badge>
  );
}

/** A dot in a tone: the quietest way to say "this needs you". */
export function Dot({
  tone,
  pulse = false,
  className,
}: {
  tone: Tone;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      data-tone={tone === "muted" ? undefined : tone}
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        pulse && "animate-pulse",
        className,
      )}
      style={{
        background:
          tone === "muted"
            ? "color-mix(in oklch, var(--foreground) 30%, transparent)"
            : "var(--tone)",
      }}
    />
  );
}

/** A label: a dot, a word, nothing else. */
export function LabelPill({
  children,
  tone = "neutral",
  icon: Icon,
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <Badge tone={tone} dot={!Icon} className={cn(Icon && "gap-1", className)}>
      {Icon ? <Icon strokeWidth={1.6} className="size-3 text-muted-foreground" /> : null}
      {children}
    </Badge>
  );
}

/** An icon on a tinted square: a file type, a task type, a plugin. */
export function IconTile({
  icon: Icon,
  tone,
  size = 28,
  className,
}: {
  icon: LucideIcon;
  tone: BadgeTone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      data-tone={tone}
      aria-hidden
      className={cn(
        "tone-tint tone-ink inline-flex shrink-0 items-center justify-center rounded-md [&_svg]:size-4",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon strokeWidth={1.6} />
    </span>
  );
}

/** A group heading inside a list: the glyph, the name, how many. */
export function Band({
  label,
  count,
  icon,
  action,
  className,
}: {
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("band group/band", className)}>
      {icon}
      <span className="truncate">{label}</span>
      {count !== undefined ? (
        <span className="text-xs text-muted-foreground">{count}</span>
      ) : null}
      {action ? (
        <span className="ml-auto flex items-center text-muted-foreground">
          {action}
        </span>
      ) : null}
    </div>
  );
}

/** A section label, as in a rail's navigation: small, wide, quiet. */
export function SectionHeader({
  label,
  count,
  trailing,
  className,
}: {
  label: ReactNode;
  count?: number;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 px-2 text-muted-foreground",
        className,
      )}
    >
      <span className="ob-overline truncate">{label}</span>
      {count !== undefined ? <span className="text-xs">{count}</span> : null}
      {trailing ? (
        <span className="ml-auto flex items-center">{trailing}</span>
      ) : null}
    </div>
  );
}

/** Nothing here yet — said plainly, with the way forward. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col items-center justify-center gap-1 px-6 py-10 text-center",
        className,
      )}
    >
      <Icon
        strokeWidth={1.4}
        className="mb-2 size-5 text-muted-foreground/70"
      />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? (
        <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** One line under a thing: what it is made of, in the quietest type. The whole
 * of it is kept in `title` for when the line is cut off by a narrow rail. */
export function Meta({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "block truncate text-xs leading-5 text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** The platform's own agent wears the mark rather than a letter. */
function BuddyAvatar({ size }: { size: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#7b86e6,#4f5bc7)] text-white"
      style={{ width: size, height: size }}
    >
      <Sparkles style={{ width: Math.round(size * 0.58), height: Math.round(size * 0.58) }} />
    </span>
  );
}

export function AgentAvatar({
  name,
  external = false,
  status,
  size = 20,
  className,
}: {
  name: string;
  external?: boolean;
  status?: "ok" | "degraded" | "offline";
  size?: number;
  className?: string;
}) {
  if (name.trim().toLowerCase() === "openbuddy") {
    return <BuddyAvatar size={size} />;
  }
  return (
    <Avatar
      name={name}
      size={size}
      variant={external ? "outline" : "solid"}
      status={status}
      className={className}
    />
  );
}
