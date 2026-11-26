import type { WidgetRegistry } from "../types/registry";
import type { HostRegion, SurfaceRole } from "../types/surfaces";
import type { ValidationIssue } from "../types/validation";
import type {
  PanelNode,
  SurfaceRegions,
  Workspace,
} from "../types/workspace";

import { walkPanels, walkRegionPanels } from "../layout/walk";
import { validateWidgetProps } from "./ajv";
import {
  BUILTIN_CAPABILITIES,
  isCapabilityGranted,
} from "./capability";
import { createIssue } from "./issues";

/**
 * Widget two-layer validation: name ∈ registry, props pass the widget's own
 * propsSchema, category fits its slot, and dataDeps ⊆ grants.
 */
const REGION_HOST: Record<keyof SurfaceRegions, HostRegion> = {
  header: "app.header",
  sidebar: "app.sidebar",
  footer: "app.footer",
  overlay: "app.overlay",
  splash: "app.splash",
};

const REGION_ROLES: Record<keyof SurfaceRegions, SurfaceRole[]> = {
  header: ["navigation", "chrome", "content"],
  sidebar: ["navigation", "chrome", "content"],
  footer: ["chrome", "navigation"],
  overlay: ["overlay", "transient"],
  splash: ["transient"],
};

export function checkWidgets(
  workspace: Workspace,
  registry: WidgetRegistry,
  builtins: readonly string[] = BUILTIN_CAPABILITIES,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const checkPanel = (
    panel: PanelNode,
    path: string,
    insideTabs: boolean,
    region?: keyof SurfaceRegions,
  ): void => {
    const widgetPath = `${path}/widget`;
    const name = panel.widget.widget;
    const manifest = registry.get(name);

    if (!manifest) {
      issues.push(
        createIssue(
          "unknown-widget",
          `${widgetPath}/widget`,
          `widget "${name}" 不在注册表中`,
          "error",
          { widget: name },
        ),
      );
      return;
    }

    if (insideTabs && manifest.category !== "content") {
      issues.push(
        createIssue(
          "widget-category",
          `${widgetPath}/widget`,
          `插件「${manifest.displayName ?? name}」是${
            manifest.category === "side" ? "侧栏类" : "浮层类"
          }面板,不能放进标签组;请把它放在分栏里`,
          "error",
          { widget: name, category: manifest.category },
        ),
      );
    }

    if (region && panel.placement) {
      if (!panel.placement.regions.includes(REGION_HOST[region])) {
        issues.push(
          createIssue(
            "placement-region",
            `${path}/placement/regions`,
            `组件 ${name} 未声明区域 ${REGION_HOST[region]}`,
            "error",
            { widget: name, region: REGION_HOST[region] },
          ),
        );
      }
      if (!REGION_ROLES[region].includes(panel.placement.role)) {
        issues.push(
          createIssue(
            "placement-role",
            `${path}/placement/role`,
            `组件 ${name} 的角色 ${panel.placement.role} 不能出现在 ${region} 区域`,
            "error",
            { widget: name, role: panel.placement.role, region },
          ),
        );
      }
    }

    const props = panel.widget.props ?? {};
    const propsResult = validateWidgetProps(manifest, props);
    for (const error of propsResult.errors) {
      issues.push(
        createIssue(
          `widget-props.${error.keyword}`,
          `${widgetPath}/props${error.instancePath}`,
          `${name} props 校验失败: ${error.message ?? "invalid"}`,
          "error",
          { widget: name },
        ),
      );
    }

    manifest.dataDeps.forEach((dep, depIndex) => {
      if (!isCapabilityGranted(dep, workspace.grants, builtins)) {
        issues.push(
          createIssue(
            "missing-grant",
            `${widgetPath}/widget`,
            `widget "${name}" 需要能力 ${dep},但工作台未授予`,
            "error",
            { widget: name, capability: dep, depIndex },
          ),
        );
      }
    });
  };

  for (const visit of walkPanels(workspace.views.root)) {
    checkPanel(visit.panel, visit.path, visit.insideTabs);
  }
  for (const visit of walkRegionPanels(workspace.views.regions)) {
    checkPanel(visit.panel, visit.path, false, visit.region);
  }

  return issues;
}
