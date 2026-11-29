"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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

import type { ApprovalRequest, RunEntry, TaskStatus } from "@openbuddy/core/client";
import type { RefObject } from "react";
import { Button } from "@openbuddy/ui/components/button";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Textarea } from "@openbuddy/ui/components/textarea";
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
  shortenHome,
  spentLabel,
  taskTypeLabel,
} from "../data/labels";
import { Markdown } from "../renderer/markdown";

/**
 * Keeps the reader where the run is: at the bottom while the agent works,
 * and at the approval once there is one. Lets go as soon as they scroll up.
 */
function useFollow(
  container: RefObject<HTMLDivElement | null>,
  taskId: string,
  entries: number,
) {
  const stick = useRef(true);
  const seen = useRef({ taskId, entries: -1 });

  useEffect(() => {
    const viewport = container.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    if (!viewport) return;

    const switched = seen.current.taskId !== taskId;
    if (switched) stick.current = true;

    const approval = container.current?.querySelector<HTMLElement>("[data-follow]");
    if (approval) {
      approval.scrollIntoView({
        block: "nearest",
        behavior: switched ? "auto" : "smooth",
      });
    } else if (switched || seen.current.entries !== entries) {
      if (stick.current) viewport.scrollTop = viewport.scrollHeight;
    }
    seen.current = { taskId, entries };
  }, [container, taskId, entries]);

  const onViewportScroll = useCallback((element: HTMLElement | null) => {
    if (element) {
      stick.current =
        element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    }
  }, []);

  return onViewportScroll;
}

export interface RunViewerProps {
  follow?: boolean;
}

const statusCopy: Record<TaskStatus, string> = {
  queued: "未分派",
  assigned: "已安排",
  running: "运行中",
  "waiting-approval": "待审批",
  done: "完成",
  failed: "失败",
  cancelled: "已取消",
};

/** A decision on an approval, with whatever the person said at the time. */
type Decision = (decision: "approve" | "request-change", note: string) => void;

export function RunViewerView({
  data,
  emit,
}: WidgetViewProps<RunViewerProps, RunViewerData>) {
  const container = useRef<HTMLDivElement>(null);
  const task = data.task;
  const run = data.run;
  const onViewportScroll = useFollow(
    container,
    task?.id ?? "",
    run?.entries.length ?? 0,
  );

  if (!run || !task) {
    return (
      <EmptyState
        icon={Activity}
        title="没有运行中的任务"
        description={data.emptyReason ?? "选择一个执行中的任务。"}
      />
    );
  }

  const agentName = data.agentName;
  // Only while the task waits can the last approval still be acted on.
  const activeApproval =
    run.state === "waiting-approval"
      ? run.entries.map((entry) => entry.type).lastIndexOf("approval")
      : -1;

  return (
    <div ref={container} className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          {agentName ? <AgentAvatar name={agentName} external size={22} /> : null}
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

      <ScrollArea className="min-h-0 flex-1" viewportRef={onViewportScroll}>
        <div className="space-y-2.5 p-4">
          {run.entries.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              它还没有开始。
            </p>
          ) : (
            run.entries.map((entry, index) => (
              <RunEntryRow
                key={entry.seq}
                entry={entry}
                active={index === activeApproval}
                onDecision={(decision, note) =>
                  emit({
                    type: "command",
                    payload: {
                      command: "task.approve",
                      args: { taskId: task.id, decision, note },
                    },
                  })
                }
              />
            ))
          )}
        </div>
      </ScrollArea>

      <footer className="shrink-0 border-t px-4 py-1.5 text-xs text-muted-foreground">
        运行记录 · 可回放
      </footer>
    </div>
  );
}

const CODE =
  "overflow-auto rounded-lg border border-border bg-muted px-3 py-2 font-mono text-xs leading-relaxed";

/** A diff is read by its signs, so the signs get the colours. */
export function DiffLines({ patch }: { patch: string }) {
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

/**
 * The one place a person stops an agent: what it intends to do, where, and
 * room to say something before letting it go on — or sending it back.
 */
function ApprovalCard({
  active,
  request,
  onDecision,
}: {
  active: boolean;
  request: ApprovalRequest;
  onDecision: Decision;
}) {
  const [note, setNote] = useState("");
  const details = request.details as
    | { directory?: unknown; model?: unknown; planInTranscript?: unknown }
    | undefined;
  const directory =
    typeof details?.directory === "string" ? details.directory : null;
  const model = typeof details?.model === "string" ? details.model : null;
  const planInTranscript = details?.planInTranscript === true;

  return (
    <div
      data-follow={active ? "" : undefined}
      className="space-y-2.5 rounded-lg border bg-[color-mix(in_oklch,var(--urgent)_7%,var(--card))] p-3.5 [border-color:color-mix(in_oklch,var(--urgent)_45%,transparent)]"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--urgent)_18%,var(--card))]">
          <ShieldAlert className="size-3 text-urgent-ink" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-5 font-medium text-foreground">
            {active ? "方案等你批准" : "它当时提的方案"} ·{" "}
            {riskLabel(request.risk)}
          </p>
          {active ? (
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {planInTranscript ? "上面是它的方案。" : ""}
              到这里它只读了、没有改。批准后它才能修改文件、执行命令
              {directory ? `,范围是 ${shortenHome(directory)}` : ""}
              。{model ? `它用的模型:${model}。` : ""}
            </p>
          ) : null}
        </div>
      </div>

      {planInTranscript ? null : (
        <div className="max-h-64 overflow-y-auto rounded-md bg-card/80 px-3 py-2">
          <Markdown text={request.summary} />
        </div>
      )}

      {active ? (
        <>
          <Textarea
            value={note}
            rows={2}
            maxLength={4000}
            aria-label="告诉它什么"
            onChange={(event) => setNote(event.target.value)}
            placeholder="有补充或不同意见,写在这里。批准时可不填;要求修改时必须写。"
            className="bg-card/80 text-[13px]"
          />

          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!note.trim()}
              onClick={() => onDecision("request-change", note)}
            >
              要求修改
            </Button>
            <Button size="sm" onClick={() => onDecision("approve", note)}>
              批准并执行
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function RunEntryRow({
  entry,
  active,
  onDecision,
}: {
  entry: RunEntry;
  active: boolean;
  onDecision: Decision;
}) {
  switch (entry.type) {
    case "message":
      return entry.role === "user" ? (
        <div className="flex flex-col items-end gap-1">
          <div className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-secondary px-3 py-2 text-[13px] leading-relaxed">
            {entry.text}
          </div>
          <span className="text-xs text-muted-foreground">
            你 · {entry.at.slice(11, 19)}
          </span>
        </div>
      ) : (
        <div className="flex gap-2.5">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="size-3" />
          </span>
          <div className="min-w-0">
            <Markdown text={entry.text} />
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
            <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted-foreground">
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
          <span className="min-w-0 whitespace-pre-wrap break-words text-muted-foreground">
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
          <ApprovalCard
            active={active}
            request={entry.request}
            onDecision={onDecision}
          />
        );
    case "cost":
      return (
        <div className="text-right text-xs text-muted-foreground">
          {spentLabel(entry.amount, entry.unit)}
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
        <details className="rounded-lg border border-border p-2 text-xs">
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
