import type { WidgetManifest } from "./types/registry";

/**
 * A widget an agent produced. It is data, not code: the platform renders it
 * with one interpreter, so an install needs no rebuild and can never execute
 * anything. The shape is deliberately small — a data source and a view.
 */

export type GeneratedWidgetSource =
  | {
      kind: "tasks";
      status?: string[];
      taskType?: string;
      limit?: number;
    }
  | { kind: "agents" }
  | { kind: "files"; root?: string; limit?: number }
  | { kind: "runs"; entry?: "diff" | "terminal"; limit?: number };

export type GeneratedWidgetView =
  | { type: "list" }
  | { type: "stats"; groupBy?: "status" | "taskType" }
  | { type: "table" }
  | { type: "text"; template: string };

export interface GeneratedWidgetSpec {
  /** Reserved prefix keeps generated ids away from the built-in vocabulary. */
  id: string;
  title: string;
  description?: string;
  source: GeneratedWidgetSource;
  view: GeneratedWidgetView;
}

export const GENERATED_WIDGET_ID = /^gen-[a-z0-9-]{1,40}$/;

const TASK_STATUSES = new Set([
  "queued",
  "assigned",
  "running",
  "waiting-approval",
  "done",
  "failed",
  "cancelled",
]);

const TITLE_MAX = 30;
const DESCRIPTION_MAX = 200;
const LIMIT_MAX = 50;
const FILES_LIMIT_MAX = 100;
const RUNS_LIMIT_MAX = 100;
const TEMPLATE_MAX = 600;

export interface ParsedGeneratedWidget {
  ok: true;
  spec: GeneratedWidgetSpec;
}

export interface RejectedGeneratedWidget {
  ok: false;
  issues: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function stringArrayOf(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  if (!value.every((item) => typeof item === "string")) return undefined;
  return value as string[];
}

function boundedLimit(
  value: unknown,
  max: number,
): number | undefined | "invalid" {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
    return "invalid";
  }
  return value;
}

/** Tolerant parse: everything wrong is reported, nothing is guessed. */
export function parseGeneratedWidget(
  input: unknown,
): ParsedGeneratedWidget | RejectedGeneratedWidget {
  const issues: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, issues: ["规格必须是对象"] };
  }

  const id = stringOf(input.id);
  if (!id || !GENERATED_WIDGET_ID.test(id)) {
    issues.push("id 必须以 gen- 开头,后接小写字母、数字或连字符(最长 40 字符)");
  }

  const title = stringOf(input.title)?.trim();
  if (!title || title.length > TITLE_MAX) {
    issues.push(`title 必填,不超过 ${TITLE_MAX} 个字符`);
  }

  const description = stringOf(input.description)?.trim() ?? "";
  if (description.length > DESCRIPTION_MAX) {
    issues.push(`description 最长 ${DESCRIPTION_MAX} 个字符`);
  }

  const sourceInput = input.source;
  let source: GeneratedWidgetSource | null = null;
  if (!isRecord(sourceInput)) {
    issues.push("source 必填:tasks / agents / files / runs");
  } else if (sourceInput.kind === "tasks") {
    const status = stringArrayOf(sourceInput.status);
    if (status) {
      const unknown = status.filter((item) => !TASK_STATUSES.has(item));
      if (unknown.length > 0) {
        issues.push(`source.status 含未知状态:${unknown.join(", ")}`);
      }
    }
    const limit = boundedLimit(sourceInput.limit, LIMIT_MAX);
    if (limit === "invalid") {
      issues.push(`source.limit 必须是 1 到 ${LIMIT_MAX} 的整数`);
    }
    source = {
      kind: "tasks",
      ...(status ? { status } : {}),
      ...(stringOf(sourceInput.taskType)
        ? { taskType: stringOf(sourceInput.taskType) }
        : {}),
      ...(typeof limit === "number" ? { limit } : {}),
    };
  } else if (sourceInput.kind === "agents") {
    source = { kind: "agents" };
  } else if (sourceInput.kind === "files") {
    const root = stringOf(sourceInput.root);
    if (root && root.length > 80) {
      issues.push("source.root 最长 80 个字符");
    }
    const limit = boundedLimit(sourceInput.limit, FILES_LIMIT_MAX);
    if (limit === "invalid") {
      issues.push(`source.limit 必须是 1 到 ${FILES_LIMIT_MAX} 的整数`);
    }
    source = {
      kind: "files",
      ...(root ? { root } : {}),
      ...(typeof limit === "number" ? { limit } : {}),
    };
  } else if (sourceInput.kind === "runs") {
    const entry = stringOf(sourceInput.entry);
    if (entry && entry !== "diff" && entry !== "terminal") {
      issues.push("source.entry 只能是 diff 或 terminal");
    }
    const limit = boundedLimit(sourceInput.limit, RUNS_LIMIT_MAX);
    if (limit === "invalid") {
      issues.push(`source.limit 必须是 1 到 ${RUNS_LIMIT_MAX} 的整数`);
    }
    source = {
      kind: "runs",
      ...(entry ? { entry: entry as "diff" | "terminal" } : {}),
      ...(typeof limit === "number" ? { limit } : {}),
    };
  } else {
    issues.push("source.kind 只能是 tasks / agents / files / runs");
  }

  const viewInput = input.view;
  let view: GeneratedWidgetView | null = null;
  if (!isRecord(viewInput)) {
    issues.push("view 必填:list / stats / table / text");
  } else if (viewInput.type === "list") {
    view = { type: "list" };
  } else if (viewInput.type === "table") {
    view = { type: "table" };
  } else if (viewInput.type === "stats") {
    const groupBy = stringOf(viewInput.groupBy);
    if (groupBy === "status" || groupBy === "taskType") {
      view = { type: "stats", groupBy };
    } else if (!groupBy) {
      view = { type: "stats" };
    } else {
      issues.push("view.groupBy 只能是 status 或 taskType");
    }
  } else if (viewInput.type === "text") {
    const template = stringOf(viewInput.template)?.trim();
    if (!template) {
      issues.push("view.template 必填(text 视图)");
    } else if (template.length > TEMPLATE_MAX) {
      issues.push(`view.template 最长 ${TEMPLATE_MAX} 个字符`);
    } else {
      view = { type: "text", template };
    }
  } else {
    issues.push("view.type 只能是 list / stats / table / text");
  }

  // Counts only make sense over tasks; other sources fall back to a list.
  if (
    view?.type === "stats" &&
    source?.kind !== "tasks" &&
    source !== null
  ) {
    issues.push("view.stats 只支持 tasks 数据源");
  }

  if (issues.length > 0 || !source || !view || !title || !id) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    spec: {
      id,
      title,
      ...(description ? { description } : {}),
      source,
      view,
    },
  };
}

/** The manifest a generated spec contributes to the vocabulary. */
export function generatedWidgetManifest(spec: GeneratedWidgetSpec): WidgetManifest {
  const dataSources =
    spec.source.kind === "tasks"
      ? ["task.list"]
      : spec.source.kind === "agents"
        ? ["agent.list"]
        : spec.source.kind === "files"
          ? ["fs.list"]
          : ["task.run"];
  return {
    name: spec.id,
    displayName: spec.title,
    version: "1.0.0",
    protocolVersion: "1.0",
    kind: "viewer",
    role: "content",
    category: "content",
    description: spec.description || "由 Agent 生成的面板。",
    whenToUse: [spec.description || "由 Agent 按这句话生成的面板"],
    keywords: [spec.source.kind, "generated", spec.id.replace(/^gen-/, "")],
    placement: { regions: ["app.main", "app.sidebar"], role: "content" },
    presence: { mode: "persistent" },
    propsSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: TITLE_MAX },
      },
      additionalProperties: false,
    },
    events: ["select"],
    dataDeps: [],
    dataSources,
    implemented: true,
    generated: true,
  };
}

/** A generated panel may be titled like its plugin, with an override. */
export const GENERATED_WIDGET_TITLE_MAX = TITLE_MAX;
