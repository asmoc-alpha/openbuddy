"use client";

import { ChevronRight } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

import type { DayBriefData, DayMeeting } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export type DayBriefProps = Record<string, never>;

const tickClass: Record<DayMeeting["state"], string> = {
  past: "h-1 w-px bg-foreground/25",
  live: "h-2.5 w-0.5 rounded-full bg-primary",
  next: "h-2.5 w-0.5 rounded-full bg-primary",
  later: "h-1.5 w-px bg-foreground/25",
};

/**
 * The calm version of "what day is it and what is coming": a date, one hairline
 * with a tick per meeting, the two numbers that matter, and the single next
 * event in real type. No labels on the line — at this size they were noise.
 */
export function DayBriefView({
  data,
  emit,
}: WidgetViewProps<DayBriefProps, DayBriefData>) {
  const next = data.next;

  return (
    // Laid out against its own width, not the window's: a generated desk may
    // put this in a narrow pane, where the timeline goes and the rest wraps.
    <div className="@container flex w-full min-w-0 flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2">
      <div className="flex shrink-0 items-baseline gap-2">
        <span className="font-display text-lg leading-none tracking-tight text-foreground">
          {data.dateLabel}
        </span>
        <span className="text-xs leading-none text-muted-foreground">
          {data.weekdayLabel}
        </span>
        <span className="mx-0.5 h-3 w-px self-center bg-border" aria-hidden />
        <span className="text-xs leading-none text-muted-foreground">
          现在 {data.nowLabel}
        </span>
      </div>

      {/* The day as one hairline. Ticks mark meetings; the dot is now. */}
      <div className="relative hidden h-3 min-w-0 flex-1 @xl:block">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <div
          className="absolute top-1/2 left-0 h-px bg-foreground/25"
          style={{ width: `${data.nowPosition}%` }}
        />
        {data.meetings.map((meeting) => (
          <span
            key={meeting.id}
            className={cn(
              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2",
              tickClass[meeting.state],
            )}
            style={{ left: `${meeting.position}%` }}
            title={`${meeting.time} ${meeting.title}`}
          />
        ))}
        <span
          className="absolute top-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
          style={{ left: `${data.nowPosition}%` }}
        />
      </div>

      <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-urgent" />
          待你定
          <span className="font-medium text-foreground">{data.decisionCount}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-soon" />
          要交
          <span className="font-medium text-foreground">{data.deadlineCount}</span>
        </span>
      </div>

      {next ? (
        <button
          type="button"
          onClick={() =>
            emit({
              type: "select",
              payload: {
                entity: {
                  kind: "task",
                  id: `day-next-${next.time}`,
                  name: `${next.time} ${next.title}`,
                },
              },
            })
          }
          className="group flex h-7 min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-full border border-border bg-card pr-1.5 pl-3 text-secondary-foreground shadow-xs transition-colors hover:bg-secondary"
        >
          <span className="shrink-0 text-xs">下一件</span>
          <span className="shrink-0 text-xs font-medium">{next.time}</span>
          <span className="min-w-0 truncate text-xs font-medium text-foreground">
            {next.title}
          </span>
          <span className="hidden shrink-0 text-xs @xl:inline">{next.remaining}</span>
          <ChevronRight
            className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            strokeWidth={1.8}
          />
        </button>
      ) : null}
    </div>
  );
}
