import { existsSync } from "node:fs";
import path from "node:path";

function isRepoRoot(directory: string): boolean {
  return (
    existsSync(path.join(directory, "pnpm-workspace.yaml")) &&
    existsSync(path.join(directory, "schema/workspace.schema.json"))
  );
}

export function findRepoRoot(startDirectory = process.cwd()): string {
  const envRoot = process.env.OPENBUDDY_REPO_ROOT;
  if (envRoot && isRepoRoot(envRoot)) {
    return path.resolve(envRoot);
  }

  let directory = path.resolve(/* turbopackIgnore: true */ startDirectory);
  for (;;) {
    if (isRepoRoot(directory)) return directory;
    const parent = path.dirname(directory);
    if (parent === directory) {
      throw new Error(
        "找不到 OpenBuddy 仓库根目录（缺少 pnpm-workspace.yaml / schema/workspace.schema.json）",
      );
    }
    directory = parent;
  }
}
