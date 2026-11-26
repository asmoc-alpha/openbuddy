import type { WidgetRegistry } from "../types/registry";
import type {
  ResolvedNode,
  ResolvedPanel,
  ResolvedRegions,
  ResolvedSplit,
  ResolvedTabs,
  ResolveResult,
} from "../types/resolved";
import type { ValidationIssue } from "../types/validation";
import type {
  LayoutNode,
  PanelNode,
  SplitNode,
  SurfaceRegions,
  TabsNode,
  Workspace,
} from "../types/workspace";

import { validateWidgetProps } from "../validation/ajv";
import {
  BUILTIN_CAPABILITIES,
  isCapabilityGranted,
} from "../validation/capability";
import { createIssue } from "../validation/issues";

export interface ResolveOptions {
  builtinCapabilities?: readonly string[];
}

/**
 * Deterministic workspace.json → render tree. Unknown or unauthorized panels
 * degrade to placeholders instead of failing the whole page.
 */
export function resolveWorkspaceLayout(
  workspace: Workspace,
  registry: WidgetRegistry,
  options: ResolveOptions = {},
): ResolveResult {
  const builtins = options.builtinCapabilities ?? BUILTIN_CAPABILITIES;
  const diagnostics: ValidationIssue[] = [];
  let panelCounter = 0;

  const resolveNode = (node: LayoutNode): ResolvedNode => {
    switch (node.type) {
      case "panel": {
        const index = panelCounter++;
        return resolvePanel(
          node,
          index,
          `/views/root/panel/${index}`,
          workspace,
          registry,
          builtins,
          diagnostics,
        );
      }
      case "tabs":
        return resolveTabs(node, resolveNode);
      case "split":
        return resolveSplit(node, resolveNode);
    }
  };

  const root = resolveNode(workspace.views.root);
  const regions = resolveRegions(
    workspace.views.regions,
    () => panelCounter++,
    workspace,
    registry,
    builtins,
    diagnostics,
  );

  return {
    root,
    ...(regions ? { regions } : {}),
    diagnostics,
  };
}

function resolveRegions(
  regions: SurfaceRegions | undefined,
  nextIndex: () => number,
  workspace: Workspace,
  registry: WidgetRegistry,
  builtins: readonly string[],
  diagnostics: ValidationIssue[],
): ResolvedRegions | undefined {
  if (!regions) return undefined;
  const resolved: ResolvedRegions = {};
  for (const region of [
    "header",
    "sidebar",
    "footer",
    "overlay",
    "splash",
  ] as const) {
    const panels = regions[region];
    if (!panels) continue;
    resolved[region] = panels.map((panel, index) => {
      const panelIndex = nextIndex();
      return resolvePanel(
        panel,
        panelIndex,
        `/views/regions/${region}/${index}`,
        workspace,
        registry,
        builtins,
        diagnostics,
      );
    });
  }
  return resolved;
}

function resolvePanel(
  panel: PanelNode,
  index: number,
  panelPath: string,
  workspace: Workspace,
  registry: WidgetRegistry,
  builtins: readonly string[],
  diagnostics: ValidationIssue[],
): ResolvedPanel {
  const name = panel.widget.widget;
  const props = panel.widget.props ?? {};
  const manifest = registry.get(name);
  const panelDiagnostics: ValidationIssue[] = [];
  let status: ResolvedPanel["status"] = "ready";

  if (!manifest) {
    status = "unknown-widget";
    panelDiagnostics.push(
      createIssue(
        "unknown-widget",
        panelPath,
        `widget "${name}" 不在注册表中`,
        "error",
      ),
    );
  } else {
    const propsResult = validateWidgetProps(manifest, props);
    const missingDeps = manifest.dataDeps.filter(
      (dep) => !isCapabilityGranted(dep, workspace.grants, builtins),
    );

    if (!manifest.implemented) {
      status = "unimplemented";
    } else if (!propsResult.valid) {
      status = "invalid-props";
      for (const error of propsResult.errors) {
        panelDiagnostics.push(
          createIssue(
            `widget-props.${error.keyword}`,
            panelPath,
            `${name} props 校验失败: ${error.message ?? "invalid"}`,
            "error",
          ),
        );
      }
    } else if (missingDeps.length > 0) {
      status = "missing-grant";
      for (const dep of missingDeps) {
        panelDiagnostics.push(
          createIssue(
            "missing-grant",
            panelPath,
            `widget "${name}" 需要能力 ${dep},但工作台未授予`,
            "error",
            { capability: dep },
          ),
        );
      }
    }
  }

  diagnostics.push(...panelDiagnostics);

  return {
    kind: "panel",
    id: panel.id ?? `panel-${index}`,
    title: panel.title ?? manifest?.displayName ?? manifest?.name ?? name,
    widget: name,
    ...(manifest?.displayName ? { displayName: manifest.displayName } : {}),
    props,
    category: manifest?.category,
    status,
    diagnostics: panelDiagnostics,
    provenance: panel.provenance,
    ...(panel.placement ? { placement: panel.placement } : {}),
    ...(panel.presence ? { presence: panel.presence } : {}),
  };
}

function resolveTabs(
  node: TabsNode,
  resolveNode: (node: LayoutNode) => ResolvedNode,
): ResolvedTabs {
  const children = node.children.map((child) => {
    const resolved = resolveNode(child);
    return resolved as ResolvedPanel;
  });
  const active =
    node.active && children.some((child) => child.id === node.active)
      ? node.active
      : (children[0]?.id ?? "");
  return {
    kind: "tabs",
    active,
    ...(node.showTriggers !== undefined
      ? { showTriggers: node.showTriggers }
      : {}),
    children,
  };
}

function resolveSplit(
  node: SplitNode,
  resolveNode: (node: LayoutNode) => ResolvedNode,
): ResolvedSplit {
  return {
    kind: "split",
    direction: node.direction,
    sizes: normalizeSizes(node.sizes, node.children.length),
    children: node.children.map(resolveNode),
  };
}

export function normalizeSizes(
  sizes: number[] | undefined,
  childCount: number,
): number[] {
  if (childCount === 0) return [];
  const equal = (): number[] => roundPercentages(Array(childCount).fill(1));

  if (!sizes || sizes.length !== childCount) return equal();
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (!Number.isFinite(total) || total <= 0) return equal();
  return roundPercentages(sizes);
}

function roundPercentages(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return values.map(() => round(100 / values.length));
  }
  return values.map((value) => round((value / total) * 100));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function collectPanels(root: ResolvedNode): ResolvedPanel[] {
  const panels: ResolvedPanel[] = [];
  const visit = (node: ResolvedNode): void => {
    if (node.kind === "panel") {
      panels.push(node);
      return;
    }
    node.children.forEach(visit);
  };
  visit(root);
  return panels;
}
