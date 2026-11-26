import jsonPatch, { type Operation } from "fast-json-patch";

import type { Workspace } from "../types/workspace";

export interface WorkspaceDiff {
  patch: Operation[];
  changedPaths: string[];
  summary: string;
}

export function diffWorkspace(
  current: Workspace,
  next: Workspace,
): WorkspaceDiff {
  const patch = jsonPatch.compare(current, next);
  const seen = new Set<string>();
  const changedPaths: string[] = [];
  for (const operation of patch) {
    if (seen.has(operation.path)) continue;
    seen.add(operation.path);
    changedPaths.push(operation.path);
  }

  const summary =
    patch.length === 0
      ? "没有改动"
      : changedPaths.length <= 3
        ? `${patch.length} 处改动:${changedPaths.join("、")}`
        : `${patch.length} 处改动,涉及 ${changedPaths.length} 个字段`;

  return { patch, changedPaths, summary };
}
