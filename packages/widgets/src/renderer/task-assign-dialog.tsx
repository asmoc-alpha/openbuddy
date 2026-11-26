"use client";

import { useState } from "react";

import type { HarnessAgent, TaskRecord, Workspace } from "@openbuddy/core/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { cn } from "@openbuddy/ui/lib/utils";

import type { WorkspaceRuntime } from "../data/runtime";
import {
  AgentAvatar,
  Dot,
  HEALTH,
  Meta,
} from "./primitives";
import { capabilityLabel, connectorLabel, taskTypeLabel } from "../data/labels";

interface Candidate {
  id: string;
  name: string;
  kind: "internal" | "external";
  health: HarnessAgent["health"];
  capabilities: string[];
  detail?: string;
}

export function TaskAssignDialog({
  open,
  onOpenChange,
  task,
  workspace,
  runtime,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord | null;
  workspace: Workspace;
  runtime?: WorkspaceRuntime;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const candidates = new Map<string, Candidate>();
  for (const agent of workspace.agents) {
    candidates.set(agent.id, {
      id: agent.id,
      name: agent.name,
      kind: "internal",
      health: "ok",
      capabilities: [],
      detail:
        typeof agent.model === "string" ? agent.model : agent.model.primary,
    });
  }
  for (const agent of runtime?.agents ?? []) {
    candidates.set(agent.id, {
      id: agent.id,
      name: agent.name,
      kind: agent.kind,
      health: agent.health,
      capabilities: agent.capabilities,
      detail: agent.connectorType ?? agent.description,
    });
  }

  const choose = async (agent: Candidate) => {
    if (!task || !runtime) return;
    setBusyId(agent.id);
    setError(null);
    try {
      await runtime.assignTask(task.id, agent.id);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>分配给 Agent</DialogTitle>
          <DialogDescription>
            {task
              ? `「${task.title}」· ${taskTypeLabel(task.taskType)}`
              : "任务数据尚未加载,请稍后再试。"}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
            {error}
          </p>
        ) : null}

        <ScrollArea className="max-h-80">
          <div className="overflow-hidden rounded-lg border border-border">
            {[...candidates.values()].map((agent) => {
              const unsupported =
                task !== null &&
                agent.capabilities.length > 0 &&
                !agent.capabilities.includes("*") &&
                !agent.capabilities.includes(task.taskType);
              const offline = agent.health !== "ok";
              const busy = busyId !== null;
              const health = HEALTH[agent.health];
              return (
                <button
                  key={agent.id}
                  type="button"
                  disabled={unsupported || offline || busy}
                  onClick={() => void choose(agent)}
                  className="ob-item items-center"
                >
                  <AgentAvatar
                    name={agent.name}
                    external={agent.kind === "external"}
                    status={
                      agent.kind === "external" ? agent.health : undefined
                    }
                    size={22}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] leading-5 font-medium text-foreground">
                        {agent.name}
                      </span>
                      {agent.kind === "external" ? (
                        <span className="shrink-0 rounded-full border border-border px-1.5 py-px text-[11px] font-medium leading-[16px] text-muted-foreground shadow-xs">
                          外部
                        </span>
                      ) : null}
                      {agent.kind === "external" ? (
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          <Dot tone={health.tone} />
                          {health.label}
                        </span>
                      ) : null}
                    </span>
                    <Meta>
                      {unsupported
                        ? `做不了${task ? taskTypeLabel(task.taskType) : ""}这类任务`
                        : offline
                          ? "当前不可用"
                          : agent.detail
                            ? connectorLabel(agent.detail)
                            : agent.capabilities.map(capabilityLabel).join(" · ")}
                    </Meta>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-xs",
                      busyId === agent.id
                        ? "text-muted-foreground"
                        : unsupported || offline
                          ? "text-muted-foreground/70"
                          : "font-medium text-primary",
                    )}
                  >
                    {busyId === agent.id ? "分配中…" : unsupported || offline ? "不可用" : "分配"}
                  </span>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
