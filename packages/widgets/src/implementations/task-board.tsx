"use client";

import { useState, type FormEvent } from "react";
import { ArrowUp, ChevronDown, Columns3, History, Inbox } from "lucide-react";

import type { TaskStatus } from "@openbuddy/core/client";
import { Button } from "@openbuddy/ui/components/button";
import { Input } from "@openbuddy/ui/components/input";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Textarea } from "@openbuddy/ui/components/textarea";
import { cn } from "@openbuddy/ui/lib/utils";

import type {
  TaskBoardData,
  TaskBoardTasksData,
  TaskDisplay,
  TaskGroup,
} from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import {
  AgentAvatar,
  Band,
  EmptyState,
  LabelPill,
  StatusGlyph,
} from "../renderer/primitives";
import { shortenHome, taskTypeLabel } from "../data/labels";

export interface TaskBoardProps {
  groupBy?: "agent" | "taskType";
  mode?: "dispatch" | "tasks";
  period?: "today" | "all";
  showHistory?: boolean;
  showUnassigned?: boolean;
}

const modeCopy = {
  single: "单发",
  "fan-out": "并行",
  pipeline: "接力",
} as const;

/** Each inbox group is one status, so the band can carry that status's glyph. */
const groupStatus: Record<TaskGroup["key"], TaskStatus | null> = {
  running: "running",
  waiting: "waiting-approval",
  queued: "queued",
  assigned: "assigned",
  history: null,
};

export function TaskBoardView({
  props,
  data,
  selection,
  emit,
  runtime,
}: WidgetViewProps<TaskBoardProps, TaskBoardData>) {
  if (data.mode === "tasks") {
    const live = runtime?.mode === "live";
    return (
      <div className="flex h-full min-h-0 flex-col">
        {live && runtime ? (
          <NewTaskForm
            workingDirectory={runtime.workingDirectory}
            onSubmit={runtime.createTask}
          />
        ) : null}
        <div className="min-h-0 flex-1">
          <TaskInbox
            data={data}
            selection={selection}
            emit={emit}
            showHistory={(props.showHistory ?? false) || live}
            live={live}
          />
        </div>
      </div>
    );
  }
  return <DispatchBoard data={data} selection={selection} emit={emit} />;
}

/**
 * Where a person says what needs doing. One line is enough; a second box is
 * there for when it is not.
 */
function NewTaskForm({
  workingDirectory,
  onSubmit,
}: {
  workingDirectory: string | null;
  onSubmit: (input: { title: string; details?: string }) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(
        details.trim() ? { title: trimmed, details: details.trim() } : { title: trimmed },
      );
      setTitle("");
      setDetails("");
      setExpanded(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="shrink-0 space-y-2 border-b border-border p-3">
      <div className="flex items-center gap-2">
        <Input
          value={title}
          maxLength={200}
          disabled={busy}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={workingDirectory ? `在 ${shortenHome(workingDirectory)} 里要做什么…` : "要做什么…"}
          aria-label="新任务"
        />
        <Button type="submit" size="icon-sm" aria-label="交给 Claude Code" disabled={busy || !title.trim()}>
          <ArrowUp className="size-3.5" strokeWidth={2} />
        </Button>
      </div>
      {expanded ? (
        <Textarea
          value={details}
          maxLength={4000}
          rows={3}
          disabled={busy}
          onChange={(event) => setDetails(event.target.value)}
          placeholder="补充说明:涉及哪些文件、期望的结果、不要动什么…"
          aria-label="任务说明"
          className="text-[13px]"
        />
      ) : null}
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">
          {error ? <span className="text-destructive">{error}</span> : "交给 Claude Code。它先只读调查,给出方案;经你批准后才会改文件。"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => setExpanded((value) => !value)}
          className="flex shrink-0 cursor-pointer items-center gap-1 transition-colors hover:text-foreground"
        >
          {expanded ? "收起说明" : "补充说明"}
          <ChevronDown className={cn("size-3 transition-transform", expanded && "rotate-180")} strokeWidth={1.8} />
        </button>
      </div>
    </form>
  );
}

function TaskInbox({
  data,
  selection,
  emit,
  showHistory,
  live,
}: {
  data: TaskBoardTasksData;
  selection: WidgetViewProps<TaskBoardProps, TaskBoardData>["selection"];
  emit: WidgetViewProps<TaskBoardProps, TaskBoardData>["emit"];
  showHistory: boolean;
  live: boolean;
}) {
  if (data.total === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title={live ? "还没有交给它任务" : "任务收件箱为空"}
        description={
          live
            ? "在上面写一句话。它先读代码、给出方案,等你批准后才动手。"
            : showHistory
              ? "Harness 还没有任务;创建任务或触发 workflow 后会出现在这里。"
              : "运行中的任务会出现在这里。"
        }
      />
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="w-full min-w-0 pb-px">
        {data.groups.map((group) => {
          const status = groupStatus[group.key];
          return (
            <div key={group.key}>
              <Band
                label={group.label}
                count={group.tasks.length}
                icon={
                  status ? (
                    <StatusGlyph status={status} />
                  ) : (
                    <History
                      className="size-[15px] text-muted-foreground"
                      strokeWidth={1.6}
                      aria-hidden
                    />
                  )
                }
              />
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  selected={
                    selection?.kind === "task" && selection.id === task.id
                  }
                  onSelect={() =>
                    emit({
                      type: "select",
                      payload: {
                        entity: { kind: "task", id: task.id, name: task.title },
                      },
                    })
                  }
                  onContext={(client) =>
                    emit({
                      type: "context",
                      payload: {
                        entity: { kind: "task", id: task.id, name: task.title },
                        client,
                      },
                    })
                  }
                />
              ))}
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

/**
 * A task is a status glyph, a name, and what it is made of. The assignee is a
 * face rather than a second name to read.
 */
function TaskRow({
  task,
  selected,
  onSelect,
  onContext,
}: {
  task: TaskDisplay;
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
      className="ob-item items-start"
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        <StatusGlyph status={task.status} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-5 font-medium text-foreground">
          {task.title}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs leading-[18px] text-muted-foreground">
          <span className="truncate">{taskTypeLabel(task.taskType)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">
            {task.unassigned ? "未分配" : task.assigneeName}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs leading-5 text-muted-foreground">
          {task.updatedAt.slice(11, 16)}
        </span>
        {task.assigneeName ? (
          <AgentAvatar name={task.assigneeName} size={16} />
        ) : (
          <span
            aria-label="未分配"
            title="未分配"
            className="size-4 rounded-full border border-dashed border-input"
          />
        )}
      </span>
    </button>
  );
}

function DispatchBoard({
  data,
  selection,
  emit,
}: {
  data: Extract<TaskBoardData, { mode: "dispatch" }>;
  selection: WidgetViewProps<TaskBoardProps, TaskBoardData>["selection"];
  emit: WidgetViewProps<TaskBoardProps, TaskBoardData>["emit"];
}) {
  if (data.totalRules === 0) {
    return (
      <EmptyState
        icon={Columns3}
        title="还没有分派规则"
        description="把任务拖给 Agent 后,可以固化成规则。"
      />
    );
  }

  return (
    <ScrollArea className="h-full">
      {/* Wide enough, the columns sit side by side; in a narrow pane they
          stack, because a column clipped at the edge is a column lost. */}
      <div className="@container flex min-w-0 flex-col divide-y divide-border @md:flex-row @md:items-stretch @md:divide-x @md:divide-y-0">
        {data.columns.map((column) => (
          <div
            key={column.id}
            data-task-column
            className="flex min-w-0 flex-1 flex-col @md:min-w-[12rem]"
          >
            <Band
              label={column.label}
              count={column.cards.length}
              icon={
                <span
                  aria-hidden
                  className={cn(
                    "size-[15px] rounded-[4px] border-[1.5px]",
                    column.unassigned
                      ? "border-dashed border-input"
                      : "border-primary/70 bg-primary/15",
                  )}
                />
              }
            />
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-1.5 p-2 @xl:grid-cols-2 @md:auto-cols-fr @md:grid-flow-col">
              {column.cards.map((card) => {
                const selected =
                  selection?.kind === "rule" && selection.id === card.id;
                return (
                  <button
                    type="button"
                    key={`${column.id}-${card.id}`}
                    onClick={() =>
                      emit({
                        type: "select",
                        payload: {
                          entity: {
                            kind: "rule",
                            id: card.id,
                            name: card.taskType,
                          },
                        },
                      })
                    }
                    onContextMenu={(event) => {
                      event.preventDefault();
                      emit({
                        type: "context",
                        payload: {
                          entity: {
                            kind: "rule",
                            id: card.id,
                            name: card.taskType,
                          },
                          client: { x: event.clientX, y: event.clientY },
                        },
                      });
                    }}
                    className={cn(
                      "rounded-lg border border-border bg-card p-2.5 text-left shadow-xs transition-colors hover:border-foreground/20",
                      selected &&
                        "border-primary/50 bg-primary/5 shadow-[inset_0_0_0_1px_var(--primary)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] leading-5 font-medium">
                        {card.taskType === "*" ? "任何类型" : taskTypeLabel(card.taskType)}
                      </span>
                      <LabelPill tone="violet" className="h-5">
                        {modeCopy[card.mode]}
                      </LabelPill>
                    </div>
                    {card.entity ? (
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                        {card.entity}
                      </div>
                    ) : null}
                    {card.onComplete ? (
                      <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <span aria-hidden>完成后</span>
                        <span className="truncate font-mono">{card.onComplete}</span>
                      </div>
                    ) : null}
                  </button>
                );
              })}
              {column.cards.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
                  空
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
