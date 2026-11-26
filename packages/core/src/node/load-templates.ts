import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { findRepoRoot } from "./repo-root";

export interface LoadedTemplate {
  id: string;
  file: string;
  raw: unknown;
}

export function loadWorkspaceTemplates(
  repoRoot = findRepoRoot(),
): LoadedTemplate[] {
  const directory = path.join(repoRoot, "templates");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".workspace.json"))
    .sort()
    .map((name) => ({
      id: name.replace(/\.workspace\.json$/, ""),
      file: path.join(directory, name),
      raw: JSON.parse(
        readFileSync(path.join(directory, name), "utf8"),
      ) as unknown,
    }));
}
