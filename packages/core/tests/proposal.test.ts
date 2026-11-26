import jsonPatch, { type Operation } from "fast-json-patch";
import { describe, expect, it } from "vitest";

import {
  buildProposalFromNext,
  checkProposalAgainstCurrent,
  type Workspace,
} from "@openbuddy/core";

import { lightOfficeWorkspace, testContext } from "./helpers";

const FIXED_NOW = "2026-11-18T10:00:00Z";

function proposalFor(next: Workspace, intent = "测试改造") {
  const current = lightOfficeWorkspace();
  return {
    current,
    result: buildProposalFromNext({
      current,
      next,
      source: "ai",
      intent,
      context: testContext,
      instanceId: "light-office",
      now: FIXED_NOW,
    }),
  };
}

function applyPatch(workspace: Workspace, patch: Operation[]): Workspace {
  return jsonPatch.applyPatch(
    structuredClone(workspace),
    patch,
    true,
    false,
  ).newDocument as Workspace;
}

describe("buildProposalFromNext", () => {
  it("builds a proposal for a settings change", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.settings = { ...next.settings, accentColor: "#0ea5e9" };

    const result = buildProposalFromNext({
      current,
      next,
      source: "ai",
      intent: "换主题色",
      context: testContext,
      instanceId: "light-office",
      now: FIXED_NOW,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.proposal.baseRevision).toBe(current.revision);
    expect(result.proposal.instanceId).toBe("light-office");
    expect(result.proposal.source).toBe("ai");
    expect(result.proposal.createdAt).toBe(FIXED_NOW);
    expect(result.proposal.changedPaths).toContain("/settings/accentColor");
    expect(applyPatch(current, result.proposal.patch).settings?.accentColor).toBe(
      "#0ea5e9",
    );
  });

  it("rejects no-op edits", () => {
    const { result } = proposalFor(lightOfficeWorkspace());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("empty-edit");
  });

  it("rejects candidates that fail validation", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current) as unknown as Record<string, unknown>;
    delete next.title;

    const result = buildProposalFromNext({
      current,
      next: next as unknown as Workspace,
      source: "ai",
      intent: "删个标题",
      context: testContext,
      now: FIXED_NOW,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("validation-failed");
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });

  it("rejects self-granted capabilities", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.grants = [...(next.grants ?? []), "fs.*"];

    const result = buildProposalFromNext({
      current,
      next,
      source: "ai",
      intent: "给自己加权限",
      context: testContext,
      now: FIXED_NOW,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("policy-violation");
  });

  it("stamps provenance on newly added agents", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.agents.push({
      id: "audit-agent",
      name: "审计 Agent",
      model: "glm-4.7",
    });

    const result = buildProposalFromNext({
      current,
      next,
      source: "ai",
      intent: "加一个审计 Agent",
      context: testContext,
      now: FIXED_NOW,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.agents.at(-1)?.provenance).toEqual({
      by: "ai",
      at: FIXED_NOW,
      intent: "加一个审计 Agent",
    });
  });

  it("does not mutate the current workspace", () => {
    const current = lightOfficeWorkspace();
    const before = structuredClone(current);
    const next = structuredClone(current);
    next.title = "另一个名字";

    buildProposalFromNext({
      current,
      next,
      source: "manual",
      intent: "手动配置",
      context: testContext,
      now: FIXED_NOW,
    });

    expect(current).toEqual(before);
  });

  it("generates deterministic but content-sensitive ids", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.title = "新名字";

    const build = (intent: string) =>
      buildProposalFromNext({
        current,
        next,
        source: "ai",
        intent,
        context: testContext,
        now: FIXED_NOW,
      });

    const first = build("改名");
    const second = build("改名");
    const third = build("改个名字");
    if (!first.ok || !second.ok || !third.ok) throw new Error("expected ok");
    expect(first.proposal.id).toBe(second.proposal.id);
    expect(first.proposal.id).not.toBe(third.proposal.id);
  });
});

describe("checkProposalAgainstCurrent", () => {
  it("reapplies and validates a cached proposal", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.title = "重开后的名字";

    const built = buildProposalFromNext({
      current,
      next,
      source: "ai",
      intent: "改名",
      context: testContext,
      now: FIXED_NOW,
    });
    if (!built.ok) throw new Error("proposal expected");

    const checked = checkProposalAgainstCurrent(
      current,
      built.proposal,
      testContext,
    );
    expect(checked.ok).toBe(true);
    if (checked.ok) expect(checked.candidate.title).toBe("重开后的名字");
  });

  it("rejects a tampered proposal that touches grants", () => {
    const current = lightOfficeWorkspace();
    const built = buildProposalFromNext({
      current,
      next: { ...structuredClone(current), title: "x" },
      source: "ai",
      intent: "改名",
      context: testContext,
      now: FIXED_NOW,
    });
    if (!built.ok) throw new Error("proposal expected");

    const tampered = {
      ...built.proposal,
      patch: [...built.proposal.patch, { op: "add" as const, path: "/grants/-", value: "fs.*" }],
    };
    const checked = checkProposalAgainstCurrent(current, tampered, testContext);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.code).toBe("policy-violation");
  });
});
