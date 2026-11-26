import { describe, expect, it } from "vitest";

import {
  collectPanels,
  normalizeSizes,
  resolveWorkspaceLayout,
  type TabsNode,
} from "@openbuddy/core";

import {
  asPanel,
  asSplit,
  asTabs,
  lightOfficeWorkspace,
  testRegistry,
} from "./helpers";

describe("normalizeSizes", () => {
  it("preserves percentages that already sum to 100", () => {
    expect(normalizeSizes([20, 55, 25], 3)).toEqual([20, 55, 25]);
  });

  it("falls back to equal sizes when missing or mismatched", () => {
    expect(normalizeSizes(undefined, 3)).toEqual([33.33, 33.33, 33.33]);
    expect(normalizeSizes([50], 2)).toEqual([50, 50]);
  });

  it("normalizes totals other than 100", () => {
    expect(normalizeSizes([1, 3], 2)).toEqual([25, 75]);
  });
});

describe("resolveWorkspaceLayout", () => {
  it("resolves the light-office tree deterministically", () => {
    const workspace = lightOfficeWorkspace();
    const { root, diagnostics } = resolveWorkspaceLayout(workspace, testRegistry);

    expect(diagnostics).toEqual([]);
    expect(root.kind).toBe("split");
    if (root.kind !== "split") return;
    expect(root.sizes).toEqual([20, 55, 25]);

    const statuses = collectPanels(root).map((panel) => ({
      widget: panel.widget,
      status: panel.status,
    }));
    expect(statuses).toEqual([
      { widget: "file-list", status: "ready" },
      { widget: "slide-editor", status: "unimplemented" },
      { widget: "document-editor", status: "unimplemented" },
      { widget: "chat-thread", status: "ready" },
      { widget: "agent-roster", status: "ready" },
    ]);
  });

  it("degrades unknown widgets to placeholders", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    asPanel(root.children[0]!).widget.widget = "nope";
    const { root: resolved, diagnostics } = resolveWorkspaceLayout(
      workspace,
      testRegistry,
    );
    const first = collectPanels(resolved)[0];
    expect(first?.status).toBe("unknown-widget");
    expect(diagnostics.some((issue) => issue.code === "unknown-widget")).toBe(
      true,
    );
  });

  it("degrades missing grants to placeholders", () => {
    const workspace = lightOfficeWorkspace();
    workspace.grants = [];
    const { root } = resolveWorkspaceLayout(workspace, testRegistry);
    const first = collectPanels(root)[0];
    expect(first?.status).toBe("missing-grant");
  });

  it("degrades invalid props to placeholders", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    asPanel(root.children[0]!).widget.props = { nope: true };
    const { root: resolved } = resolveWorkspaceLayout(workspace, testRegistry);
    expect(collectPanels(resolved)[0]?.status).toBe("invalid-props");
  });

  it("falls back to the first tab when active is unknown", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    const tabs = asTabs(asSplit(root.children[1]!).children[0]! as TabsNode);
    tabs.active = "ghost";
    const { root: resolved } = resolveWorkspaceLayout(workspace, testRegistry);
    const middle = resolved.kind === "split" ? resolved.children[1] : undefined;
    if (!middle || middle.kind !== "split") throw new Error("unexpected tree");
    const tabNode = middle.children[0];
    if (!tabNode || tabNode.kind !== "tabs") throw new Error("unexpected tabs");
    expect(tabNode.active).toBe("slide");
  });

  it("synthesizes stable ids for id-less panels", () => {
    const workspace = lightOfficeWorkspace();
    const root = asSplit(workspace.views.root);
    delete asPanel(root.children[0]!).id;
    const { root: resolved } = resolveWorkspaceLayout(workspace, testRegistry);
    expect(collectPanels(resolved)[0]?.id).toBe("panel-0");
  });
});
