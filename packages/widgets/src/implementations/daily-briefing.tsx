"use client";

import { Sparkles } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

import type { DailyBriefingData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export type DailyBriefingProps = Record<string, never>;

/**
 * A sheet of paper on the desk, not a dashboard splash. It reads like a printed
 * programme: masthead, dated agenda with dot leaders, and one line from the
 * assistant. Leaves on its own after `presence.dismissOn`.
 */
export function DailyBriefingView({
  data,
}: WidgetViewProps<DailyBriefingProps, DailyBriefingData>) {
  return (
    <div className="flex h-full w-full items-center justify-center px-6">
      <div className="sheet fade-up relative w-[min(34rem,90vw)] rounded-2xl px-9 py-8" style={{ boxShadow: "var(--shadow-float)" }}>
        <div>
          <p className="text-xs tracking-[0.12em] text-muted-foreground">
            {data.dateLabel} · {data.weekdayLabel}
          </p>
          <h1 className="font-display mt-3 text-[30px] leading-none tracking-tight">
            {data.greeting}
          </h1>
          <p className="mt-3 text-[13px] text-muted-foreground">
            现在 {data.nowLabel} · 今天 {data.meetingCount} 个会
          </p>

          <div className="mt-6 h-px bg-border" />

          <ul className="mt-4 space-y-2.5">
            {data.agenda.map((entry, index) => (
              <li
                key={entry.id}
                className="fade-up flex items-baseline gap-2 text-[13px]"
                style={{ animationDelay: `${140 + index * 70}ms` }}
              >
                <span className="w-10 shrink-0 text-xs text-muted-foreground">
                  {entry.time}
                </span>
                <span
                  className={cn(
                    "shrink-0",
                    entry.state === "past" && "text-muted-foreground",
                    entry.state === "next" && "font-medium",
                  )}
                >
                  {entry.title}
                </span>
                <span className="leader" aria-hidden />
                <span className="shrink-0 text-xs text-muted-foreground">
                  {entry.meta}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 h-px bg-border" />

          <div className="mt-3 flex items-baseline justify-between text-[13px] text-muted-foreground">
            <span>
              今天要交{" "}
              <span className="font-medium text-foreground">
                {data.deadlineCount}
              </span>{" "}
              件 · 等你决定{" "}
              <span className="font-medium text-foreground">
                {data.decisionCount}
              </span>{" "}
              件
            </span>
            <span>{data.weekdayLabel}</span>
          </div>

          <div className="mt-4 flex gap-2.5 rounded-lg bg-muted px-3 py-2.5">
            <span className="mt-px flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Sparkles className="size-2.5" />
            </span>
            <p className="text-[13px] leading-relaxed text-foreground">
              {data.footnote}
            </p>
          </div>
        </div>

        <div
          className="font-display absolute top-8 right-9 text-[64px] leading-[0.75] tracking-tight text-foreground"
          aria-hidden
        >
          {data.dayNumber}
        </div>

        <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden rounded-b-2xl">
          <div className="splash-progress h-full bg-primary/50" />
        </div>
      </div>
    </div>
  );
}
