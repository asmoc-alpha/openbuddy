import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { findRepoRoot } from "./repo-root";

export interface LoadedExample {
  /** File name without `.workspace.json`, e.g. "light-office". */
  id: string;
  file: string;
  raw: unknown;
}

export function loadWorkspaceExamples(repoRoot = findRepoRoot()): LoadedExample[] {
  const directory = path.join(repoRoot, "examples");
  return readdirSync(directory)
    .filter((name) => name.endsWith(".workspace.json"))
    .sort()
    .map((name) => {
      const file = path.join(directory, name);
      return {
        id: name.replace(/\.workspace\.json$/, ""),
        file,
        raw: JSON.parse(readFileSync(file, "utf8")) as unknown,
      };
    });
}
