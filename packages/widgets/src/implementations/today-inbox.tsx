"use client";

import { Fragment } from "react";

import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { cn } from "@openbuddy/ui/lib/utils";

import type { AgendaEntry, InboxItem, TodayInboxData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import { Band, Dot, type Tone } from "../renderer/primitives";

export type TodayInboxProps = Record<string, never>;

/** The data's urgency words, in the tones the rest of the desk speaks. */
const itemTone = {
  urgent: "warning",
  soon: "info",
  neutral: "muted",
} as const satisfies Record<InboxItem["tone"], Tone>;

const stateDot: Record<AgendaEntry["state"], string> = {
  past: "bg-foreground/25",
  live: "bg-primary",
  next: "bg-primary",
  later: "bg-card ring-1 ring-foreground/25",
};

const stateNote: Record<AgendaEntry["state"], string> = {
  past: "已结束",
  live: "进行中",
  next: "下一个",
  later: "",
};

function AgendaRow({ entry }: { entry: AgendaEntry }) {
  const past = entry.state === "past";
  const emphasis = entry.state === "next" || entry.state === "live";

  return (
    <li className="flex gap-2.5">
      <span className="relative flex w-2.5 shrink-0 justify-center">
        {/* The rail runs past both ends of the list. */}
        <span className="absolute inset-y-0 w-px bg-border" />
        <span
          className={cn(
            "relative mt-[7px] size-1.5 rounded-full ring-2 ring-card",
            stateDot[entry.state],
          )}
        />
      </span>

      <span className="min-w-0 flex-1 pb-2.5">
        <span className="flex items-baseline gap-2">
          <span
            className={cn(
              "truncate text-[13px] leading-5",
              past && "text-muted-foreground",
              emphasis ? "font-medium" : "font-normal",
            )}
          >
            {entry.title}
          </span>
          {stateNote[entry.state] ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {stateNote[entry.state]}
            </span>
          ) : null}
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
            {entry.time}
          </span>
        </span>
        <span className="block truncate text-xs leading-[18px] text-muted-foreground">
          {entry.meta}
        </span>
      </span>
    </li>
  );
}

function NowRow({ label }: { label: string }) {
  return (
    <li className="flex gap-2.5">
      <span className="relative flex w-2.5 shrink-0 justify-center">
        <span className="absolute inset-y-0 w-px bg-border" />
        <span className="relative mt-[6px] size-2 rounded-full bg-primary ring-2 ring-card" />
      </span>
      <span className="flex flex-1 items-baseline gap-2 pb-2.5 leading-5">
        <span className="text-xs font-medium text-primary">现在</span>
        <span className="text-xs text-primary">{label}</span>
      </span>
    </li>
  );
}

function InboxRow({
  item,
  selected,
  onSelect,
  onContext,
}: {
  item: InboxItem;
  selected: boolean;
  onSelect: () => void;
  onContext: (client: { x: number; y: number }) => void;
}) {
  return (
    <button
      type="button"
      data-selected={selected}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.preventDefault();
        onContext({ x: event.clientX, y: event.clientY });
      }}
      className="ob-item items-center"
    >
      <span className="flex w-2 shrink-0 justify-center">
        <Dot tone={itemTone[item.tone]} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-5 font-medium text-foreground">
          {item.title}
        </span>
        <span className="block truncate text-xs leading-[18px] text-muted-foreground">
          {item.meta}
        </span>
      </span>
      {item.hint ? (
        <span className="shrink-0 text-xs text-muted-foreground">{item.hint}</span>
      ) : null}
    </button>
  );
}

/**
 * A day, not a file library. The vertical spine at the top is the whole point:
 * where you are in the day, and what is next. Below it, only what is waiting on
 * you — two lists, no chrome.
 */
export function TodayInboxView({
  data,
  selection,
  emit,
}: WidgetViewProps<TodayInboxProps, TodayInboxData>) {
  const nowIndex = data.agenda.reduce(
    (last, entry, index) => (entry.state === "past" ? index : last),
    -1,
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-2 pt-1">
        <div className="flex h-7 items-center gap-1.5 px-2 text-muted-foreground">
          <span className="ob-overline">今日议程</span>
          <span className="text-xs">{data.agenda.length} 个会</span>
        </div>

        <ol className="px-1.5">
          {data.agenda.map((entry, index) => (
            <Fragment key={entry.id}>
              <AgendaRow entry={entry} />
              {index === nowIndex ? <NowRow label={data.nowLabel} /> : null}
            </Fragment>
          ))}
          {nowIndex === -1 && data.agenda.length > 0 ? (
            <NowRow label={data.nowLabel} />
          ) : null}
        </ol>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="w-full min-w-0 pb-1">
          {data.groups.map((group) => (
            <div key={group.key}>
              <Band label={group.label} count={group.items.length} />
              {group.items.map((item) => (
                <InboxRow
                  key={item.id}
                  item={item}
                  selected={selection?.kind === "task" && selection.id === item.id}
                  onSelect={() =>
                    emit({
                      type: "select",
                      payload: {
                        entity: { kind: "task", id: item.id, name: item.title },
                      },
                    })
                  }
                  onContext={(client) =>
                    emit({
                      type: "context",
                      payload: {
                        entity: { kind: "task", id: item.id, name: item.title },
                        client,
                      },
                    })
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </ScrollArea>

      <div className="shrink-0 border-t px-3.5 py-1.5 text-xs text-muted-foreground">
        来源:{data.sources.join(" · ")}
      </div>
    </div>
  );
}
