"use client";

import { createContext, useContext, type ReactNode } from "react";
import { File, FileDiff, Package, TerminalSquare } from "lucide-react";

import type {
  EntityRef,
  GeneratedWidgetSpec,
  TaskRecord,
} from "@openbuddy/core/client";
import type { WidgetViewProps } from "../widget-types";
import { cn } from "@openbuddy/ui/lib/utils";
import { StatusGlyph, EmptyState, TASK_STATUS } from "./primitives";
import { taskTypeLabel } from "../data/labels";
import { fileFixtures } from "../data/fixtures";
import type { WorkspaceRuntime } from "../data/runtime";
import { Markdown } from "./markdown";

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

/** One renderable row, whatever the data source was. */
export interface GeneratedRow {
  source: "task" | "agent" | "file" | "run";
  /** The primary line: a title, a name, or a one-line summary. */
  primary: string;
  /** The second line: type, location, or where the entry came from. */
  secondary?: string;
  /** Trailing hint: a date or size. */
  meta?: string;
  status?: TaskRecord["status"];
  /** Present when clicking the row has a target to select. */
  entity?: EntityRef;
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

function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

function summarizeRunEntry(
  entryType: "diff" | "terminal",
  summary: string,
  text: string,
): string {
  if (entryType === "diff") return `差异 ${summary}`;
  const firstLine = text.split("\n").find((line) => line.trim() !== "");
  return (firstLine ?? text).slice(0, 90);
}

/** The rows a spec resolves to, against the live runtime (and demo fixtures). */
export function generatedRows(
  spec: GeneratedWidgetSpec,
  runtime: WorkspaceRuntime | undefined,
): GeneratedRow[] {
  if (spec.source.kind === "tasks") {
    return tasksOf(spec, runtime).map((task) => ({
      source: "task",
      primary: task.title,
      secondary: taskTypeLabel(task.taskType),
      meta: dayOf(task.updatedAt),
      status: task.status,
      entity: { kind: "task", id: task.id, name: task.title },
    }));
  }
  if (spec.source.kind === "agents") {
    return (runtime?.agents ?? []).map((agent) => ({
      source: "agent",
      primary: agent.name,
      ...(agent.description ? { secondary: agent.description } : {}),
      entity: { kind: "agent", id: agent.id, name: agent.name },
    }));
  }
  if (spec.source.kind === "files") {
    const source = spec.source;
    const files = fileFixtures
      .filter((fixture) => !source.root || fixture.path.startsWith(source.root))
      .sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt))
      .slice(0, source.limit ?? 50);
    return files.map((fixture) => ({
      source: "file",
      primary: fixture.path.slice(fixture.path.lastIndexOf("/") + 1),
      secondary: fixture.path.includes("/")
        ? fixture.path.slice(0, fixture.path.lastIndexOf("/"))
        : "",
      meta: fixture.meta ?? dayOf(fixture.modifiedAt),
      entity: {
        kind: "file",
        path: fixture.path,
        name: fixture.path.slice(fixture.path.lastIndexOf("/") + 1),
      },
    }));
  }
  // runs: what the followed task actually produced.
  const source = spec.source;
  const run = runtime?.run ?? null;
  const runTask = run
    ? (runtime?.tasks.find((candidate) => candidate.id === run.taskId) ?? null)
    : null;
  const rows: GeneratedRow[] = [];
  for (const entry of run?.entries ?? []) {
    if (entry.type === "diff") {
      if (source.entry && source.entry !== "diff") continue;
      rows.push({
        source: "run",
        primary: summarizeRunEntry("diff", entry.path, entry.patch),
        secondary: "文件差异",
        entity: runTask
          ? { kind: "task", id: runTask.id, name: runTask.title }
          : undefined,
      });
    } else if (entry.type === "terminal") {
      if (source.entry && source.entry !== "terminal") continue;
      rows.push({
        source: "run",
        primary: summarizeRunEntry("terminal", "", entry.text),
        secondary: `终端 · ${entry.stream === "stderr" ? "stderr" : "stdout"}`,
        entity: runTask
          ? { kind: "task", id: runTask.id, name: runTask.title }
          : undefined,
      });
    } else {
      continue;
    }
    if (source.limit && rows.length >= source.limit) break;
  }
  return rows;
}

/** Counts for the stats view. Only ever called with a tasks spec. */
export function generatedStats(
  spec: GeneratedWidgetSpec,
  runtime: WorkspaceRuntime | undefined,
): { key: string; label: string; count: number }[] {
  const groupBy =
    spec.view.type === "stats" ? (spec.view.groupBy ?? "status") : "status";
  const counts = new Map<string, number>();
  for (const task of tasksOf(spec, runtime)) {
    const key = groupBy === "status" ? task.status : task.taskType;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({
      key,
      label:
        groupBy === "status"
          ? (TASK_STATUS[key as TaskRecord["status"]]?.label ?? key)
          : taskTypeLabel(key),
      count,
    }))
    .sort((left, right) => right.count - left.count);
}

/** Substitutes a text view's placeholders. Unknown placeholders stay as-is. */
export function renderTextTemplate(
  spec: GeneratedWidgetSpec,
  runtime: WorkspaceRuntime | undefined,
): string {
  const template = spec.view.type === "text" ? spec.view.template : "";
  const rows = generatedRows(spec, runtime);
  const byGroup = new Map<string, number>();
  for (const row of rows) {
    const key =
      row.source === "task"
        ? (TASK_STATUS[row.status ?? "queued"]?.label ?? "其他")
        : (row.secondary ?? row.source);
    byGroup.set(key, (byGroup.get(key) ?? 0) + 1);
  }
  const byStatusText = [...byGroup.entries()]
    .map(([label, count]) => `${label} ${count}`)
    .join(" · ");
  return template
    .replaceAll("{{count}}", String(rows.length))
    .replaceAll("{{latest}}", rows[0]?.primary ?? "(暂无)")
    .replaceAll("{{byStatus}}", byStatusText);
}

const TABLE_HEADERS: Record<GeneratedWidgetSpec["source"]["kind"], string[]> = {
  tasks: ["任务", "类型", "状态", "时间"],
  agents: ["Agent", "说明"],
  files: ["文件", "位置", "信息"],
  runs: ["内容", "来源"],
};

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
  const rows = generatedRows(spec, runtime);
  const headLabel = (
    <div className="px-4 pb-1.5 text-xs text-muted-foreground">{title}</div>
  );

  if (spec.view.type === "text") {
    return (
      <div
        className="h-full overflow-y-auto px-4 py-3"
        data-generated-widget={spec.id}
      >
        <div className="mb-2 text-xs text-muted-foreground">{title}</div>
        <Markdown text={renderTextTemplate(spec, runtime)} />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="还没有匹配的数据"
        description={`${title}:条件满足时会出现在这里。`}
      />
    );
  }

  if (spec.view.type === "stats") {
    const counts = generatedStats(spec, runtime);
    return (
      <div className="h-full overflow-y-auto p-4" data-generated-widget={spec.id}>
        {headLabel}
        <div className="grid grid-cols-2 gap-2">
          {counts.map(({ key, label, count }) => (
            <div
              key={key}
              className="rounded-lg border border-border bg-card px-3 py-2.5 shadow-xs"
            >
              <div className="text-xl font-semibold tabular-nums">{count}</div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {label}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (spec.view.type === "table") {
    const headers = TABLE_HEADERS[spec.source.kind];
    return (
      <div
        className="h-full overflow-auto px-3 py-2"
        data-generated-widget={spec.id}
      >
        {headLabel}
        <table className="w-full min-w-[300px] border-collapse text-[13px]">
          <thead>
            <tr>
              {headers.map((header) => (
                <th
                  key={header}
                  className="border-b border-border px-2 py-1.5 text-left text-xs font-medium text-muted-foreground"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`${row.primary}-${index}`}
                className={cn(
                  "border-b border-border/60 transition-colors last:border-b-0",
                  row.entity && "cursor-pointer hover:bg-accent/60",
                )}
                onClick={() => {
                  if (row.entity) {
                    emit({ type: "select", payload: { entity: row.entity } });
                  }
                }}
              >
                <td className="whitespace-nowrap px-2 py-1.5 text-foreground">{row.primary}</td>
                {headers.length > 2 ? (
                  <td className="whitespace-nowrap px-2 py-1.5 text-muted-foreground">
                    {row.secondary}
                  </td>
                ) : null}
                {headers.length > 3 ? (
                  <td className="px-2 py-1.5">
                    {row.status ? (
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <StatusGlyph status={row.status} />
                        {TASK_STATUS[row.status].label}
                      </span>
                    ) : null}
                  </td>
                ) : null}
                <td className="px-2 py-1.5 text-right text-xs text-muted-foreground">
                  {row.meta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // list
  return (
    <div className="h-full overflow-y-auto py-1.5" data-generated-widget={spec.id}>
      {headLabel}
      {rows.map((row, index) => (
        <button
          key={`${row.primary}-${index}`}
          type="button"
          className="ob-item w-full cursor-pointer text-left"
          onClick={() => {
            if (row.entity) {
              emit({ type: "select", payload: { entity: row.entity } });
            }
          }}
        >
          {row.source === "task" && row.status ? (
            <StatusGlyph status={row.status} />
          ) : row.source === "run" ? (
            row.secondary?.includes("差异") ? (
              <FileDiff
                className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                strokeWidth={1.6}
              />
            ) : (
              <TerminalSquare
                className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                strokeWidth={1.6}
              />
            )
          ) : row.source === "file" ? (
            <File
              className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.6}
            />
          ) : (
            <span className="size-3.5 shrink-0" />
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[13px] font-medium">{row.primary}</span>
            {row.secondary ? (
              <span className="truncate text-xs text-muted-foreground">
                {row.secondary}
              </span>
            ) : null}
          </span>
          {row.meta ? (
            <span className="shrink-0 text-xs text-muted-foreground">{row.meta}</span>
          ) : null}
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
