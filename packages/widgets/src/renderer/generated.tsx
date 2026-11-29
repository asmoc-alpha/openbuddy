"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Package } from "lucide-react";

import type { GeneratedWidgetSpec, TaskRecord } from "@openbuddy/core/client";
import type { WidgetViewProps } from "../widget-types";
import { StatusGlyph, EmptyState } from "./primitives";
import { taskTypeLabel } from "../data/labels";
import type { WorkspaceRuntime } from "../data/runtime";

/**
 * The interpreter for agent-installed widgets. A spec is data; this one
 * component gives every installed spec its rendering, so "dynamic widgets"
 * never mean dynamic code at render time.
 */

const GeneratedSpecsContext = createContext<GeneratedWidgetSpec[]>([]);

export function GeneratedSpecsProvider({
  specs,
  children,
}: {
  specs: readonly GeneratedWidgetSpec[];
  children: ReactNode;
}) {
  return (
    <GeneratedSpecsContext.Provider value={specs as GeneratedWidgetSpec[]}>
      {children}
    </GeneratedSpecsContext.Provider>
  );
}

export function useGeneratedSpecs(): readonly GeneratedWidgetSpec[] {
  return useContext(GeneratedSpecsContext);
}

function tasksOf(
  spec: GeneratedWidgetSpec,
  runtime: WorkspaceRuntime | undefined,
): TaskRecord[] {
  const tasks = [...(runtime?.tasks ?? [])];
  const source = spec.source.kind === "tasks" ? spec.source : null;
  if (!source) return [];
  const filtered = tasks.filter((task) => {
    if (source.status && !source.status.includes(task.status)) return false;
    if (source.taskType && task.taskType !== source.taskType) return false;
    return true;
  });
  filtered.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  return source.limit ? filtered.slice(0, source.limit) : filtered;
}

function statusCounts(
  tasks: TaskRecord[],
  groupBy: "status" | "taskType",
): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    const key = groupBy === "status" ? task.status : task.taskType;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count);
}

/** One spec, rendered. Props only ever carry a title override. */
export function GeneratedWidgetView({
  spec,
  props,
  runtime,
  emit,
}: {
  spec: GeneratedWidgetSpec;
  props: Record<string, unknown>;
  runtime?: WorkspaceRuntime;
  emit: WidgetViewProps<Record<string, unknown>, unknown>["emit"];
}) {
  const title =
    typeof props.title === "string" && props.title ? props.title : spec.title;

  if (spec.source.kind === "agents") {
    const agents = runtime?.agents ?? [];
    if (agents.length === 0) {
      return (
        <EmptyState icon={Package} title="没有 Agent" description="这个工作台还没有 Agent。" />
      );
    }
    return (
      <div className="h-full overflow-y-auto py-1.5" data-generated-widget={spec.id}>
        <div className="px-4 pb-1.5 text-xs text-muted-foreground">{title}</div>
        {agents.map((agent) => (
          <button
            key={agent.id}
            type="button"
            className="ob-item w-full cursor-pointer text-left"
            onClick={() =>
              emit({
                type: "select",
                payload: { entity: { kind: "agent", id: agent.id, name: agent.name } },
              })
            }
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[13px] font-medium">{agent.name}</span>
              {agent.description ? (
                <span className="truncate text-xs text-muted-foreground">
                  {agent.description}
                </span>
              ) : null}
            </span>
          </button>
        ))}
      </div>
    );
  }

  const tasks = tasksOf(spec, runtime);
  if (spec.view.type === "stats") {
    const groupBy = spec.view.groupBy ?? "status";
    const counts = statusCounts(tasks, groupBy);
    return (
      <div className="h-full overflow-y-auto p-4" data-generated-widget={spec.id}>
        <div className="mb-3 text-xs text-muted-foreground">{title}</div>
        {counts.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">还没有可统计的数据。</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {counts.map(({ key, count }) => (
              <div
                key={key}
                className="rounded-lg border border-border bg-card px-3 py-2.5 shadow-xs"
              >
                <div className="text-xl font-semibold tabular-nums">{count}</div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {groupBy === "status"
                    ? key
                    : taskTypeLabel(key)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="还没有匹配的任务"
        description={`${title}:条件满足时会出现在这里。`}
      />
    );
  }
  return (
    <div className="h-full overflow-y-auto py-1.5" data-generated-widget={spec.id}>
      {tasks.map((task) => (
        <button
          key={task.id}
          type="button"
          className="ob-item w-full cursor-pointer text-left"
          onClick={() =>
            emit({
              type: "select",
              payload: {
                entity: { kind: "task", id: task.id, name: task.title },
              },
            })
          }
        >
          <StatusGlyph status={task.status} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[13px] font-medium">{task.title}</span>
            <span className="truncate text-xs text-muted-foreground">
              {taskTypeLabel(task.taskType)} · {task.updatedAt.slice(5, 16).replace("T", " ")}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Resolves a panel's widget name against the installed specs, if any. */
export function findGeneratedSpec(
  specs: readonly GeneratedWidgetSpec[],
  name: string,
): GeneratedWidgetSpec | undefined {
  return specs.find((spec) => spec.id === name);
}
