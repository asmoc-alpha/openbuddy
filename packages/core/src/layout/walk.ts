import type {
  LayoutNode,
  PanelNode,
  SurfaceRegions,
} from "../types/workspace";

export interface PanelVisit {
  panel: PanelNode;
  /** JSON Pointer to the panel node. */
  path: string;
  /** True when the panel is a direct child of a tabs node. */
  insideTabs: boolean;
}

export function walkPanels(
  root: LayoutNode,
  rootPath = "/views/root",
): PanelVisit[] {
  const visits: PanelVisit[] = [];

  const visit = (node: LayoutNode, path: string, insideTabs: boolean): void => {
    switch (node.type) {
      case "panel":
        visits.push({ panel: node, path, insideTabs });
        return;
      case "tabs":
        node.children.forEach((child, index) => {
          visit(child, `${path}/children/${index}`, true);
        });
        return;
      case "split":
        node.children.forEach((child, index) => {
          visit(child, `${path}/children/${index}`, insideTabs);
        });
        return;
    }
  };

  visit(root, rootPath, false);
  return visits;
}

export interface RegionPanelVisit {
  panel: PanelNode;
  path: string;
  region: keyof SurfaceRegions;
  index: number;
}

export function walkRegionPanels(
  regions: SurfaceRegions | undefined,
): RegionPanelVisit[] {
  if (!regions) return [];
  const visits: RegionPanelVisit[] = [];
  for (const region of [
    "header",
    "sidebar",
    "footer",
    "overlay",
    "splash",
  ] as const) {
    const panels = regions[region];
    if (!panels) continue;
    panels.forEach((panel, index) => {
      visits.push({
        panel,
        path: `/views/regions/${region}/${index}`,
        region,
        index,
      });
    });
  }
  return visits;
}

export interface SplitVisit {
  direction: "row" | "column";
  sizeCount: number | undefined;
  childCount: number;
  path: string;
}

export function walkSplits(root: LayoutNode, rootPath = "/views/root"): SplitVisit[] {
  const visits: SplitVisit[] = [];

  const visit = (node: LayoutNode, path: string): void => {
    if (node.type === "split") {
      visits.push({
        direction: node.direction,
        sizeCount: node.sizes?.length,
        childCount: node.children.length,
        path,
      });
      node.children.forEach((child, index) => {
        visit(child, `${path}/children/${index}`);
      });
    } else if (node.type === "tabs") {
      node.children.forEach((child, index) => {
        visit(child, `${path}/children/${index}`);
      });
    }
  };

  visit(root, rootPath);
  return visits;
}
