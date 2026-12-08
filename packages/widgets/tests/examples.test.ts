import { describe, expect, it } from "vitest";

import { validateWorkspace } from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
} from "@openbuddy/core/node";

import { widgetRegistry } from "@openbuddy/core/vocabulary";

const repoRoot = findRepoRoot();
const schema = loadWorkspaceSchema(repoRoot);
const examples = loadWorkspaceExamples(repoRoot);

describe("example workspaces", () => {
  it("loads exactly the three documented examples", () => {
    expect(examples.map((example) => example.id)).toEqual([
      "coding",
      "light-office",
      "video",
    ]);
  });

  for (const example of examples) {
    it(`${example.id} validates with zero errors and zero warnings`, () => {
      const result = validateWorkspace(example.raw, {
        schema,
        registry: widgetRegistry,
      });
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
      expect(result.ok).toBe(true);
    });
  }
});
