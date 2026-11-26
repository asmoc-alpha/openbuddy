import type { PlanIssue } from "../types/plan";
import type { WidgetManifest } from "../types/registry";

export interface GrantPanel {
  plugin: string;
  props?: Record<string, unknown>;
}

export function normalizeScope(
  raw: unknown,
): { ok: true; scope?: string } | { ok: false } {
  if (raw === undefined) return { ok: true };
  if (typeof raw !== "string") return { ok: false };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true };
  if (trimmed.startsWith("/")) return { ok: false };
  const withoutPrefix = trimmed.replace(/^\.\//, "");
  const segments = withoutPrefix.split("/").filter(Boolean);
  if (segments.includes("..")) return { ok: false };
  const cleaned = segments.join("/");
  if (!cleaned) return { ok: true };
  return { ok: true, scope: cleaned };
}

export function scopedGrant(base: string, scope: string): string {
  if (scope.endsWith("/**")) return `${base}:${scope}`;
  return `${base}:${scope.replace(/\/+$/, "")}/**`;
}

/**
 * Derives capabilities from the plugins placed in a workspace. This is the
 * only source of grants for AI-generated drafts; the model never authors them.
 */
export function deriveGrantsFromPanels(
  panels: readonly GrantPanel[],
  manifests: readonly WidgetManifest[],
): { grants: string[]; issues: PlanIssue[] } {
  const byName = new Map(manifests.map((manifest) => [manifest.name, manifest]));
  const grants = new Set<string>();
  const issues: PlanIssue[] = [];

  for (const [index, panel] of panels.entries()) {
    const manifest = byName.get(panel.plugin);
    if (!manifest) continue;

    for (const dep of manifest.dataDeps) {
      if (
        dep === "fs.read" &&
        (panel.plugin === "file-list" || panel.plugin === "file-tree")
      ) {
        const rawScope = panel.props?.source ?? panel.props?.root;
        const scope = normalizeScope(rawScope);
        if (!scope.ok) {
          issues.push({
            path: `panels[${index}].props`,
            message: `插件 ${panel.plugin} 的路径不能是绝对路径或包含 ..`,
          });
          continue;
        }
        if (scope.scope) {
          grants.add(scopedGrant("fs.read", scope.scope));
        } else {
          grants.add("fs.read");
        }
        continue;
      }
      grants.add(dep);
    }
  }

  return { grants: [...grants].sort(), issues };
}
