import { describe, expect, it } from "vitest";

import {
  composeWorkspace,
  diffWorkspace,
  walkPanels,
  type LayoutNode,
  type PanelNode,
  type SplitNode,
  type Workspace,
} from "@openbuddy/core";

import { asPanel, asSplit, asTabs, lightOfficeWorkspace } from "./helpers";

function panelById(workspace: Workspace, id: string): PanelNode {
  const visit = walkPanels(workspace.views.root);
  const found = visit.find((entry) => entry.panel.id === id);
  if (!found) throw new Error(`panel ${id} missing`);
  return found.panel;
}

describe("composeWorkspace", () => {
  it("adds a panel and can undo by removing it", () => {
    const workspace = lightOfficeWorkspace();
    const before = walkPanels(workspace.views.root).length;

    const added = composeWorkspace(workspace, {
      type: "add",
      plugin: "chat-thread",
      props: {},
      title: "新对话",
    });
    if (!added.ok) throw new Error(added.message);
    expect(walkPanels(added.workspace.views.root)).toHaveLength(before + 1);
    const addedPanel = walkPanels(added.workspace.views.root).find(
      (entry) => entry.panel.title === "新对话",
    );
    expect(addedPanel).toBeDefined();

    const removed = composeWorkspace(added.workspace, {
      type: "remove",
      panelId: addedPanel!.panel.id!,
    });
    if (!removed.ok) throw new Error(removed.message);
    expect(removed.workspace.views.root).toEqual(workspace.views.root);
  });

  it("adds a tab next to an existing tab panel", () => {
    const workspace = lightOfficeWorkspace();
    const added = composeWorkspace(workspace, {
      type: "add",
      plugin: "chat-thread",
      title: "第二个助手",
      targetPanelId: "slide",
    });
    if (!added.ok) throw new Error(added.message);

    const root = asSplit(added.workspace.views.root);
    const middle = asSplit(root.children[1]!);
    const tabs = asTabs(middle.children[0]!);
    expect(tabs.children.map((child) => child.id)).toContain("slide");
    expect(tabs.children).toHaveLength(3);
  });

  it("configures and replaces a panel", () => {
    const workspace = lightOfficeWorkspace();
    const configured = composeWorkspace(workspace, {
      type: "configure",
      panelId: "docs",
      props: { source: "docs/2026/", filter: ["*.pptx"] },
    });
    if (!configured.ok) throw new Error(configured.message);
    expect(panelById(configured.workspace, "docs").widget.props).toEqual({
      source: "docs/2026/",
      filter: ["*.pptx"],
    });

    const replaced = composeWorkspace(workspace, {
      type: "replace",
      panelId: "slide",
      plugin: "document-editor",
      props: { mode: "markdown" },
      title: "新编辑器",
    });
    if (!replaced.ok) throw new Error(replaced.message);
    const panel = panelById(replaced.workspace, "slide");
    expect(panel.widget.widget).toBe("document-editor");
    expect(panel.title).toBe("新编辑器");
  });

  it("refuses to remove the last panel", () => {
    const workspace = lightOfficeWorkspace();
    const single: Workspace = {
      ...structuredClone(workspace),
      views: {
        root: {
          type: "panel",
          id: "only",
          title: "唯一面板",
          widget: { widget: "file-list", props: { source: "docs/" } },
        },
      },
    };
    const result = composeWorkspace(single, { type: "remove", panelId: "only" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("至少保留");
  });

  it("collapses a split when one child remains", () => {
    const workspace = lightOfficeWorkspace();
    const root = workspace.views.root as SplitNode;
    const two: Workspace = {
      ...structuredClone(workspace),
      views: {
        root: {
          type: "split",
          direction: "row",
          children: [root.children[0]!, root.children[2]!],
        },
      },
    };
    const removed = composeWorkspace(two, {
      type: "remove",
      panelId: asPanel(root.children[2]!).id!,
    });
    if (!removed.ok) throw new Error(removed.message);
    expect(removed.workspace.views.root.type).toBe("panel");
  });
});

describe("diffWorkspace", () => {
  it("reports changed paths and a summary", () => {
    const workspace = lightOfficeWorkspace();
    const configured = composeWorkspace(workspace, {
      type: "configure",
      panelId: "docs",
      props: { source: "docs/2026/" },
    });
    if (!configured.ok) throw new Error(configured.message);

    const diff = diffWorkspace(workspace, configured.workspace);
    expect(diff.patch.length).toBeGreaterThan(0);
    expect(
      diff.changedPaths.some((path) =>
        path.startsWith("/views/root/children/0/widget/props"),
      ),
    ).toBe(true);
    expect(diff.summary).toContain("改动");
  });
});

// Keep LayoutNode import used for type-only tree helpers in future tests.
export type { LayoutNode };
