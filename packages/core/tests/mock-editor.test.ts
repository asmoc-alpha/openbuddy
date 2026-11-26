import jsonPatch, { type Operation } from "fast-json-patch";
import { describe, expect, it } from "vitest";

import {
  mockWorkspaceEditor,
  type Workspace,
} from "@openbuddy/core";

import { lightOfficeWorkspace, testContext } from "./helpers";

const FIXED_NOW = "2026-11-18T10:00:00Z";

function propose(intent: string, current = lightOfficeWorkspace()) {
  const result = mockWorkspaceEditor.propose({
    current,
    intent,
    context: testContext,
    instanceId: "light-office",
    now: FIXED_NOW,
  });
  return { current, result };
}

function applyPatch(workspace: Workspace, patch: Operation[]): Workspace {
  return jsonPatch.applyPatch(
    structuredClone(workspace),
    patch,
    true,
    false,
  ).newDocument as Workspace;
}

describe("MockWorkspaceEditor", () => {
  it("changes the accent color from hex", () => {
    const { current, result } = propose("把主题色改成 #0EA5E9");
    if (!result.ok) throw new Error(result.message);
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.settings?.accentColor).toBe("#0ea5e9");
    expect(result.proposal.summary).toContain("#0ea5e9");
  });

  it("expands 3-digit hex", () => {
    const { current, result } = propose("主题色换成 #0af");
    if (!result.ok) throw new Error(result.message);
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.settings?.accentColor).toBe("#00aaff");
  });

  it("maps color words", () => {
    const { current, result } = propose("换成蓝色");
    if (!result.ok) throw new Error(result.message);
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.settings?.accentColor).toBe("#0ea5e9");
  });

  it("changes density", () => {
    const { current, result } = propose("紧凑一点");
    if (!result.ok) throw new Error(result.message);
    expect(applyPatch(current, result.proposal.patch).settings?.density).toBe(
      "compact",
    );

    const compactBase = lightOfficeWorkspace();
    compactBase.settings = { ...compactBase.settings, density: "compact" };
    const comfortable = propose("舒适一点", compactBase);
    if (!comfortable.result.ok) throw new Error(comfortable.result.message);
    expect(
      applyPatch(comfortable.current, comfortable.result.proposal.patch)
        .settings?.density,
    ).toBe("comfortable");
  });

  it("adds an agent with provenance and safe approval", () => {
    const { current, result } = propose("加一个审计 Agent");
    if (!result.ok) throw new Error(result.message);
    const applied = applyPatch(current, result.proposal.patch);
    const agent = applied.agents.at(-1);

    expect(applied.agents).toHaveLength(current.agents.length + 1);
    expect(agent?.name).toBe("审计 Agent");
    expect(agent?.id).toBe("agent-custom");
    expect(agent?.tools).toEqual([]);
    expect(agent?.limits?.approval).toBe("ask");
    expect(agent?.provenance).toEqual({
      by: "ai",
      at: FIXED_NOW,
      intent: "加一个审计 Agent",
    });
    expect(result.proposal.summary).toContain("审计");
  });

  it("generates unique ids for repeated agent additions", () => {
    const first = propose("加一个安全 Agent");
    if (!first.result.ok) throw new Error(first.result.message);
    const once = applyPatch(first.current, first.result.proposal.patch);

    const second = propose("加一个安全 Agent", once);
    if (!second.result.ok) throw new Error(second.result.message);
    const twice = applyPatch(once, second.result.proposal.patch);

    expect(twice.agents.at(-2)?.id).toBe("agent-custom");
    expect(twice.agents.at(-1)?.id).toBe("agent-custom-2");
  });

  it("renames the workspace and strips quotes", () => {
    const { current, result } = propose("把工作台改名为「我的编码台」");
    if (!result.ok) throw new Error(result.message);
    expect(applyPatch(current, result.proposal.patch).title).toBe("我的编码台");
  });

  it("does not treat color words inside a new name as a theme change", () => {
    const { current, result } = propose("把工作台改名为蓝色办公室");
    if (!result.ok) throw new Error(result.message);
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.title).toBe("蓝色办公室");
    expect(applied.settings?.accentColor).toBeUndefined();
  });

  it("rejects unsupported intents without a patch", () => {
    const { result } = propose("把背景变透明");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("intent-unmatched");
      expect(result.issues).toEqual([]);
    }
  });

  it("requires an argument when a category is recognized", () => {
    const { result } = propose("换个主题色");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("missing-argument");
  });

  it("refuses mixed categories instead of guessing", () => {
    const { result } = propose("换成蓝色,再加一个审计 Agent");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("intent-unmatched");
  });

  it("is deterministic for the same input", () => {
    const first = propose("紧凑一点");
    const second = propose("紧凑一点");
    if (!first.result.ok || !second.result.ok) throw new Error("expected ok");
    expect(first.result.proposal.id).toBe(second.result.proposal.id);
    expect(first.result.proposal.patch).toEqual(second.result.proposal.patch);
  });
});
