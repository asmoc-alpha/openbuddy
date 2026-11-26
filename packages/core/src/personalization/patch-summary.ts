import type { Operation } from "fast-json-patch";

export function changedPathsOf(patch: readonly Operation[]): string[] {
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const operation of patch) {
    if (seen.has(operation.path)) continue;
    seen.add(operation.path);
    paths.push(operation.path);
  }
  return paths;
}

export function summarizePatch(patch: readonly Operation[]): string {
  if (patch.length === 0) return "没有改动";
  const paths = changedPathsOf(patch);
  if (paths.length <= 3) {
    return `${patch.length} 处改动:${paths.join("、")}`;
  }
  return `${patch.length} 处改动,涉及 ${paths.length} 个字段`;
}
