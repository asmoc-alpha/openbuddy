import { describe, expect, it } from "vitest";

import { validateWorkspace, type TabsNode } from "@openbuddy/core";

import {
  asPanel,
  asSplit,
  asTabs,
  lightOfficeWorkspace,
  rawExample,
  testContext,
} from "./helpers";

function codes(errors: { code: string }[]): string[] {
  return errors.map((issue) => issue.code);
}

describe("validateWorkspace", () => {
  it("accepts the light-office example", () => {
    const result = validateWorkspace(rawExample("light-office"), testContext);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("reports schema failures and stops before semantics", () => {
    const raw = rawExample("light-office") as Record<string, unknown>;
    delete raw.title;
    const result = validateWorkspace(raw, testContext);
    expect(result.ok).toBe(false);
    expect(result.errors.some((issue) => issue.code.startsWith("schema."))).toBe(
      true,
    );
  });

  it("rejects unknown widgets", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    const panel = asPanel(root.children[0]!);
    panel.widget.widget = "unknown-widget";
    const result = validateWorkspace(workspace, testContext);
    expect(codes(result.errors)).toContain("unknown-widget");
  });

  it("rejects props failing the widget schema", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    const panel = asPanel(root.children[0]!);
    panel.widget.props = { source: 42 };
    const result = validateWorkspace(workspace, testContext);
    expect(codes(result.errors)).toContain("widget-props.type");
  });

  it("rejects widget dataDeps missing from grants", () => {
    const workspace = lightOfficeWorkspace();
    workspace.grants = workspace.grants?.filter(
      (grant) => !grant.startsWith("fs.read"),
    );
    const result = validateWorkspace(workspace, testContext);
    expect(codes(result.errors)).toContain("missing-grant");
  });

  it("rejects side widgets as tabs children", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    const tabs = asTabs(asSplit(root.children[1]!).children[0]! as TabsNode);
    const slide = asPanel(tabs.children[0]!);
    slide.widget.widget = "file-list";
    slide.widget.props = { source: "docs/" };
    const result = validateWorkspace(workspace, testContext);
    expect(codes(result.errors)).toContain("widget-category");
  });

  it("rejects ungranted capabilities and out-of-scope paths", () => {
    const workspace = lightOfficeWorkspace();
    workspace.actions.push({
      id: "write-repo",
      label: "写仓库",
      run: {
        type: "call-capability",
        capability: "fs.write",
        params: { path: "repos/app.ts" },
      },
    });
    const result = validateWorkspace(workspace, testContext);
    expect(codes(result.errors)).toContain("capability-path");
  });

  it("aggregates issues across categories", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    asPanel(root.children[0]!).widget.widget = "unknown-widget";
    workspace.actions[1]!.id = workspace.actions[0]!.id;
    const result = validateWorkspace(workspace, testContext);
    expect(result.ok).toBe(false);
    const found = codes(result.errors);
    expect(found).toContain("unknown-widget");
    expect(found).toContain("duplicate-id");
  });
});
