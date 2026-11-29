"use client";

import { FileDiff } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

import type { DiffViewData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import { EmptyState } from "../renderer/primitives";
import { DiffLines } from "./run-viewer";

/**
 * What a run changed, one block per file. The diffs travel with the run
 * record, so a live workbench shows the real edits an agent made.
 */
export function DiffViewView({
  data,
}: WidgetViewProps<Record<string, unknown>, DiffViewData>) {
  if (data.empty) {
    return (
      <EmptyState
        icon={FileDiff}
        title="没有文件差异"
        description={data.emptyReason ?? "还没有可以显示的差异。"}
      />
    );
  }

  return (
    <div className="h-full space-y-3 overflow-y-auto p-4">
      {data.taskTitle ? (
        <p className="truncate text-xs text-muted-foreground">
          {data.taskTitle} · {data.diffs.length} 个文件
        </p>
      ) : null}
      {data.diffs.map((diff) => (
        <div
          key={diff.seq}
          className="overflow-hidden rounded-lg border border-border shadow-xs"
        >
          <div className="flex items-center gap-1.5 border-b border-border bg-muted/70 px-3 py-1.5 text-xs text-muted-foreground">
            <FileDiff className="size-3.5" strokeWidth={1.6} />
            <span className="truncate font-mono">{diff.path}</span>
          </div>
          <pre
            className={cn(
              "overflow-x-auto px-3 py-2 font-mono text-xs leading-relaxed",
              "text-foreground",
            )}
          >
            <DiffLines patch={diff.patch} />
          </pre>
        </div>
      ))}
    </div>
  );
}
