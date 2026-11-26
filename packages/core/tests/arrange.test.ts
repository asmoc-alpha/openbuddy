import { describe, expect, it } from "vitest";

import {
  arrangePanels,
  composeWorkspace,
  countPanels,
  normalizeSplitSizes,
  removeLayoutNode,
  setSplitSizes,
  walkPanels,
  type LayoutNode,
  type PanelNode,
  type SplitNode,
  type TabsNode,
  type Workspace,
} from "@openbuddy/core";

import { asPanel, asSplit, asTabs } from "./helpers";

function panel(id: string): PanelNode {
  return { type: "panel", id, title: id.toUpperCase(), widget: { widget: "chat-thread" } };
}
function split(
  direction: "row" | "column",
  children: LayoutNode[],
  sizes?: number[],
): SplitNode {
  return { type: "split", direction, ...(sizes ? { sizes } : {}), children };
}
function tabs(children: PanelNode[], active = children[0]!.id!): TabsNode {
  return { type: "tabs", active, children };
}

function fromRoot(root: LayoutNode): Workspace {
  return {
    version: "1.0.0",
    revision: 1,
    title: "测试台",
    views: { root },
    actions: [],
    agents: [],
  };
}

/** ( A | ( B / C ) ) — a row whose right half is split top and bottom. */
function desk(): LayoutNode {
  return split(
    "row",
    [panel("a"), split("column", [panel("b"), panel("c")])],
    [40, 60],
  );
}

function ids(node: LayoutNode): string[] {
  return walkPanels(node).map((visit) => visit.panel.id ?? "?");
}

function move(
  root: LayoutNode,
  panelId: string,
  targetId: string,
  zone: Parameters<typeof arrangePanels>[1]["zone"],
): LayoutNode {
  const result = arrangePanels(root, { panelId, targetId, zone });
  if (!result.ok) throw new Error(result.message);
  return result.root;
}

describe("setSplitSizes", () => {
  it("sets the shares of the root split", () => {
    const result = setSplitSizes(desk(), "/views/root", [1, 3]);
    if (!result.ok) throw new Error(result.message);
    expect(asSplit(result.root).sizes).toEqual([25, 75]);
  });

  it("reaches a nested split by path and leaves the rest alone", () => {
    const root = desk();
    const result = setSplitSizes(root, "/views/root/children/1", [70, 30]);
    if (!result.ok) throw new Error(result.message);
    expect(asSplit(asSplit(result.root).children[1]!).sizes).toEqual([70, 30]);
    expect(asSplit(result.root).sizes).toEqual([40, 60]);
    expect(asSplit(asSplit(root).children[1]!).sizes).toBeUndefined();
  });

  it("rejects what is not a split, a bad arity and a zero total", () => {
    const root = desk();
    expect(setSplitSizes(root, "/views/root/children/0", [50, 50]).ok).toBe(false);
    expect(setSplitSizes(root, "/views/root/children/9", [50, 50]).ok).toBe(false);
    expect(setSplitSizes(root, "/views/regions", [50, 50]).ok).toBe(false);
    expect(setSplitSizes(root, "../root", [50, 50]).ok).toBe(false);
    expect(setSplitSizes(root, "/views/root", [50]).ok).toBe(false);
    expect(setSplitSizes(root, "/views/root", [0, 0]).ok).toBe(false);
    expect(setSplitSizes(root, "/views/root", [50, Number.NaN]).ok).toBe(false);
  });

  it("normalises any scale to shares that add up to 100", () => {
    expect(normalizeSplitSizes([2, 2, 4], 3)).toEqual([25, 25, 50]);
    expect(normalizeSplitSizes([3], 1)).toEqual([100]);
  });

  it("round-trips through compose", () => {
    const workspace = fromRoot(desk());
    const result = composeWorkspace(workspace, {
      type: "resize",
      path: "/views/root",
      sizes: [65, 35],
    });
    if (!result.ok) throw new Error(result.message);
    expect(asSplit(result.workspace.views.root).sizes).toEqual([65, 35]);
    expect(
      composeWorkspace(workspace, { type: "resize", path: "/views/root", sizes: [65] })
        .ok,
    ).toBe(false);
  });
});

describe("arrangePanels", () => {
  it("drops beside a target whose own split runs the other way", () => {
    const root = move(desk(), "a", "c", "right");
    // C lives in a column, so A lands next to it in a new row.
    expect(ids(root)).toEqual(["b", "c", "a"]);
    expect(asSplit(asSplit(root).children[1]!).direction).toBe("row");
  });

  it("drops flat into a split that runs the same way, dropping the stale ratio", () => {
    const root = move(desk(), "c", "b", "left");
    expect(ids(root)).toEqual(["a", "c", "b"]);
    expect(asSplit(root).sizes).toBeUndefined();
    expect(countPanels(root)).toBe(3);
  });

  it("keeps every panel and reaches the target at any depth", () => {
    const root = move(desk(), "a", "b", "right");
    expect(ids(root)).toEqual(["b", "a", "c"]);
    expect(countPanels(root)).toBe(3);
  });

  it("groups two panels as tabs and leaves the target as the open tab", () => {
    const root = move(desk(), "b", "a", "center");
    const group = asTabs(asSplit(root).children[0]!);
    expect(group.active).toBe("a");
    expect(ids(group)).toEqual(["a", "b"]);
    // The column that held B now holds C alone, so it gives way to it.
    expect(asSplit(root).children[1]).toEqual(
      asPanel(asSplit(asSplit(desk()).children[1]!).children[1]!),
    );
  });

  it("nests when the target's split runs the other way", () => {
    const root = move(desk(), "c", "a", "top");
    // A is in a row and C was dropped above it: the two stack inside that slot.
    expect(asSplit(root).direction).toBe("row");
    expect(ids(asSplit(root).children[0]!)).toEqual(["c", "a"]);
    expect(ids(root)).toEqual(["c", "a", "b"]);
  });

  it("drops into a tab group", () => {
    const root = move(split("row", [tabs([panel("x"), panel("y")]), panel("z")]), "z", "x", "center");
    expect(ids(root)).toEqual(["x", "z", "y"]);
    expect(asTabs(root).active).toBe("x");
  });

  it("pulls a tab out to an edge and leaves the rest of its group where it was", () => {
    const grouped = tabs([panel("x"), panel("z"), panel("y")]);
    const root = move(grouped, "z", "y", "bottom");
    expect(ids(root)).toEqual(["x", "y", "z"]);
    expect(asSplit(root).direction).toBe("column");
    expect(ids(asSplit(root).children[0]!)).toEqual(["x"]);
  });

  it("lays a shed tab and its new neighbour out flat when the parent runs that way", () => {
    const root = move(
      split("row", [tabs([panel("x"), panel("y")]), panel("z"), panel("w")]),
      "z",
      "y",
      "left",
    );
    expect(ids(root)).toEqual(["x", "z", "y", "w"]);
    expect(asSplit(root).children.every((child) => child.type !== "split")).toBe(true);
  });

  it("puts the dragged panel above the tab it landed on, group first", () => {
    const root = move(
      split("row", [tabs([panel("x"), panel("y")]), panel("z")]),
      "z",
      "y",
      "top",
    );
    expect(asSplit(root).direction).toBe("column");
    expect(ids(root)).toEqual(["x", "z", "y"]);
  });

  it("nests the pair beside the group when the parent runs the other way", () => {
    const root = move(
      split("column", [tabs([panel("x"), panel("y")]), split("row", [panel("z"), panel("w")])]),
      "z",
      "y",
      "left",
    );
    // The parent is a column and the drop was to the left: the pair gets its
    // own row, and the group keeps its slot above it.
    expect(asSplit(root).direction).toBe("column");
    expect(ids(asSplit(root).children[0]!)).toEqual(["x"]);
    expect(asSplit(asSplit(root).children[1]!).direction).toBe("row");
    expect(ids(asSplit(root).children[1]!)).toEqual(["z", "y"]);
    expect(ids(root)).toEqual(["x", "z", "y", "w"]);
  });

  it("swaps the two panels of a two-panel desk", () => {
    const root = move(split("row", [panel("a"), panel("b")]), "a", "b", "right");
    expect(ids(root)).toEqual(["b", "a"]);
  });

  it("treats a group that only held the target as a plain panel", () => {
    const root = move(tabs([panel("x")], "x"), "x", "x", "right");
    expect(ids(root)).toEqual(["x"]);
  });

  it("refuses what it cannot do and says why", () => {
    const root = desk();
    expect(arrangePanels(root, { panelId: "zz", targetId: "a", zone: "left" })).toEqual({
      ok: false,
      message: "面板 zz 不存在",
    });
    expect(
      arrangePanels(root, {
        panelId: "a",
        targetId: "a",
        zone: "middle" as never,
      }),
    ).toEqual({ ok: false, message: "未知的放置位置" });
    expect(arrangePanels(root, { panelId: "a", targetId: "zz", zone: "left" })).toEqual({
      ok: false,
      message: "面板 zz 不存在",
    });
  });

  it("will not overfill a tab group", () => {
    const full = tabs(["p", "q", "r", "s"].map(panel));
    const root = split("row", [full, panel("x")]);
    const result = arrangePanels(root, { panelId: "x", targetId: "p", zone: "center" });
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ message: expect.stringContaining("满") });
    // Refused means untouched.
    expect(ids(root)).toEqual(["p", "q", "r", "s", "x"]);
  });

  it("does not mutate the tree it was given", () => {
    const root = desk();
    const before = JSON.stringify(root);
    move(root, "a", "b", "bottom");
    removeLayoutNode(root, "a");
    expect(JSON.stringify(root)).toBe(before);
  });

  it("round-trips through compose", () => {
    const result = composeWorkspace(fromRoot(desk()), {
      type: "arrange",
      panelId: "a",
      targetId: "c",
      zone: "right",
    });
    if (!result.ok) throw new Error(result.message);
    expect(ids(result.workspace.views.root)).toEqual(["b", "c", "a"]);
    expect(
      composeWorkspace(fromRoot(desk()), {
        type: "arrange",
        panelId: "nope",
        targetId: "a",
        zone: "right",
      }),
    ).toEqual({ ok: false, message: "面板 nope 不存在" });
  });
});
