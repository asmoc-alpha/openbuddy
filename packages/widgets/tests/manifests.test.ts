import { describe, expect, it } from "vitest";

import {
  validateWidgetProps,
  validateWorkspace,
  walkPanels,
  type Workspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
} from "@openbuddy/core/node";

import { widgetManifests, widgetRegistry } from "@openbuddy/core/vocabulary";

describe("widget manifests", () => {
  it("has unique names", () => {
    const names = widgetManifests.map((manifest) => manifest.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("marks exactly the implemented widgets", () => {
    const implemented = widgetManifests
      .filter((manifest) => manifest.implemented)
      .map((manifest) => manifest.name)
      .sort();
    expect(implemented).toEqual([
      "agent-roster",
      "chat-thread",
      "daily-briefing",
      "day-brief",
      "diff-view",
      "document-editor",
      "file-list",
      "file-tree",
      "nav-tabs",
      "run-viewer",
      "slide-editor",
      "splash-brand",
      "task-board",
      "task-progress",
      "terminal",
      "today-inbox",
    ]);
  });

  it("registers every widget referenced by the examples", () => {
    const repoRoot = findRepoRoot();
    const schema = loadWorkspaceSchema(repoRoot);
    for (const example of loadWorkspaceExamples(repoRoot)) {
      const result = validateWorkspace(example.raw, {
        schema,
        registry: widgetRegistry,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      for (const { panel } of walkPanels(result.workspace.views.root)) {
        expect(widgetRegistry.has(panel.widget.widget)).toBe(true);
      }
    }
  });

  it("validates example panel props against their manifests", () => {
    const repoRoot = findRepoRoot();
    const schema = loadWorkspaceSchema(repoRoot);
    for (const example of loadWorkspaceExamples(repoRoot)) {
      const result = validateWorkspace(example.raw, {
        schema,
        registry: widgetRegistry,
      });
      if (!result.ok) throw new Error(`${example.id} did not validate`);
      const workspace: Workspace = result.workspace;
      for (const { panel } of walkPanels(workspace.views.root)) {
        const manifest = widgetRegistry.get(panel.widget.widget);
        if (!manifest) throw new Error(`unregistered ${panel.widget.widget}`);
        const props = validateWidgetProps(
          manifest,
          panel.widget.props ?? {},
        );
        expect(props.errors).toEqual([]);
      }
    }
  });

  it("enforces closed props schemas", () => {
    const fileList = widgetRegistry.get("file-list");
    const roster = widgetRegistry.get("agent-roster");
    if (!fileList || !roster) throw new Error("manifest missing");

    expect(
      validateWidgetProps(fileList, { source: "docs/", bogus: true }).valid,
    ).toBe(false);
    expect(validateWidgetProps(roster, { showCost: "yes" }).valid).toBe(false);
    expect(validateWidgetProps(roster, { showCost: true }).valid).toBe(true);
  });
});
