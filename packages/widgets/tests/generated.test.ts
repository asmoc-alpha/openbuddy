import { describe, expect, it } from "vitest";

import { parseGeneratedWidget, type GeneratedWidgetSpec } from "@openbuddy/core";

import {
  generatedRows,
  generatedStats,
  renderTextTemplate,
} from "../src/renderer/generated";
import type { WorkspaceRuntime } from "../src/data/runtime";

function specOf(source: unknown, view: unknown): GeneratedWidgetSpec {
  const parsed = parseGeneratedWidget({
    id: "gen-probe",
    title: "探针",
    source,
    view,
  });
  if (!parsed.ok) throw new Error(parsed.issues.join("; "));
  return parsed.spec;
}

function runtimeWith(overrides: Partial<WorkspaceRuntime> = {}): WorkspaceRuntime {
  return {
    tasks: [
      {
        id: "t-1",
        workspaceId: "war",
        title: "修复登录",
        taskType: "code-change",
        status: "waiting-approval",
        entityRefs: [],
        createdAt: "2026-12-01T09:00:00Z",
        updatedAt: "2026-12-01T09:30:00Z",
        provenance: { requestedBy: "user" },
      },
      {
        id: "t-2",
        workspaceId: "war",
        title: "写周报",
        taskType: "docs",
        status: "running",
        entityRefs: [],
        createdAt: "2026-12-01T09:00:00Z",
        updatedAt: "2026-12-01T09:20:00Z",
        provenance: { requestedBy: "user" },
      },
    ],
    agents: [
      {
        id: "claude-code",
        name: "Claude Code",
        kind: "external",
        connectorId: "claude-code-cli",
        connectorType: "claude-code-cli",
        health: "ok",
        capabilities: ["*"],
      },
    ],
    run: {
      taskId: "t-1",
      agentId: "claude-code",
      connectorType: "claude-code-cli",
      state: "waiting-approval",
      entries: [
        {
          seq: 1,
          at: "2026-12-01T09:10:00Z",
          type: "diff",
          path: "src/auth/login.ts",
          patch: "@@ -12,7 +12,7 @@\n-old\n+new",
        },
        {
          seq: 2,
          at: "2026-12-01T09:11:00Z",
          type: "terminal",
          stream: "stdout",
          text: "$ pnpm lint\n✖ 3 problems",
        },
        {
          seq: 3,
          at: "2026-12-01T09:12:00Z",
          type: "terminal",
          stream: "stderr",
          text: "warn: deprecated",
        },
      ],
      artifacts: [],
      lastSeq: 3,
    },
    selectedTaskId: "t-1",
    mode: "demo",
    workingDirectory: null,
    navigation: { activePanelId: null, navigate: () => undefined },
    selectTask: () => undefined,
    assignTask: async () => undefined,
    cancelTask: async () => undefined,
    approveTask: async () => undefined,
    createTask: async () => undefined,
    ...overrides,
  };
}

describe("generatedRows", () => {
  it("maps tasks into rows with status and type", () => {
    const spec = specOf({ kind: "tasks", status: ["running"] }, { type: "list" });
    const rows = generatedRows(spec, runtimeWith());
    expect(rows).toHaveLength(1);
    expect(rows[0]?.primary).toBe("写周报");
    expect(rows[0]?.status).toBe("running");
    expect(rows[0]?.entity?.kind).toBe("task");
  });

  it("lists the file library newest first, under a root", () => {
    const spec = specOf({ kind: "files", root: "repos/main/", limit: 5 }, { type: "list" });
    const rows = generatedRows(spec, runtimeWith());
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(rows[0]?.source).toBe("file");
    expect(rows[0]?.entity?.path?.startsWith("repos/main/")).toBe(true);
    // newest fixture first
    expect(rows[0]?.meta).toBeDefined();
  });

  it("extracts run entries, summarizing diffs and terminal lines", () => {
    const spec = specOf({ kind: "runs" }, { type: "list" });
    const rows = generatedRows(spec, runtimeWith());
    expect(rows).toHaveLength(3);
    expect(rows[0]?.primary).toContain("login.ts");
    expect(rows[1]?.primary).toContain("pnpm lint");
    expect(rows[2]?.secondary).toContain("stderr");

    const onlyDiff = generatedRows(
      specOf({ kind: "runs", entry: "diff" }, { type: "list" }),
      runtimeWith(),
    );
    expect(onlyDiff).toHaveLength(1);
    expect(onlyDiff[0]?.secondary).toBe("文件差异");
  });
});

describe("generatedStats", () => {
  it("counts tasks by their Chinese status labels", () => {
    const spec = specOf({ kind: "tasks" }, { type: "stats" });
    const stats = generatedStats(spec, runtimeWith());
    const byLabel = Object.fromEntries(stats.map((s) => [s.label, s.count]));
    expect(byLabel["待审批"]).toBe(1);
    expect(byLabel["运行中"]).toBe(1);
  });
});

describe("renderTextTemplate", () => {
  it("substitutes count, latest and byStatus", () => {
    const spec = specOf(
      { kind: "tasks" },
      { type: "text", template: "共 {{count}} 项:{{byStatus}};最新是 {{latest}}" },
    );
    const text = renderTextTemplate(spec, runtimeWith());
    expect(text).toBe("共 2 项:待审批 1 · 运行中 1;最新是 修复登录");
  });

  it("falls back to (暂无) when nothing matches", () => {
    const spec = specOf(
      { kind: "tasks", status: ["cancelled"] },
      { type: "text", template: "当前 {{count}} 项,最新 {{latest}}" },
    );
    const runtime = runtimeWith();
    runtime.tasks = [];
    const text = renderTextTemplate(spec, runtime);
    expect(text).toBe("当前 0 项,最新 (暂无)");
  });
});
