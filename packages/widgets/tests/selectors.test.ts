import { describe, expect, it } from "vitest";

import {
  validateWorkspace,
  type ResolvedPanel,
  type Workspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
  loadWorkspaceTemplates,
} from "@openbuddy/core/node";

import type {
  HarnessAgent,
  TaskRecord,
  TaskRun,
} from "@openbuddy/core";

import {
  selectAgentRosterData,
  selectDiffViewData,
  selectFileTreeData,
  selectChatThreadData,
  selectDailyBriefingData,
  selectDayBriefData,
  selectFileListData,
  selectRunViewerData,
  selectTaskBoardData,
  selectTaskInboxData,
  selectTerminalViewData,
  selectTodayInboxData,
} from "../src/data/selectors";
import type { WorkspaceRuntime } from "../src/data/runtime";
import { widgetRegistry } from "@openbuddy/core/vocabulary";

const repoRoot = findRepoRoot();
const schema = loadWorkspaceSchema(repoRoot);
const examples = loadWorkspaceExamples(repoRoot);

function exampleWorkspace(id: string): Workspace {
  const example = examples.find((candidate) => candidate.id === id);
  if (!example) throw new Error(`missing example ${id}`);
  const result = validateWorkspace(example.raw, {
    schema,
    registry: widgetRegistry,
  });
  if (!result.ok) throw new Error(`${id} failed validation`);
  return result.workspace;
}

function panel(
  props: Record<string, unknown>,
  id = "fixture-panel",
): ResolvedPanel {
  return {
    kind: "panel",
    id,
    title: id,
    widget: "fixture",
    props,
    status: "ready",
    diagnostics: [],
  };
}

const dailyOffice = loadWorkspaceTemplates(repoRoot).find(
  (template) => template.id === "daily-office-v1",
);

function dailyOfficeWorkspace(): Workspace {
  if (!dailyOffice) throw new Error("daily-office-v1 template missing");
  const result = validateWorkspace(dailyOffice.raw, {
    schema,
    registry: widgetRegistry,
  });
  if (!result.ok) throw new Error("daily-office-v1 failed validation");
  return result.workspace;
}

describe("selectFileListData", () => {
  it("filters and groups light-office documents by week", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectFileListData({
      workspace,
      panel: panel({
        source: "docs/",
        filter: ["*.pptx", "*.docx", "*.pdf"],
        groupBy: "week",
      }),
    });

    expect(data.empty).toBe(false);
    expect(data.entries).toHaveLength(5);
    expect(data.groups).toHaveLength(4);
    expect(data.groups[0]?.entries[0]?.path).toBe(
      "docs/2026/Q3 产品路线图.pptx",
    );
    expect(
      data.entries.every((entry) => entry.path.startsWith("docs/")),
    ).toBe(true);
  });

  it("filters video assets and renders thumbnail cards", () => {
    const workspace = exampleWorkspace("video");
    const data = selectFileListData({
      workspace,
      panel: panel({
        source: "media/",
        filter: ["video/*"],
        defaultSort: "recent",
        card: "thumbnail",
      }),
    });

    expect(data.card).toBe("thumbnail");
    expect(data.entries.map((entry) => entry.kind)).toEqual(["video", "video"]);
    expect(data.groups).toHaveLength(1);
  });

  it("sorts by name when requested", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectFileListData({
      workspace,
      panel: panel({ source: "docs/brand/", defaultSort: "name" }),
    });
    expect(data.entries).toHaveLength(1);
  });

  it("reports an empty state for unmatched sources", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectFileListData({
      workspace,
      panel: panel({ source: "archive/2024/" }),
    });
    expect(data.empty).toBe(true);
  });
});

describe("daily-office day selectors", () => {
  it("derives past / next / later from the fixed demo clock", () => {
    const data = selectDayBriefData();

    expect(data.nowLabel).toBe("11:20");
    expect(data.meetings.map((meeting) => meeting.state)).toEqual([
      "past",
      "next",
      "later",
    ]);
    expect(data.next).toEqual({
      time: "14:00",
      title: "季度汇报评审",
      remaining: "还有 2 小时 40 分",
    });
    // 11:20 sits 140 min into a 09:00–18:30 window.
    expect(data.nowPosition).toBeCloseTo(24.56, 1);
    expect(data.meetings[0]?.position).toBeCloseTo(10.53, 1);
  });

  it("puts meetings on the agenda spine, not in the pending lists", () => {
    const workspace = dailyOfficeWorkspace();
    const data = selectTodayInboxData({ workspace, panel: panel({}) });

    expect(data.agenda).toHaveLength(3);
    expect(data.agenda.map((entry) => entry.time)).toEqual([
      "10:00",
      "14:00",
      "16:30",
    ]);
    expect(data.groups.map((group) => group.key)).toEqual([
      "decisions",
      "deadlines",
    ]);
    expect(data.openCount).toBe(4);
    expect(data.total).toBe(7);
    expect(data.sources).toEqual(["日历", "邮件"]);
  });

  it("reports a missing calendar grant instead of hiding the gap", () => {
    const workspace = { ...dailyOfficeWorkspace(), grants: [] };
    const data = selectTodayInboxData({ workspace, panel: panel({}) });
    expect(data.sources).toEqual(["未接入数据源"]);
  });

  it("builds the morning sheet from the same agenda", () => {
    const data = selectDailyBriefingData();
    expect(data.agenda.map((entry) => entry.title)).toEqual([
      "产品周会",
      "季度汇报评审",
      "供应商沟通",
    ]);
    expect(data.deadlineCount).toBe(2);
    expect(data.decisionCount).toBe(2);
  });
});

describe("selectChatThreadData", () => {
  it("resolves the attached panel title and knowledge names", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectChatThreadData({
      workspace,
      panel: panel({
        attachTo: "slide",
        knowledge: ["brand-assets", "writing-style"],
      }),
    });

    expect(data.attachedPanelTitle).toBe("幻灯片");
    expect(data.knowledge.map((base) => base.name)).toEqual([
      "品牌素材库",
      "公文风格指南",
    ]);
    expect(data.messages).toHaveLength(3);
  });
});

describe("selectAgentRosterData", () => {
  it("maps agents with model fallback, approval, and provenance", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectAgentRosterData({
      workspace,
      panel: panel({}),
    });

    expect(data.agents.map((agent) => agent.id)).toEqual([
      "layout-agent",
      "deck-writer",
      "filer-agent",
    ]);
    const layout = data.agents[0];
    expect(layout?.primaryModel).toBe("gpt-4o");
    expect(layout?.fallbackModel).toBe("glm-4.7");
    expect(layout?.approval).toBe("ask");
    expect(layout?.provenance?.by).toBe("ai");
    expect(layout?.knowledgeNames).toEqual(["品牌素材库"]);
    expect(data.showCost).toBe(false);
  });

  it("honors showCost for the video workspace", () => {
    const workspace = exampleWorkspace("video");
    const data = selectAgentRosterData({
      workspace,
      panel: panel({ showCost: true }),
    });
    expect(data.showCost).toBe(true);
    expect(data.agents[0]?.maxCostPerTask).toBe(2);
  });
});

function task(
  id: string,
  status: TaskRecord["status"],
  assigneeAgentId?: string,
): TaskRecord {
  return {
    id,
    workspaceId: "coding-war-room",
    title: `任务 ${id}`,
    taskType: "code-change",
    status,
    ...(assigneeAgentId ? { assigneeAgentId } : {}),
    entityRefs: [],
    createdAt: "2026-11-18T10:00:00Z",
    updatedAt: "2026-11-18T10:00:00Z",
    provenance: { requestedBy: "user" },
  };
}

const externalAgent: HarnessAgent = {
  id: "claude-code",
  name: "Claude Code",
  kind: "external",
  connectorType: "claude-code-cli",
  health: "ok",
  capabilities: ["code-change"],
};

function runtimeWith(
  overrides: Partial<WorkspaceRuntime> = {},
): WorkspaceRuntime {
  return {
    tasks: [],
    agents: [externalAgent],
    run: null,
    selectedTaskId: null,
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

describe("selectTaskInboxData", () => {
  it("groups runtime tasks for the war room", () => {
    const workspace = exampleWorkspace("coding");
    const runtime = runtimeWith({
      tasks: [
        task("t1", "running", "claude-code"),
        task("t2", "waiting-approval", "claude-code"),
        task("t3", "queued"),
        task("t4", "done", "claude-code"),
      ],
    });

    const data = selectTaskInboxData({
      workspace,
      panel: panel({ mode: "tasks", period: "all", showHistory: true }),
      runtime,
    });

    expect(data.mode).toBe("tasks");
    expect(data.groups.map((group) => group.key)).toEqual([
      "running",
      "waiting",
      "queued",
      "history",
    ]);
    expect(data.groups[0]?.tasks[0]?.assigneeName).toBe("Claude Code");
    expect(data.groups[2]?.tasks[0]?.unassigned).toBe(true);
    expect(data.total).toBe(4);
  });

  it("hides history unless requested", () => {
    const workspace = exampleWorkspace("coding");
    const runtime = runtimeWith({ tasks: [task("t1", "done")] });
    const data = selectTaskInboxData({
      workspace,
      panel: panel({ mode: "tasks" }),
      runtime,
    });
    expect(data.total).toBe(0);
  });
});

describe("selectRunViewerData", () => {
  it("resolves the selected run and agent name", () => {
    const workspace = exampleWorkspace("coding");
    const run: TaskRun = {
      taskId: "t1",
      agentId: "claude-code",
      connectorType: "claude-code-cli",
      state: "running",
      entries: [
        {
          seq: 1,
          at: "2026-11-18T10:00:01Z",
          type: "message",
          role: "assistant",
          text: "开始修复。",
        },
      ],
      artifacts: [],
      lastSeq: 1,
    };
    const data = selectRunViewerData({
      workspace,
      panel: panel({}),
      runtime: runtimeWith({ tasks: [task("t1", "running", "claude-code")], run }),
    });

    expect(data.task?.id).toBe("t1");
    expect(data.agentName).toBe("Claude Code");
    expect(data.run?.entries).toHaveLength(1);
  });

  it("returns an empty reason when no task is selected", () => {
    const workspace = exampleWorkspace("coding");
    const data = selectRunViewerData({
      workspace,
      panel: panel({}),
      runtime: runtimeWith(),
    });
    expect(data.run).toBeNull();
    expect(data.emptyReason).toBeTruthy();
  });
});

describe("selectAgentRosterData with runtime agents", () => {
  it("lists external agents with health", () => {
    const workspace = exampleWorkspace("coding");
    const data = selectAgentRosterData({
      workspace,
      panel: panel({ showHealth: true }),
      runtime: runtimeWith(),
    });
    expect(data.externalAgents).toHaveLength(1);
    expect(data.externalAgents[0]?.health).toBe("ok");
    expect(data.showHealth).toBe(true);
  });
});

describe("selectTaskBoardData", () => {
  it("groups light-office dispatch rules by agent and keeps an unassigned column", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectTaskBoardData({
      workspace,
      panel: panel({ groupBy: "agent" }),
    });

    expect(data.columns.map((column) => column.label)).toContain("待分派");
    const layoutColumn = data.columns.find(
      (column) => column.id === "layout-agent",
    );
    expect(layoutColumn?.cards.map((card) => card.taskType)).toEqual([
      "layout",
    ]);
    expect(data.totalRules).toBe(3);
  });

  it("groups video rules by task type", () => {
    const workspace = exampleWorkspace("video");
    const data = selectTaskBoardData({
      workspace,
      panel: panel({ groupBy: "taskType" }),
    });
    expect(data.groupBy).toBe("taskType");
    expect(data.columns.map((column) => column.id)).toEqual([
      "transcribe",
      "rough-cut",
      "*",
    ]);
  });

  it("reports an empty board", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectTaskBoardData({
      workspace: { ...workspace, dispatch: [] },
      panel: panel({}),
    });
    expect(data.totalRules).toBe(0);
    expect(data.columns).toEqual([]);
  });
});
describe("selectDiffViewData", () => {
  const runWithDiffs: TaskRun = {
    taskId: "t1",
    agentId: "claude-code",
    connectorType: "claude-code-cli",
    state: "done",
    entries: [
      { seq: 1, at: "2026-11-18T10:00:01Z", type: "diff", path: "src/a.ts", patch: "@@ -1 +1 @@\n-a\n+b" },
      { seq: 2, at: "2026-11-18T10:00:02Z", type: "terminal", stream: "stdout", text: "ok" },
    ],
    artifacts: [],
    lastSeq: 2,
  };

  it("collects the diffs a run produced", () => {
    const workspace = exampleWorkspace("coding");
    const data = selectDiffViewData({
      workspace,
      panel: panel({}),
      runtime: runtimeWith({
        tasks: [task("t1", "done", "claude-code")],
        run: runWithDiffs,
      }),
    });
    expect(data.empty).toBe(false);
    expect(data.diffs.map((diff) => diff.path)).toEqual(["src/a.ts"]);
    expect(data.taskTitle).toBe("任务 t1");
  });

  it("explains itself when no run is selected", () => {
    const workspace = exampleWorkspace("coding");
    const data = selectDiffViewData({
      workspace,
      panel: panel({}),
      runtime: runtimeWith(),
    });
    expect(data.empty).toBe(true);
    expect(data.emptyReason).toContain("选择");
  });
});

describe("selectTerminalViewData", () => {
  it("replays terminal lines in order, flagging stderr", () => {
    const workspace = exampleWorkspace("coding");
    const data = selectTerminalViewData({
      workspace,
      panel: panel({}),
      runtime: runtimeWith({
        tasks: [task("t1", "running", "claude-code")],
        run: {
          taskId: "t1",
          agentId: "claude-code",
          connectorType: "claude-code-cli",
          state: "running",
          entries: [
            { seq: 1, at: "2026-11-18T10:00:01Z", type: "terminal", stream: "stdout", text: "$ pnpm lint" },
            { seq: 2, at: "2026-11-18T10:00:02Z", type: "terminal", stream: "stderr", text: "warn: deprecated" },
          ],
          artifacts: [],
          lastSeq: 2,
        },
      }),
    });
    expect(data.lines.map((line) => line.stream)).toEqual(["stdout", "stderr"]);
    expect(data.lines[1]?.text).toContain("deprecated");
  });
});

describe("selectFileTreeData", () => {
  it("folds the file library into directories under a root", () => {
    const workspace = exampleWorkspace("light-office");
    const data = selectFileTreeData({
      workspace,
      panel: panel({ root: "docs/" }),
    });
    expect(data.empty).toBe(false);
    expect(data.fileCount).toBeGreaterThan(0);
    expect(data.nodes.every((node) => node.kind === "dir")).toBe(true);
    const year = data.nodes[0]?.children?.[0];
    expect(year?.name).toBe("2026");
  });

  it("drops files matching an ignore pattern", () => {
    const workspace = exampleWorkspace("light-office");
    const all = selectFileTreeData({ workspace, panel: panel({}) });
    const pruned = selectFileTreeData({
      workspace,
      panel: panel({ ignore: ["复盘"] }),
    });
    expect(pruned.fileCount).toBeLessThan(all.fileCount);
  });
});
