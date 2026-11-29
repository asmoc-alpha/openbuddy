"use client";

import { useEffect, useRef } from "react";
import { TerminalSquare } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

import type { TerminalViewData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import { EmptyState } from "../renderer/primitives";

/**
 * A run's terminal replayed in order, newest line at the bottom. Read-only:
 * the shell itself lives with the agent, this is the window onto it.
 */
export function TerminalView({
  data,
}: WidgetViewProps<Record<string, unknown>, TerminalViewData>) {
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [data.lines.length]);

  if (data.empty) {
    return (
      <EmptyState
        icon={TerminalSquare}
        title="没有终端输出"
        description={data.emptyReason ?? "还没有可以回放的输出。"}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {data.taskTitle ? (
        <p className="shrink-0 border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
          {data.taskTitle} · {data.lines.length} 行
        </p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto bg-muted/60 px-3 py-2 font-mono text-xs leading-relaxed">
        {data.lines.map((line) => (
          <pre
            key={line.seq}
            className={cn(
              "whitespace-pre-wrap break-words",
              line.stream === "stderr" ? "text-destructive" : "text-foreground",
            )}
          >
            {line.text}
          </pre>
        ))}
        <div ref={bottom} />
      </div>
    </div>
  );
}
