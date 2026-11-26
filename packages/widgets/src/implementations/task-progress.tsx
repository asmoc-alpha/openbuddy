"use client";

import { ArrowUpRight } from "lucide-react";

import type { RunEntry, TaskStatus } from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

import type { TaskProgressData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import { AgentAvatar, TASK_STATUS } from "../renderer/primitives";
import { spentLabel } from "../data/labels";

export interface TaskProgressProps {
  compact?: boolean;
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

function describeEntry(entry: RunEntry | undefined): string {
  if (!entry) return "等待 Agent 输出…";
  switch (entry.type) {
    case "message":
      return entry.text;
    case "tool-call":
      return `调用 ${entry.name}`;
    case "tool-result":
      return entry.output ?? (entry.ok ? "工具完成" : "工具失败");
    case "terminal":
      return entry.text.split("\n")[0] ?? "终端输出";
    case "diff":
      return `修改 ${entry.path}`;
    case "artifact":
      return entry.artifact.path ?? entry.artifact.id;
    case "approval":
      return entry.request.summary;
    case "status":
      return statusCopy[entry.state];
    case "cost":
      return spentLabel(entry.amount, entry.unit);
    case "extension":
      return `${entry.connector}:${entry.name}`;
  }
}

/** A toast in the corner: what is running, who is on it, the last thing said. */
export function TaskProgressView({
  data,
  emit,
}: WidgetViewProps<TaskProgressProps, TaskProgressData>) {
  if (!data.task) return null;
  const last = data.run?.entries.at(-1);
  const task = data.task;
  const running =
    task.status === "running" || task.status === "waiting-approval";
  const status = TASK_STATUS[task.status];
  const needsYou = task.status === "waiting-approval";

  return (
    <div className="w-80 overflow-hidden rounded-xl border border-border bg-card py-3 shadow-float">
      <div className="flex items-start gap-3 px-4">
        {data.agentName ? (
          <AgentAvatar name={data.agentName} size={24} />
        ) : (
          <span
            className="size-6 rounded-full border border-dashed border-input"
            aria-hidden
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] leading-5 font-semibold text-foreground">
            {task.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              data-tone={status.tone}
              className="size-1.5 shrink-0 rounded-full"
              style={{ background: "var(--tone)" }}
            />
            <span className="truncate">
              {data.agentName ?? task.assigneeAgentId ?? "未分派"} · {status.label}
            </span>
          </p>
        </div>
      </div>

      <div className="mx-4 mt-3 h-px overflow-hidden bg-border">
        <div
          data-tone={status.tone}
          className={cn(
            "h-px transition-[width,background-color] duration-700",
            running ? "w-1/3 animate-pulse" : "w-full",
          )}
          style={{ background: "var(--tone)" }}
        />
      </div>

      <p className="mx-4 mt-2.5 line-clamp-2 min-h-9 text-[13px] leading-[18px] text-muted-foreground">
        {describeEntry(last)}
      </p>

      <div className="mt-1 flex items-center justify-between border-t border-border px-4 pt-2.5">
        <span className="text-xs text-muted-foreground">
          {needsYou ? "等你批准后才会写入" : running ? "实时记录可回放" : "本次运行已结束"}
        </span>
        <button
          type="button"
          className="press flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
          onClick={() =>
            emit({
              type: "select",
              payload: {
                entity: { kind: "task", id: task.id, name: task.title },
              },
            })
          }
        >
          打开任务
          <ArrowUpRight className="size-3" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
