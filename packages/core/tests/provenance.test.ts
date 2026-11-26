import { describe, expect, it } from "vitest";

import {
  stampProvenance,
  type Provenance,
  type SplitNode,
} from "@openbuddy/core";

import { asPanel, asSplit, lightOfficeWorkspace } from "./helpers";

const aiProvenance: Provenance = {
  by: "ai",
  at: "2026-11-18T10:00:00Z",
  intent: "加点东西",
};

describe("stampProvenance", () => {
  it("stamps newly added agents and actions", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.agents.push({
      id: "audit-agent",
      name: "审计 Agent",
      model: "glm-4.7",
    });
    next.actions.push({
      id: "audit-report",
      label: "生成审计报告",
      run: { type: "call-capability", capability: "fs.read", params: {} },
    });

    const stamped = stampProvenance(current, next, aiProvenance);
    expect(stamped.agents.at(-1)?.provenance).toEqual(aiProvenance);
    expect(stamped.actions.at(-1)?.provenance).toEqual(aiProvenance);
    expect(next.agents.at(-1)?.provenance).toBeUndefined();
  });

  it("overwrites model-provided provenance on new elements", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.agents.push({
      id: "audit-agent",
      name: "审计 Agent",
      model: "glm-4.7",
      provenance: { by: "user", at: "2020-01-01T00:00:00Z" },
    });

    const stamped = stampProvenance(current, next, aiProvenance);
    expect(stamped.agents.at(-1)?.provenance).toEqual(aiProvenance);
  });

  it("never rewrites existing provenance", () => {
    const current = lightOfficeWorkspace();
    const original = current.actions.find((action) => action.provenance);
    if (!original?.provenance) throw new Error("fixture missing provenance");

    const next = structuredClone(current);
    const stamped = stampProvenance(current, next, aiProvenance);
    expect(
      stamped.actions.find((action) => action.id === original.id)?.provenance,
    ).toEqual(original.provenance);
  });

  it("stamps new panels inside added subtrees", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    const root = asSplit(next.views.root);
    const addedSplit: SplitNode = {
      type: "split",
      direction: "column",
      children: [
        {
          type: "panel",
          id: "audit-panel",
          title: "审计",
          widget: { widget: "agent-roster", props: {} },
        },
      ],
    };
    root.children.push(addedSplit);

    const stamped = stampProvenance(current, next, aiProvenance);
    const stampedRoot = asSplit(stamped.views.root);
    const stampedSplit = asSplit(stampedRoot.children.at(-1)!);
    expect(asPanel(stampedSplit.children[0]!).provenance).toEqual(aiProvenance);
  });

  it("does not stamp manual edits", () => {
    const current = lightOfficeWorkspace();
    const next = structuredClone(current);
    next.agents.push({ id: "audit-agent", name: "审计", model: "glm-4.7" });

    const stamped = stampProvenance(current, next, {
      by: "user",
      at: "2026-11-18T10:00:00Z",
    });
    expect(stamped.agents.at(-1)?.provenance).toBeUndefined();
  });
});
