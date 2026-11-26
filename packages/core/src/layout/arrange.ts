import type {
  LayoutNode,
  PanelNode,
  SplitNode,
  TabsNode,
} from "../types/workspace";

/**
 * Moving panels and sizing splits by hand. Pure functions over the layout
 * tree, so the draft canvas, a live workbench and the tests all rearrange a
 * desk the same way.
 *
 * Splits and tab groups carry no id of their own, so a split is addressed by
 * its path from the root: `/views/root`, `/views/root/children/1`, …
 */

export type DropZone = "left" | "right" | "top" | "bottom" | "center";
type EdgeZone = Exclude<DropZone, "center">;

export const DROP_ZONES: readonly DropZone[] = [
  "left",
  "right",
  "top",
  "bottom",
  "center",
];

export interface ArrangeInput {
  /** The panel being moved. */
  panelId: string;
  /** The panel it is dropped on. */
  targetId: string;
  /** Where on the target it is dropped. */
  zone: DropZone;
}

export type LayoutResult =
  | { ok: true; root: LayoutNode }
  | { ok: false; message: string };

/** The grammar the generator works in; a desk rearranged by hand stays in it. */
export const MAX_SPLIT_CHILDREN = 4;
export const MAX_TABS_CHILDREN = 4;

export const ROOT_PATH = "/views/root";

export function childPath(parent: string, index: number): string {
  return `${parent}/children/${index}`;
}

export function findPanel(
  node: LayoutNode,
  panelId: string,
): PanelNode | null {
  if (node.type === "panel") {
    return node.id === panelId ? node : null;
  }
  for (const child of node.children) {
    const found = findPanel(child, panelId);
    if (found) return found;
  }
  return null;
}

export function countPanels(node: LayoutNode): number {
  if (node.type === "panel") return 1;
  return node.children.reduce((sum, child) => sum + countPanels(child), 0);
}

export interface RemoveOutcome {
  node: LayoutNode | null;
  removed: boolean;
}

/**
 * Takes a panel out of the tree. A container left holding one child gives way
 * to that child, and a tab group keeps a valid `active`.
 */
export function removeLayoutNode(
  node: LayoutNode,
  panelId: string,
): RemoveOutcome {
  if (node.type === "panel") {
    return node.id === panelId
      ? { node: null, removed: true }
      : { node, removed: false };
  }

  if (node.type === "tabs") {
    const index = node.children.findIndex((child) => child.id === panelId);
    if (index === -1) return { node, removed: false };
    const children = node.children.filter(
      (child) => child.id !== panelId,
    );
    if (children.length === 0) return { node: null, removed: true };
    const active =
      node.active && children.some((child) => child.id === node.active)
        ? node.active
        : children[0]!.id;
    return { node: { ...node, active, children }, removed: true };
  }

  let removed = false;
  const children: LayoutNode[] = [];
  for (const child of node.children) {
    const outcome = removeLayoutNode(child, panelId);
    if (outcome.removed) removed = true;
    if (outcome.node) children.push(outcome.node);
  }
  if (!removed) return { node, removed: false };
  if (children.length === 1) return { node: children[0]!, removed: true };
  if (children.length === 0) return { node: null, removed: true };
  const sizes =
    node.sizes && node.sizes.length === children.length
      ? node.sizes
      : undefined;
  return {
    node: {
      type: "split",
      direction: node.direction,
      ...(sizes ? { sizes } : {}),
      children,
    },
    removed: true,
  };
}

class ArrangeError extends Error {}

/**
 * One node taking the place of several: a tab group that shed a tab, followed
 * by that tab and the panel dropped beside it. The parent decides whether to
 * lay them out flat or to nest the pair next to the group.
 */
class Spread {
  constructor(readonly nodes: LayoutNode[]) {}
}

type Insertion = LayoutNode | Spread;

function isEdge(zone: DropZone): zone is EdgeZone {
  return zone !== "center";
}

function zoneDirection(zone: EdgeZone): "row" | "column" {
  return zone === "left" || zone === "right" ? "row" : "column";
}

/** Dropping on the left or top edge puts the dragged panel first. */
function draggedComesFirst(zone: EdgeZone): boolean {
  return zone === "left" || zone === "top";
}

/**
 * Puts a panel next to (or in a tab group with) an anchor.
 */
function placeBeside(
  anchor: LayoutNode,
  panel: PanelNode,
  zone: DropZone,
): LayoutNode {
  if (!isEdge(zone)) {
    const group: TabsNode = {
      type: "tabs",
      ...(anchor.type === "panel" && anchor.id
        ? { active: anchor.id }
        : {}),
      children: [anchor as PanelNode, panel],
    };
    return group;
  }
  const split: SplitNode = {
    type: "split",
    direction: zoneDirection(zone),
    sizes: [50, 50],
    children: draggedComesFirst(zone)
      ? [panel, anchor]
      : [anchor, panel],
  };
  return split;
}

function withoutSizes(split: SplitNode): SplitNode {
  const rest: SplitNode = { ...split };
  delete rest.sizes;
  return rest;
}

/**
 * Replaces `parent.children[index]` with `nodes`. One node simply takes its
 * place. Several are laid out flat when the parent runs the same way and has
 * room; otherwise the first stays put and the rest nest beside it.
 */
function replaceChild(
  parent: SplitNode,
  index: number,
  nodes: LayoutNode[],
  zone: DropZone,
): LayoutNode {
  const children = [...parent.children];
  if (nodes.length === 1) {
    children[index] = nodes[0]!;
    return { ...parent, children };
  }

  const flat =
    isEdge(zone) &&
    parent.direction === zoneDirection(zone) &&
    parent.children.length - 1 + nodes.length <= MAX_SPLIT_CHILDREN;

  if (flat) {
    children.splice(index, 1, ...nodes);
    // Equal shares read better than a stale ratio for a row that just changed
    // shape; the divider is there to adjust it.
    return withoutSizes({ ...parent, children });
  }
  if (parent.children.length + 1 > MAX_SPLIT_CHILDREN) {
    throw new ArrangeError("这一栏已经放不下更多面板");
  }
  const inner: SplitNode = {
    type: "split",
    direction: isEdge(zone) ? zoneDirection(zone) : parent.direction,
    children: nodes.slice(1),
  };
  children.splice(index, 1, nodes[0]!, inner);
  return withoutSizes({ ...parent, children });
}

function insertPanel(
  node: LayoutNode,
  targetId: string,
  zone: DropZone,
  panel: PanelNode,
): Insertion | null {
  // A leaf is replaced by its parent, which knows what surrounds it.
  if (node.type === "panel") return null;

  const index = node.children.findIndex(
    (child) => child.type === "panel" && child.id === targetId,
  );

  if (node.type === "split") {
    if (index !== -1) {
      const target = node.children[index] as PanelNode;
      if (!isEdge(zone)) {
        const group: TabsNode = {
          type: "tabs",
          active: targetId,
          children: [target, panel],
        };
        return replaceChild(node, index, [group], zone);
      }
      const sameDirection = node.direction === zoneDirection(zone);
      if (sameDirection && node.children.length < MAX_SPLIT_CHILDREN) {
        return replaceChild(
          node,
          index,
          draggedComesFirst(zone) ? [panel, target] : [target, panel],
          zone,
        );
      }
      return replaceChild(node, index, [placeBeside(target, panel, zone)], zone);
    }
    for (const [childIndex, child] of node.children.entries()) {
      const insertion = insertPanel(child, targetId, zone, panel);
      if (insertion) {
        return replaceChild(
          node,
          childIndex,
          insertion instanceof Spread ? insertion.nodes : [insertion],
          zone,
        );
      }
    }
    return null;
  }

  // A tab group only holds panels, so the target is a direct child or absent.
  if (index === -1) return null;
  const target = node.children[index]!;

  if (!isEdge(zone)) {
    if (node.children.length >= MAX_TABS_CHILDREN) {
      throw new ArrangeError("这组标签已经满了,放不下面板");
    }
    const children = [...node.children];
    children.splice(index + 1, 0, panel);
    return { ...node, children };
  }

  // Out to an edge: the target leaves the group and takes the panel with it.
  const rest = node.children.filter((child) => child.id !== targetId);
  if (rest.length === 0) return placeBeside(target, panel, zone);
  const group: TabsNode = {
    ...node,
    children: rest,
    active: node.active === targetId ? rest[0]!.id : node.active,
  };
  return new Spread([
    group,
    ...(draggedComesFirst(zone) ? [panel, target] : [target, panel]),
  ]);
}

/**
 * Moves a panel to where it was dropped.
 *
 * The panel is taken out first, then put next to its target in whatever shape
 * the tree has after that — which is why dropping A on B's right swaps them
 * rather than putting A back where it was.
 */
export function arrangePanels(
  root: LayoutNode,
  input: ArrangeInput,
): LayoutResult {
  const { panelId, targetId, zone } = input;
  if (!DROP_ZONES.includes(zone)) {
    return { ok: false, message: "未知的放置位置" };
  }
  // Dropping a panel on itself leaves the desk exactly as it was.
  if (panelId === targetId) return { ok: true, root };

  const dragged = findPanel(root, panelId);
  if (!dragged) return { ok: false, message: `面板 ${panelId} 不存在` };

  let working: LayoutNode = root;
  if (countPanels(root) > 1) {
    const outcome = removeLayoutNode(root, panelId);
    if (!outcome.node) return { ok: false, message: "至少保留一个面板" };
    working = outcome.node;
  }

  if (!findPanel(working, targetId)) {
    return { ok: false, message: `面板 ${targetId} 不存在` };
  }

  try {
    if (working.type === "panel") {
      // Only one panel is left and it is the target: there is no parent to
      // insert into, so the split (or tab group) becomes the root.
      return { ok: true, root: placeBeside(working, dragged, zone) };
    }
    const insertion = insertPanel(working, targetId, zone, dragged);
    if (!insertion) return { ok: false, message: `面板 ${targetId} 不存在` };
    if (!(insertion instanceof Spread)) return { ok: true, root: insertion };
    if (!isEdge(zone)) return { ok: true, root: insertion.nodes[0]! };
    const spread: SplitNode = {
      type: "split",
      direction: zoneDirection(zone),
      children: insertion.nodes,
    };
    return { ok: true, root: spread };
  } catch (error) {
    if (error instanceof ArrangeError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

export const MIN_SPLIT_SHARE = 4;

/** Percentages that add up to 100, or null when they cannot be made to. */
export function normalizeSplitSizes(
  sizes: readonly number[],
  count: number,
): number[] | null {
  if (sizes.length !== count) return null;
  if (sizes.some((size) => !Number.isFinite(size))) return null;
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total <= 0) return null;
  return sizes.map((size) =>
    Math.round(Math.max(0, Math.min(100, (size / total) * 100)) * 100) / 100,
  );
}

const SPLIT_PATH = /^\/views\/root((?:\/children\/\d+)*)$/;

/**
 * Sets the shares of the split at `path`. Nested splits are addressed by the
 * indexes on the way down, as in `/views/root/children/1`.
 */
export function setSplitSizes(
  root: LayoutNode,
  path: string,
  sizes: readonly number[],
): LayoutResult {
  const match = SPLIT_PATH.exec(path);
  if (!match) return { ok: false, message: "分栏位置写法不对" };

  const next = structuredClone(root);
  let node: LayoutNode = next;
  for (const step of match[1]!.split("/children/").filter(Boolean)) {
    if (node.type === "panel") {
      return { ok: false, message: "这个位置不是分栏" };
    }
    node = node.children[Number(step)]!;
    if (!node) return { ok: false, message: "这个位置不存在" };
  }
  if (node.type !== "split") {
    return { ok: false, message: "这个位置不是分栏" };
  }

  const normalized = normalizeSplitSizes(sizes, node.children.length);
  if (!normalized) {
    return {
      ok: false,
      message: "分栏比例数量须与子面板数一致,且至少有一个大于零",
    };
  }
  node.sizes = normalized;
  return { ok: true, root: next };
}
