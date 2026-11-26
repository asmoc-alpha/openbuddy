"use client";

import {
  Activity,
  Check,
  FileDiff,
  Package,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";

import type { RunEntry, TaskStatus } from "@openbuddy/core/client";
import { Button } from "@openbuddy/ui/components/button";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { cn } from "@openbuddy/ui/lib/utils";

import type { RunViewerData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import {
  AgentAvatar,
  EmptyState,
  LabelPill,
  TASK_STATUS,
} from "../renderer/primitives";
import {
  artifactKindLabel,
  connectorLabel,
  riskLabel,
  taskTypeLabel,
} from "../data/labels";

export interface RunViewerProps {
  follow?: boolean;
}

const statusCopy: Record<TaskStatus, string> = {
  queued: "未分派",
  assigned: "已分配",
  running: "运行中",
  "waiting-approval": "待审批",
  done: "完成",
  failed: "失败",
  cancelled: "已取消",
};

export function RunViewerView({
  data,
  emit,
}: WidgetViewProps<RunViewerProps, RunViewerData>) {
  if (!data.run || !data.task) {
    return (
      <EmptyState
        icon={Activity}
        title="没有运行中的任务"
        description={data.emptyReason ?? "选择一个执行中的任务。"}
      />
    );
  }

  const { task, run, agentName } = data;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          {agentName ? <AgentAvatar name={agentName} size={22} /> : null}
          <div className="min-w-0">
            <div className="truncate text-[13px] leading-5 font-semibold text-foreground">
              {task.title}
            </div>
            <div className="truncate text-xs leading-[18px] text-muted-foreground">
              {agentName ?? "未分派"} · {connectorLabel(run.connectorType)} ·{" "}
              {taskTypeLabel(task.taskType)}
            </div>
          </div>
        </div>
        <LabelPill tone={TASK_STATUS[run.state].tone} className="mt-0.5">
          {statusCopy[run.state]}
        </LabelPill>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-2.5 p-4">
          {run.entries.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              Agent 还没有产生输出。
            </p>
          ) : (
            run.entries.map((entry) => (
              <RunEntryRow
                key={entry.seq}
                entry={entry}
                onDecision={(decision) =>
                  emit({
                    type: "command",
                    payload: {
                      command: "task.approve",
                      args: { taskId: task.id, decision },
                    },
                  })
                }
              />
            ))
          )}
        </div>
      </ScrollArea>

      <footer className="shrink-0 border-t px-4 py-1.5 text-xs text-muted-foreground">
        统一格式的运行记录 · 模拟的 Agent 连接 · 可回放
      </footer>
    </div>
  );
}

const CODE =
  "overflow-auto rounded-lg border border-border bg-muted px-3 py-2 font-mono text-xs leading-relaxed";

/** A diff is read by its signs, so the signs get the colours. */
function DiffLines({ patch }: { patch: string }) {
  return (
    <pre className={cn(CODE, "text-foreground")}>
      {patch.split("\n").map((line, index) => (
        <div
          key={index}
          className={cn(
            line.startsWith("+") && "text-calm-ink",
            line.startsWith("-") && "text-destructive",
            (line.startsWith("@@") || line === "") && "text-muted-foreground",
          )}
        >
          {line || " "}
        </div>
      ))}
    </pre>
  );
}

function RunEntryRow({
  entry,
  onDecision,
}: {
  entry: RunEntry;
  onDecision: (decision: "approve" | "request-change") => void;
}) {
  switch (entry.type) {
    case "message":
      return entry.role === "user" ? (
        <div className="flex flex-col items-end gap-1">
          <div className="max-w-[85%] rounded-lg bg-secondary px-3 py-1.5 text-[13px] leading-relaxed">
            {entry.text}
          </div>
          <span className="text-xs text-muted-foreground">
            {entry.at.slice(11, 19)}
          </span>
        </div>
      ) : (
        <div className="flex gap-2.5">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="size-3" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] leading-relaxed text-foreground">
              {entry.text}
            </p>
            <span className="text-xs text-muted-foreground">
              {entry.at.slice(11, 19)}
            </span>
          </div>
        </div>
      );
    case "tool-call":
      return (
        <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Wrench className="size-3.5 text-muted-foreground" strokeWidth={1.6} />
            <span className="font-mono">{entry.name}</span>
          </div>
          {entry.input !== undefined ? (
            <pre className="mt-1.5 max-h-24 overflow-auto font-mono text-xs leading-relaxed text-muted-foreground">
              {JSON.stringify(entry.input, null, 2)}
            </pre>
          ) : null}
        </div>
      );
    case "tool-result":
      return (
        <div className="flex items-start gap-2 px-0.5 text-[13px]">
          {entry.ok ? (
            <Check
              className="mt-[3px] size-3.5 shrink-0 text-calm-ink"
              strokeWidth={2}
            />
          ) : (
            <X
              className="mt-[3px] size-3.5 shrink-0 text-destructive"
              strokeWidth={2}
            />
          )}
          <span className="min-w-0 break-words text-muted-foreground">
            {entry.output ?? (entry.ok ? "ok" : "失败")}
          </span>
        </div>
      );
    case "terminal":
      return (
        <pre className={cn(CODE, "text-foreground", entry.stream === "stderr" && "text-destructive")}>
          {entry.text}
        </pre>
      );
    case "diff":
      return (
        <div className="overflow-hidden rounded-lg border border-border shadow-xs">
          <div className="flex items-center gap-1.5 border-b border-border bg-muted/70 px-3 py-1.5 text-xs text-muted-foreground">
            <FileDiff className="size-3.5" strokeWidth={1.6} />
            <span className="truncate font-mono">{entry.path}</span>
          </div>
          <DiffLines patch={entry.patch} />
        </div>
      );
    case "artifact":
      return (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-xs">
          <Package
            className="size-3.5 shrink-0 text-muted-foreground"
            strokeWidth={1.6}
          />
          <span className="min-w-0 flex-1 truncate text-xs text-foreground">
            {entry.artifact.path ?? entry.artifact.id}
          </span>
          <LabelPill tone="accent" className="h-5">
            {artifactKindLabel(entry.artifact.kind)}
          </LabelPill>
        </div>
      );
    case "approval":
      return (
        <div className="rounded-lg border bg-[color-mix(in_oklch,var(--urgent)_7%,var(--card))] p-3 [border-color:color-mix(in_oklch,var(--urgent)_45%,transparent)]">
          <div className="flex items-start gap-2.5">
            <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--urgent)_18%,var(--card))]">
              <ShieldAlert
                className="size-3 text-urgent-ink"
                strokeWidth={1.8}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-5 font-medium text-foreground">
                {entry.request.summary}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                落地前需要你批准 · {riskLabel(entry.request.risk)}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex justify-end gap-2">
            <Button size="sm" onClick={() => onDecision("approve")}>
              批准并写入
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDecision("request-change")}
            >
              让它改
            </Button>
          </div>
        </div>
      );
    case "cost":
      return (
        <div className="text-right text-xs text-muted-foreground">
          成本 ${entry.amount} {entry.unit}
        </div>
      );
    case "status":
      return (
        <div className="flex items-center justify-center gap-1.5 py-1 text-xs text-muted-foreground">
          <Activity className="size-3" strokeWidth={1.6} />
          {statusCopy[entry.state]}
        </div>
      );
    case "extension":
      return (
        <details className="rounded-lg border border-border px-3 py-2 text-xs">
          <summary className="cursor-pointer font-mono text-muted-foreground">
            {entry.connector}:{entry.name}
          </summary>
          <pre className="mt-1.5 max-h-24 overflow-auto font-mono leading-relaxed text-muted-foreground">
            {JSON.stringify(entry.payload, null, 2)}
          </pre>
        </details>
      );
  }
}
