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
  | { kind: "agents" };

export type GeneratedWidgetView =
  | { type: "list" }
  | { type: "stats"; groupBy?: "status" | "taskType" };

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
    issues.push("source 必填:tasks 或 agents");
  } else if (sourceInput.kind === "tasks") {
    const status = stringArrayOf(sourceInput.status);
    if (status) {
      const unknown = status.filter((item) => !TASK_STATUSES.has(item));
      if (unknown.length > 0) {
        issues.push(`source.status 含未知状态:${unknown.join(", ")}`);
      }
    }
    const limit = sourceInput.limit;
    if (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > LIMIT_MAX)) {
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
  } else {
    issues.push("source.kind 只能是 tasks 或 agents");
  }

  const viewInput = input.view;
  let view: GeneratedWidgetView | null = null;
  if (!isRecord(viewInput)) {
    issues.push("view 必填:list 或 stats");
  } else if (viewInput.type === "list") {
    view = { type: "list" };
  } else if (viewInput.type === "stats") {
    const groupBy = stringOf(viewInput.groupBy);
    if (groupBy === "status" || groupBy === "taskType") {
      view = { type: "stats", groupBy };
    } else if (!groupBy) {
      view = { type: "stats" };
    } else {
      issues.push("view.groupBy 只能是 status 或 taskType");
    }
  } else {
    issues.push("view.type 只能是 list 或 stats");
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
  return {
    name: spec.id,
    displayName: spec.title,
    version: "1.0.0",
    category: "content",
    description: spec.description || "由 Agent 生成的面板。",
    propsSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: TITLE_MAX },
      },
      additionalProperties: false,
    },
    events: ["select"],
    dataDeps: [],
    dataSources: spec.source.kind === "tasks" ? ["task.list"] : ["agent.list"],
    implemented: true,
    generated: true,
  };
}

/** A generated panel may be titled like its plugin, with an override. */
export const GENERATED_WIDGET_TITLE_MAX = TITLE_MAX;
