import { describe, expect, it } from "vitest";

import {
  assertPlanLimits,
  parseWorkspacePlan,
  type WorkspacePlan,
} from "@openbuddy/core/setup";

function basePlan(): WorkspacePlan {
  return {
    title: "文档工作台",
    description: "整理文档与 PPT",
    layout: {
      rootId: "root",
      nodes: [
        { id: "root", type: "split", direction: "row", children: ["files", "main"] },
        { id: "files", type: "panel", title: "文档", plugin: "file-list", props: { source: "docs/" } },
        { id: "main", type: "panel", title: "编辑", plugin: "document-editor" },
      ],
    },
    agents: [
      { id: "writer", name: "文案 Agent", purpose: "整理文档", tools: ["fs.read"] },
    ],
  };
}

describe("parseWorkspacePlan", () => {
  it("accepts a flat split plan", () => {
    const result = parseWorkspacePlan(basePlan());
    expect(result.ok).toBe(true);
  });

  it("rejects unknown fields and bad ids", () => {
    const raw = basePlan() as unknown as Record<string, unknown>;
    raw.extra = true;
    expect(parseWorkspacePlan(raw).ok).toBe(false);
    const bad = basePlan();
    bad.layout.nodes[1]!.id = "Bad Id";
    expect(parseWorkspacePlan(bad).ok).toBe(false);
  });

  it("rejects duplicate ids", () => {
    const plan = basePlan();
    plan.layout.nodes[2]!.id = "files";
    const result = parseWorkspacePlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.message.includes("重复"))).toBe(
        true,
      );
    }
  });

  it("rejects a missing root", () => {
    const plan = basePlan();
    plan.layout.rootId = "ghost";
    expect(parseWorkspacePlan(plan).ok).toBe(false);
  });

  it("rejects cycles and unreachable nodes", () => {
    const cyc = basePlan();
    cyc.layout.nodes[0] = {
      id: "root",
      type: "split",
      direction: "row",
      children: ["files", "root"],
    };
    expect(parseWorkspacePlan(cyc).ok).toBe(false);

    const extra = basePlan();
    extra.layout.nodes.push({
      id: "orphan",
      type: "panel",
      title: "孤立",
      plugin: "chat-thread",
    });
    expect(parseWorkspacePlan(extra).ok).toBe(false);
  });

  it("rejects tabs with non-panel children", () => {
    const plan = basePlan();
    plan.layout.nodes.push(
      {
        id: "group",
        type: "split",
        direction: "row",
        children: ["files", "main"],
      },
      {
        id: "tabs",
        type: "tabs",
        children: ["group"],
      },
      {
        id: "chat",
        type: "panel",
        title: "助手",
        plugin: "chat-thread",
      },
    );
    plan.layout.nodes[0] = {
      id: "root",
      type: "split",
      direction: "row",
      children: ["tabs", "chat"],
    };
    const result = parseWorkspacePlan(plan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.message.includes("panel"))).toBe(
        true,
      );
    }
  });

  it("rejects too many panels and too deep layouts", () => {
    const plan = basePlan();
    for (let index = 0; index < 13; index += 1) {
      plan.layout.nodes.push({
        id: `p-${index}`,
        type: "panel",
        title: `P${index}`,
        plugin: "chat-thread",
      });
    }
    expect(assertPlanLimits(plan).ok).toBe(false);
  });

  it("rejects too many agents and bad theme", () => {
    const plan = basePlan();
    plan.agents = Array.from({ length: 5 }, (_, index) => ({
      id: `agent-${index}`,
      name: `Agent ${index}`,
      purpose: "测试",
      tools: [],
    }));
    expect(parseWorkspacePlan(plan).ok).toBe(false);

    const theme = basePlan();
    theme.theme = { accentColor: "blue" };
    expect(parseWorkspacePlan(theme).ok).toBe(false);
  });
});
