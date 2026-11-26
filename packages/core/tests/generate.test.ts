import { describe, expect, it } from "vitest";

import type {
  WidgetManifest,
  WorkspacePlan,
} from "@openbuddy/core";
import { loadWorkspaceSchema } from "@openbuddy/core/node";
import {
  generateWorkspacePlan,
  type PlanModel,
  type PlanModelInput,
  type PlanModelResult,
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
];

function validPlan(): WorkspacePlan {
  return {
    title: "文档工作台",
    layout: {
      rootId: "root",
      nodes: [
        { id: "root", type: "split", direction: "row", children: ["files", "editor"] },
        {
          id: "files",
          type: "panel",
          title: "文档",
          plugin: "file-list",
          props: { source: "docs/" },
        },
        {
          id: "editor",
          type: "panel",
          title: "编辑",
          plugin: "document-editor",
        },
      ],
    },
    agents: [],
  };
}

function invalidPlan(): WorkspacePlan {
  const plan = validPlan();
  (plan.layout.nodes[2] as { plugin: string }).plugin = "nope";
  return plan;
}

class FakeModel implements PlanModel {
  readonly calls: PlanModelInput[] = [];

  constructor(private readonly results: PlanModelResult[]) {}

  async generate(input: PlanModelInput): Promise<PlanModelResult> {
    this.calls.push(input);
    const next = this.results.shift();
    if (!next) throw new Error("no more fake responses");
    return next;
  }
}

function run(model: PlanModel, maxRepairs?: number) {
  return generateWorkspacePlan({
    description: "我主要整理文档和 PPT",
    manifests,
    schema,
    model,
    defaultAgentModel: "claude-sonnet-5",
    now: FIXED_NOW,
    maxRepairs,
  });
}

describe("generateWorkspacePlan", () => {
  it("compiles a valid plan on the first attempt", async () => {
    const model = new FakeModel([{ plan: validPlan() }]);
    const result = await run(model);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.attempts).toBe(1);
    expect(result.compile.workspace.title).toBe("文档工作台");
    expect(model.calls[0]?.system).toContain("不要预设");
    expect(model.calls[0]?.user).toContain("整理文档");
    expect(model.calls[0]?.user).toContain("file-list");
  });

  it("repairs an invalid plan and reports attempts", async () => {
    const model = new FakeModel([
      { plan: invalidPlan(), usage: { inputTokens: 10, outputTokens: 5 } },
      { plan: validPlan(), usage: { inputTokens: 20, outputTokens: 8 } },
    ]);
    const result = await run(model);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.attempts).toBe(2);
    expect(result.usage).toEqual({ inputTokens: 30, outputTokens: 13 });
    expect(model.calls).toHaveLength(2);
    expect(model.calls[1]?.user).toContain("未通过");
    expect(model.calls[1]?.user).toContain("nope");
  });

  it("fails with issues after all repairs", async () => {
    const model = new FakeModel([
      { plan: invalidPlan() },
      { plan: invalidPlan() },
      { plan: invalidPlan() },
    ]);
    const result = await run(model);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("plan-invalid");
    expect(result.attempts).toBe(3);
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it("honors maxRepairs", async () => {
    const model = new FakeModel([{ plan: invalidPlan() }]);
    const result = await run(model, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.attempts).toBe(1);
    expect(model.calls).toHaveLength(1);
  });

  it("propagates model errors", async () => {
    const model: PlanModel = {
      async generate() {
        throw new Error("model unavailable");
      },
    };
    await expect(run(model)).rejects.toThrow("model unavailable");
  });
});
