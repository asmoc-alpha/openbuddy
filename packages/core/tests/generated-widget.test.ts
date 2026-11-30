import { describe, expect, it } from "vitest";

import {
  generatedWidgetManifest,
  parseGeneratedWidget,
} from "@openbuddy/core";

const valid = {
  id: "gen-standup",
  title: "站会要点",
  description: "等审批的任务一眼看完",
  source: { kind: "tasks", status: ["waiting-approval"], limit: 10 },
  view: { type: "list" },
};

describe("parseGeneratedWidget", () => {
  it("accepts a well-formed spec", () => {
    const parsed = parseGeneratedWidget(valid);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.spec.id).toBe("gen-standup");
      expect(parsed.spec.source).toEqual({
        kind: "tasks",
        status: ["waiting-approval"],
        limit: 10,
      });
    }
  });

  it("rejects ids outside the gen- namespace", () => {
    const parsed = parseGeneratedWidget({ ...valid, id: "task-board" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.issues.join(";")).toContain("gen-");
  });

  it("requires a title within bounds", () => {
    expect(parseGeneratedWidget({ ...valid, title: "" }).ok).toBe(false);
    expect(
      parseGeneratedWidget({ ...valid, title: "一".repeat(31) }).ok,
    ).toBe(false);
    expect(
      parseGeneratedWidget({ ...valid, title: "发布检查单" }).ok,
    ).toBe(true);
  });

  it("rejects unknown task statuses", () => {
    const parsed = parseGeneratedWidget({
      ...valid,
      source: { kind: "tasks", status: ["flying"] },
    });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.issues.join(";")).toContain("flying");
  });

  it("bounds the limit", () => {
    expect(
      parseGeneratedWidget({ ...valid, source: { kind: "tasks", limit: 0 } })
        .ok,
    ).toBe(false);
    expect(
      parseGeneratedWidget({ ...valid, source: { kind: "tasks", limit: 51 } })
        .ok,
    ).toBe(false);
    expect(
      parseGeneratedWidget({ ...valid, source: { kind: "tasks", limit: 50 } })
        .ok,
    ).toBe(true);
  });

  it("only knows two views", () => {
    expect(parseGeneratedWidget({ ...valid, view: { type: "list" } }).ok).toBe(
      true,
    );
    expect(
      parseGeneratedWidget({
        ...valid,
        view: { type: "stats", groupBy: "taskType" },
      }).ok,
    ).toBe(true);
    expect(
      parseGeneratedWidget({ ...valid, view: { type: "stats", groupBy: "mood" } })
        .ok,
    ).toBe(false);
    expect(
      parseGeneratedWidget({ ...valid, view: { type: "carousel" } }).ok,
    ).toBe(false);
  });

  it("turns a spec into an implemented, generated manifest", () => {
    const parsed = parseGeneratedWidget(valid);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const manifest = generatedWidgetManifest(parsed.spec);
    expect(manifest.name).toBe("gen-standup");
    expect(manifest.displayName).toBe("站会要点");
    expect(manifest.implemented).toBe(true);
    expect(manifest.generated).toBe(true);
    expect(manifest.dataDeps).toEqual([]);
  });

  it("refuses non-objects outright", () => {
    expect(parseGeneratedWidget("list my tasks").ok).toBe(false);
    expect(parseGeneratedWidget(null).ok).toBe(false);
  });
});

describe("parseGeneratedWidget: extended sources and views", () => {
  it("accepts a files source with root and limit", () => {
    const parsed = parseGeneratedWidget({
      ...valid,
      id: "gen-doc-shelf",
      source: { kind: "files", root: "docs/", limit: 20 },
      view: { type: "table" },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.spec.source).toEqual({ kind: "files", root: "docs/", limit: 20 });
    }
  });

  it("accepts a runs source filtered by entry type", () => {
    const parsed = parseGeneratedWidget({
      ...valid,
      id: "gen-changelog",
      source: { kind: "runs", entry: "diff", limit: 30 },
      view: { type: "table" },
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.spec.source).toEqual({ kind: "runs", entry: "diff", limit: 30 });
    }
  });

  it("restricts run entry types", () => {
    const parsed = parseGeneratedWidget({
      ...valid,
      source: { kind: "runs", entry: "video" },
    });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.issues.join(";")).toContain("diff");
  });

  it("takes a text view with a template, bounded", () => {
    const ok = parseGeneratedWidget({
      ...valid,
      view: { type: "text", template: "共 {{count}} 个任务待处理,最新:{{latest}}" },
    });
    expect(ok.ok).toBe(true);

    const empty = parseGeneratedWidget({
      ...valid,
      view: { type: "text", template: "   " },
    });
    expect(empty.ok).toBe(false);

    const tooLong = parseGeneratedWidget({
      ...valid,
      view: { type: "text", template: "长".repeat(601) },
    });
    expect(tooLong.ok).toBe(false);
  });

  it("allows stats only over tasks", () => {
    const files = parseGeneratedWidget({
      ...valid,
      source: { kind: "files" },
      view: { type: "stats" },
    });
    expect(files.ok).toBe(false);
    if (!files.ok) expect(files.issues.join(";")).toContain("stats");

    const tasks = parseGeneratedWidget({ ...valid, view: { type: "stats" } });
    expect(tasks.ok).toBe(true);
  });
});
