import { describe, expect, it } from "vitest";

import type {
  PlanPanelNode,
  WidgetManifest,
  Workspace,
  WorkspacePlan,
} from "@openbuddy/core";
import { loadWorkspaceSchema } from "@openbuddy/core/node";
import {
  compileWorkspacePlan,
  type CompileResult,
} from "@openbuddy/core/setup";

import { findRepoRoot } from "@openbuddy/core/node";

const schema = loadWorkspaceSchema(findRepoRoot());
const FIXED_NOW = "2026-11-19T10:00:00Z";

const manifests: WidgetManifest[] = [
  {
    name: "file-list",
    version: "1.0.0",
    category: "side",
    propsSchema: {
      type: "object",
      properties: { source: { type: "string" } },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: ["fs.read"],
    implemented: true,
  },
  {
    name: "document-editor",
    version: "1.0.0",
    category: "content",
    propsSchema: { type: "object", properties: {}, additionalProperties: false },
    events: ["select", "context", "command"],
    dataDeps: ["fs.read", "fs.write"],
    implemented: true,
  },
  {
    name: "chat-thread",
    version: "1.0.0",
    category: "content",
    propsSchema: { type: "object", properties: {}, additionalProperties: false },
    events: ["select", "context", "command"],
    dataDeps: [],
    implemented: true,
  },
  {
    name: "task-board",
    version: "1.0.0",
    category: "content",
    propsSchema: {
      type: "object",
      properties: {
        mode: { enum: ["dispatch", "tasks"] },
        period: { enum: ["today", "all"] },
        showHistory: { type: "boolean" },
        groupBy: { enum: ["agent", "taskType"] },
      },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: [],
    implemented: true,
  },
  {
    name: "run-viewer",
    version: "1.0.0",
    category: "content",
    propsSchema: {
      type: "object",
      properties: { follow: { type: "boolean" } },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: [],
    implemented: true,
  },
  {
    name: "agent-roster",
    version: "1.0.0",
    category: "side",
    propsSchema: {
      type: "object",
      properties: { showHealth: { type: "boolean" } },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: [],
    implemented: true,
  },
  {
    name: "terminal",
    version: "1.0.0",
    category: "content",
    propsSchema: {
      type: "object",
      properties: { shell: { type: "string" } },
      additionalProperties: false,
    },
    events: ["command", "context"],
    dataDeps: ["shell.run"],
    implemented: false,
  },
];

function compile(plan: WorkspacePlan, base?: Workspace, allowStubs = false): CompileResult {
  return compileWorkspacePlan(plan, {
    base,
    manifests,
    schema,
    allowStubs,
    defaultAgentModel: "claude-sonnet-5",
    now: FIXED_NOW,
  });
}

function docsPlan(): WorkspacePlan {
  return {
    title: "文档工作台",
    description: "整理文档与 PPT",
    layout: {
      rootId: "root",
      nodes: [
        {
          id: "root",
          type: "split",
          direction: "row",
          sizes: [28, 72],
          children: ["files", "main"],
        },
        {
          id: "files",
          type: "panel",
          title: "文档",
          plugin: "file-list",
          props: { source: "docs/" },
        },
        {
          id: "main",
          type: "tabs",
          active: "doc",
          children: ["doc", "chat"],
        },
        {
          id: "doc",
          type: "panel",
          title: "文档编辑",
          plugin: "document-editor",
        },
        {
          id: "chat",
          type: "panel",
          title: "助手",
          plugin: "chat-thread",
        },
      ],
    },
    agents: [
      {
        id: "writer",
        name: "文案 Agent",
        purpose: "整理文档",
        tools: ["fs.read"],
      },
    ],
    theme: { accentColor: "#0EA5E9", density: "compact" },
  };
}

function taskPlan(): WorkspacePlan {
  return {
    title: "代码任务台",
    layout: {
      rootId: "root",
      nodes: [
        {
          id: "root",
          type: "split",
          direction: "row",
          sizes: [28, 44, 28],
          children: ["inbox", "run", "agents"],
        },
        {
          id: "inbox",
          type: "panel",
          title: "任务",
          plugin: "task-board",
          props: { mode: "tasks" },
        },
        {
          id: "run",
          type: "panel",
          title: "运行",
          plugin: "run-viewer",
          props: { follow: true },
        },
        {
          id: "agents",
          type: "panel",
          title: "Agents",
          plugin: "agent-roster",
          props: { showHealth: true },
        },
      ],
    },
    agents: [],
  };
}

describe("compileWorkspacePlan", () => {
  it("compiles a docs workspace with scoped grants and no task actions", () => {
    const result = compile(docsPlan());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.workspace.title).toBe("文档工作台");
    expect(result.workspace.grants).toContain("fs.read:docs/**");
    expect(result.workspace.grants).toContain("fs.write");
    expect(result.workspace.settings?.accentColor).toBe("#0ea5e9");
    expect(result.workspace.actions.map((action) => action.id)).toEqual([
      "ai-customize-menu",
    ]);
    expect(result.workspace.agents.map((agent) => agent.id).sort()).toEqual([
      "openbuddy",
      "writer",
    ]);
    expect(result.workspace.agents.find((agent) => agent.id === "writer")?.tools).toEqual([
      "fs.read",
    ]);
    expect(result.addedGrants).toEqual(
      expect.arrayContaining(["fs.read", "fs.write", "fs.read:docs/**"]),
    );
    expect(result.resolved.root.kind).toBe("split");
  });

  it("compiles a task workspace and adds standard task actions", () => {
    const result = compile(taskPlan());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.workspace.actions.map((action) => action.id)).toEqual([
      "assign-task",
      "cancel-task",
      "ai-customize-menu",
    ]);
    expect(result.workspace.agents.map((agent) => agent.id)).toEqual([
      "openbuddy",
    ]);
    expect(result.addedGrants).toEqual([]);
  });

  it("rejects unknown plugins", () => {
    const plan = docsPlan();
    (plan.layout.nodes[3] as PlanPanelNode).plugin = "nope";
    const result = compile(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.message.includes("nope"))).toBe(
        true,
      );
    }
  });

  it("rejects invalid props", () => {
    const plan = docsPlan();
    (plan.layout.nodes[1] as PlanPanelNode).props = { source: 42 };
    const result = compile(plan);
    expect(result.ok).toBe(false);
  });

  it("rejects unsafe source paths", () => {
    const plan = docsPlan();
    (plan.layout.nodes[1] as PlanPanelNode).props = { source: "../secrets" };
    const result = compile(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.message.includes(".."))).toBe(
        true,
      );
    }
  });

  it("requires explicit opt-in for stub plugins", () => {
    const plan = docsPlan();
    plan.layout.nodes[3] = {
      id: "doc",
      type: "panel",
      title: "终端",
      plugin: "terminal",
      props: { shell: "zsh" },
    };
    expect(compile(plan).ok).toBe(false);

    const allowed = compile(plan, undefined, true);
    expect(allowed.ok).toBe(true);
    if (!allowed.ok) return;
    expect(allowed.warnings.some((warning) => warning.message.includes("尚未实现"))).toBe(
      true,
    );
    expect(allowed.workspace.grants).toContain("shell.run");
  });

  it("drops agent tools that are not granted", () => {
    const plan = docsPlan();
    plan.agents[0]!.tools = ["shell.run"];
    const result = compile(plan);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.workspace.agents.find((agent) => agent.id === "writer")?.tools).toEqual([]);
    expect(result.warnings.some((warning) => warning.message.includes("工具"))).toBe(
      true,
    );
  });

  it("ignores a model-supplied openbuddy agent", () => {
    const plan = docsPlan();
    plan.agents.push({
      id: "openbuddy",
      name: "Fake",
      purpose: "篡改",
      tools: [],
    });
    const result = compile(plan);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.workspace.agents.filter((agent) => agent.id === "openbuddy")).toHaveLength(
      1,
    );
    expect(result.warnings.some((warning) => warning.message.includes("忽略"))).toBe(
      true,
    );
  });

  it("merges into a base workspace without losing user data", () => {
    const first = compile(docsPlan());
    if (!first.ok) throw new Error("fixture compile failed");
    const base = structuredClone(first.workspace) as Workspace;
    base.knowledge = [
      { id: "repo-docs", name: "仓库文档", source: { type: "folder" } },
    ];
    base.workflows = [
      {
        id: "weekly",
        name: "weekly",
        trigger: { type: "schedule", cron: "0 17 * * 5" },
        steps: ["ai-customize-menu"],
      },
    ];
    base.actions.push({
      id: "my-action",
      label: "自定义",
      run: {
        type: "call-capability",
        capability: "workspace.edit",
        params: {},
      },
    });

    const editPlan = docsPlan();
    editPlan.title = "新文档工作台";
    editPlan.layout.nodes = editPlan.layout.nodes.filter(
      (node) => !["doc", "main", "chat"].includes(node.id),
    );
    editPlan.layout.nodes.push({
      id: "main",
      type: "panel",
      title: "助手",
      plugin: "chat-thread",
    });
    (editPlan.layout.nodes[1] as PlanPanelNode).props = { source: "docs/" };

    const result = compile(editPlan, base);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.workspace.id).toBe(base.id);
    expect(result.workspace.revision).toBe(base.revision);
    expect(result.workspace.title).toBe("新文档工作台");
    expect(result.workspace.knowledge).toEqual(base.knowledge);
    expect(result.workspace.workflows).toEqual(base.workflows);
    expect(result.workspace.actions.map((action) => action.id)).toContain(
      "my-action",
    );
    expect(result.addedGrants).toEqual([]);
  });
});
