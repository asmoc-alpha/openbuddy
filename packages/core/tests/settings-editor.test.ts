import jsonPatch, { type Operation } from "fast-json-patch";
import { describe, expect, it } from "vitest";

import {
  buildManualProposal,
  type Workspace,
} from "@openbuddy/core";

import { lightOfficeWorkspace, testContext } from "./helpers";

const FIXED_NOW = "2026-11-18T10:00:00Z";

function build(settings: Parameters<typeof buildManualProposal>[0]["settings"]) {
  const current = lightOfficeWorkspace();
  return {
    current,
    result: buildManualProposal({
      current,
      settings,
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

describe("buildManualProposal", () => {
  it("produces a manual proposal for accent and density", () => {
    const { current, result } = build({
      accentColor: "#ABC",
      density: "compact",
    });
    if (!result.ok) throw new Error(result.message);

    expect(result.proposal.source).toBe("manual");
    expect(result.proposal.intent).toContain("手动配置");
    const applied = applyPatch(current, result.proposal.patch);
    expect(applied.settings?.accentColor).toBe("#aabbcc");
    expect(applied.settings?.density).toBe("compact");
  });

  it("supports locale", () => {
    const { current, result } = build({ locale: "en-US" });
    if (!result.ok) throw new Error(result.message);
    expect(applyPatch(current, result.proposal.patch).settings?.locale).toBe(
      "en-US",
    );
  });

  it("rejects invalid accent colors", () => {
    const { result } = build({ accentColor: "blue" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid-settings");
  });

  it("rejects an empty settings payload", () => {
    const { result } = build({});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid-settings");
  });

  it("rejects settings that change nothing", () => {
    const current = lightOfficeWorkspace();
    const sameDensity = current.settings?.density ?? "comfortable";
    const result = buildManualProposal({
      current,
      settings: { density: sameDensity },
      context: testContext,
      now: FIXED_NOW,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("empty-edit");
  });
});
