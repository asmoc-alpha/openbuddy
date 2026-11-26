import { readFileSync } from "node:fs";
import path from "node:path";

import { findRepoRoot } from "./repo-root";

export function loadWorkspaceSchema(repoRoot = findRepoRoot()): object {
  const file = path.join(repoRoot, "schema/workspace.schema.json");
  return JSON.parse(readFileSync(file, "utf8")) as object;
}
