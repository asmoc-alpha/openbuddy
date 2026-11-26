import { describe, expect, it } from "vitest";

import {
  checkIntegrity,
  checkReferences,
  type TabsNode,
} from "@openbuddy/core";

import {
  asSplit,
  asTabs,
  codingWorkspace,
  lightOfficeWorkspace,
} from "./helpers";

function codes(issues: { code: string }[]): string[] {
  return issues.map((issue) => issue.code);
}

describe("checkIntegrity", () => {
  it("accepts the light-office example", () => {
    expect(checkIntegrity(lightOfficeWorkspace())).toEqual([]);
  });

  it("rejects duplicate ids across categories", () => {
    const workspace = lightOfficeWorkspace();
    const first = workspace.actions[0];
    const second = workspace.actions[1];
    if (!first || !second) throw new Error("fixture missing actions");
    second.id = first.id;
    expect(codes(checkIntegrity(workspace))).toContain("duplicate-id");
  });

  it("rejects split sizes whose arity differs from children", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    root.sizes = [20, 55];
    expect(codes(checkIntegrity(workspace))).toContain("split-sizes-arity");
  });

  it("rejects tabs active pointing at a missing panel", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    const middle = root.children[1];
    if (!middle) throw new Error("fixture missing middle column");
    const tabs = asTabs(asSplit(middle).children[0]! as TabsNode);
    tabs.active = "ghost";
    expect(codes(checkIntegrity(workspace))).toContain("tabs-active-missing");
  });

  it("detects chain cycles", () => {
    const workspace = codingWorkspace();
    const chainAction = workspace.actions.find(
      (action) => action.run.type === "chain",
    );
    if (!chainAction || chainAction.run.type !== "chain") {
      throw new Error("fixture missing chain action");
    }
    chainAction.run.steps = [...chainAction.run.steps, chainAction.id];
    expect(codes(checkIntegrity(workspace))).toContain("chain-cycle");
  });
});

describe("checkReferences", () => {
  it("accepts the light-office example", () => {
    expect(checkReferences(lightOfficeWorkspace())).toEqual([]);
  });

  it("reports dangling agent references", () => {
    const workspace = lightOfficeWorkspace();
    const invoke = workspace.actions.find(
      (action) => action.run.type === "invoke-agent",
    );
    if (!invoke || invoke.run.type !== "invoke-agent") {
      throw new Error("fixture missing invoke-agent action");
    }
    invoke.run.agent = "ghost";
    expect(codes(checkReferences(workspace))).toContain("dangling-reference");
  });

  it("reports dangling chain steps", () => {
    const workspace = codingWorkspace();
    const chainAction = workspace.actions.find(
      (action) => action.run.type === "chain",
    );
    if (!chainAction || chainAction.run.type !== "chain") {
      throw new Error("fixture missing chain action");
    }
    chainAction.run.steps = ["ghost"];
    expect(codes(checkReferences(workspace))).toContain("dangling-reference");
  });

  it("reports dangling dispatch agents and onComplete actions", () => {
    const workspace = lightOfficeWorkspace();
    const rule = workspace.dispatch?.[0];
    if (!rule) throw new Error("fixture missing dispatch rule");
    rule.assign.agents = ["ghost"];
    rule.assign.onComplete = "ghost-action";
    const issues = checkReferences(workspace);
    expect(codes(issues).filter((code) => code === "dangling-reference")).toHaveLength(2);
  });

  it("reports dangling workflow steps", () => {
    const workspace = lightOfficeWorkspace();
    const workflow = workspace.workflows?.[0];
    if (!workflow) throw new Error("fixture missing workflow");
    workflow.steps = ["ghost"];
    expect(codes(checkReferences(workspace))).toContain("dangling-reference");
  });

  it("reports dangling agent knowledge", () => {
    const workspace = lightOfficeWorkspace();
    const agent = workspace.agents[0];
    if (!agent) throw new Error("fixture missing agent");
    agent.knowledge = ["ghost-knowledge"];
    expect(codes(checkReferences(workspace))).toContain("dangling-reference");
  });
});
