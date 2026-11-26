import type {
  LayoutNode,
  PanelNode,
  SplitNode,
  TabsNode,
  Workspace,
} from "../types/workspace";

import {
  arrangePanels,
  removeLayoutNode,
  setSplitSizes,
  type DropZone,
} from "../layout/arrange";

export type ComposeOperation =
  | {
      type: "add";
      plugin: string;
      props?: Record<string, unknown>;
      title?: string;
      targetPanelId?: string;
    }
  | { type: "remove"; panelId: string }
  | {
      type: "replace";
      panelId: string;
      plugin: string;
      props?: Record<string, unknown>;
      title?: string;
    }
  | {
      type: "configure";
      panelId: string;
      props: Record<string, unknown>;
    }
  /** Moves a panel to an edge of (or into a tab group with) another panel. */
  | {
      type: "arrange";
      panelId: string;
      targetId: string;
      zone: DropZone;
    }
  /** Sets the shares of the split at `path`, in percent. */
  | { type: "resize"; path: string; sizes: number[] };

export type ComposeResult =
  | { ok: true; workspace: Workspace }
  | { ok: false; message: string };

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function collectPanelIds(node: LayoutNode, ids: Set<string>): void {
  if (node.type === "panel") {
    if (node.id) ids.add(node.id);
    return;
  }
  node.children.forEach((child) => collectPanelIds(child, ids));
}

function uniquePanelId(workspace: Workspace, plugin: string): string {
  const ids = new Set<string>();
  collectPanelIds(workspace.views.root, ids);
  const base = slugify(plugin) || "panel";
  let candidate = base;
  let suffix = 2;
  while (ids.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function makePanel(
  workspace: Workspace,
  plugin: string,
  props: Record<string, unknown> | undefined,
  title?: string,
): PanelNode {
  return {
    type: "panel",
    id: uniquePanelId(workspace, plugin),
    title: title ?? plugin,
    widget: { widget: plugin, ...(props ? { props } : {}) },
  };
}

function stripSizes(node: SplitNode): SplitNode {
  return { ...node, sizes: undefined };
}

function addPanel(
  workspace: Workspace,
  operation: Extract<ComposeOperation, { type: "add" }>,
): ComposeResult {
  const panel = makePanel(
    workspace,
    operation.plugin,
    operation.props,
    operation.title,
  );
  const root = workspace.views.root;

  if (operation.targetPanelId) {
    const insertAdjacent = (
      node: LayoutNode,
    ): { node: LayoutNode; done: boolean } => {
      if (node.type === "tabs") {
        const index = node.children.findIndex(
          (child) => child.id === operation.targetPanelId,
        );
        if (index !== -1 && node.children.length < 4) {
          return {
            node: { ...node, children: [...node.children, panel] },
            done: true,
          };
        }
      }
      if (node.type === "split") {
        const index = node.children.findIndex(
          (child) =>
            child.type === "panel" &&
            child.id === operation.targetPanelId,
        );
        if (index !== -1 && node.children.length < 3) {
          const children = [...node.children];
          children.splice(index + 1, 0, panel);
          return { node: stripSizes(node), done: true };
        }
        for (const [childIndex, child] of node.children.entries()) {
          const result = insertAdjacent(child);
          if (result.done) {
            const children = [...node.children];
            children[childIndex] = result.node;
            return { node: { ...node, children }, done: true };
          }
        }
      }
      return { node, done: false };
    };

    const result = insertAdjacent(root);
    if (result.done) {
      return { ok: true, workspace: { ...workspace, views: { root: result.node } } };
    }
  }

  // Prefer an existing tab group with room: adding a chat next to editors keeps
  // the surrounding layout intact instead of wrapping the whole workspace.
  const addToTabs = (
    node: LayoutNode,
  ): { node: LayoutNode; added: boolean } => {
    if (node.type === "tabs" && node.children.length < 4) {
      return {
        node: { ...node, children: [...node.children, panel] },
        added: true,
      };
    }
    if (node.type === "split") {
      for (const [index, child] of node.children.entries()) {
        const result = addToTabs(child);
        if (result.added) {
          const children = [...node.children];
          children[index] = result.node;
          return { node: { ...node, children }, added: true };
        }
      }
    }
    return { node, added: false };
  };

  const tabbed = addToTabs(root);
  if (tabbed.added) {
    return {
      ok: true,
      workspace: { ...workspace, views: { root: tabbed.node } },
    };
  }

  if (root.type === "split" && root.children.length < 3) {
    return {
      ok: true,
      workspace: {
        ...workspace,
        views: {
          root: { ...stripSizes(root), children: [...root.children, panel] },
        },
      },
    };
  }

  if (root.type === "split") {
    const sizes =
      root.sizes && root.sizes.length === root.children.length
        ? root.sizes
        : root.children.map(() => 100 / root.children.length);
    let largest = 0;
    for (let index = 1; index < sizes.length; index += 1) {
      if (sizes[index]! > sizes[largest]!) largest = index;
    }
    const children = [...root.children];
    children[largest] = {
      type: "split",
      direction: "row",
      sizes: [60, 40],
      children: [children[largest]!, panel],
    };
    return {
      ok: true,
      workspace: { ...workspace, views: { root: { ...root, children } } },
    };
  }

  return {
    ok: true,
    workspace: {
      ...workspace,
      views: {
        root: {
          type: "split",
          direction: "row",
          children: [root, panel],
        },
      },
    },
  };
}

function updatePanel(
  node: LayoutNode,
  panelId: string,
  update: (panel: PanelNode) => PanelNode,
): { node: LayoutNode; found: boolean } {
  if (node.type === "panel") {
    return node.id === panelId
      ? { node: update(node), found: true }
      : { node, found: false };
  }
  let found = false;
  const children =
    node.type === "tabs"
      ? node.children.map((child) => {
          const result = updatePanel(child, panelId, update);
          if (result.found) found = true;
          return result.node as PanelNode;
        })
      : node.children.map((child) => {
          const result = updatePanel(child, panelId, update);
          if (result.found) found = true;
          return result.node;
        });
  return { node: { ...node, children } as TabsNode | SplitNode, found };
}

export function composeWorkspace(
  workspace: Workspace,
  operation: ComposeOperation,
): ComposeResult {
  const next = structuredClone(workspace);

  if (operation.type === "add") {
    return addPanel(next, operation);
  }

  if (operation.type === "remove") {
    const outcome = removeLayoutNode(next.views.root, operation.panelId);
    if (!outcome.removed) {
      return { ok: false, message: `面板 ${operation.panelId} 不存在` };
    }
    if (!outcome.node) {
      return { ok: false, message: "至少保留一个面板" };
    }
    return { ok: true, workspace: { ...next, views: { root: outcome.node } } };
  }

  if (operation.type === "replace") {
    const result = updatePanel(next.views.root, operation.panelId, (panel) => ({
      ...panel,
      title: operation.title ?? panel.title,
      widget: {
        widget: operation.plugin,
        ...(operation.props ? { props: operation.props } : {}),
      },
    }));
    if (!result.found) {
      return { ok: false, message: `面板 ${operation.panelId} 不存在` };
    }
    return { ok: true, workspace: { ...next, views: { root: result.node } } };
  }

  if (operation.type === "configure") {
    const result = updatePanel(next.views.root, operation.panelId, (panel) => ({
      ...panel,
      widget: { ...panel.widget, props: operation.props },
    }));
    if (!result.found) {
      return { ok: false, message: `面板 ${operation.panelId} 不存在` };
    }
    return { ok: true, workspace: { ...next, views: { root: result.node } } };
  }

  if (operation.type === "arrange") {
    const result = arrangePanels(next.views.root, {
      panelId: operation.panelId,
      targetId: operation.targetId,
      zone: operation.zone,
    });
    return result.ok
      ? { ok: true, workspace: { ...next, views: { root: result.root } } }
      : { ok: false, message: result.message };
  }

  const result = setSplitSizes(
    next.views.root,
    operation.path,
    operation.sizes,
  );
  return result.ok
    ? { ok: true, workspace: { ...next, views: { root: result.root } } }
    : { ok: false, message: result.message };
}
