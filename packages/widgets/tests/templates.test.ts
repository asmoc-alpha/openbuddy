import { describe, expect, it } from "vitest";

import {
  collectPanels,
  resolveWorkspaceLayout,
  validateWorkspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceSchema,
  loadWorkspaceTemplates,
} from "@openbuddy/core/node";

import { widgetRegistry } from "@openbuddy/core/vocabulary";

const repoRoot = findRepoRoot();
const schema = loadWorkspaceSchema(repoRoot);
const templates = loadWorkspaceTemplates(repoRoot);

describe("workspace templates", () => {
  it("loads the coding war-room template", () => {
    expect(templates.map((template) => template.id)).toContain(
      "coding-war-room",
    );
  });

  it("validates every template with zero errors and warnings", () => {
    for (const template of templates) {
      const result = validateWorkspace(template.raw, {
        schema,
        registry: widgetRegistry,
      });
      expect(result.errors, template.id).toEqual([]);
      expect(result.warnings, template.id).toEqual([]);
      expect(result.ok, template.id).toBe(true);
    }
  });

  it("resolves the light-office v1 shell regions", () => {
    const template = templates.find((item) => item.id === "light-office-v1");
    if (!template) throw new Error("light-office-v1 template missing");
    const result = validateWorkspace(template.raw, {
      schema,
      registry: widgetRegistry,
    });
    if (!result.ok) throw new Error("light-office-v1 template invalid");

    const resolved = resolveWorkspaceLayout(result.workspace, widgetRegistry);
    expect(resolved.diagnostics).toEqual([]);
    expect(resolved.regions?.header?.map((panel) => panel.widget)).toEqual([
      "nav-tabs",
    ]);
    expect(resolved.regions?.sidebar?.map((panel) => panel.widget)).toEqual([
      "file-list",
      "agent-roster",
    ]);
    expect(resolved.regions?.overlay?.map((panel) => panel.widget)).toEqual([
      "task-progress",
    ]);
    expect(resolved.regions?.splash?.map((panel) => panel.widget)).toEqual([
      "splash-brand",
    ]);
    expect(
      resolved.regions?.splash?.[0]?.presence?.mode,
    ).toBe("transient");

    const rootPanels = collectPanels(resolved.root);
    expect(rootPanels.map((panel) => panel.widget)).toEqual([
      "slide-editor",
      "document-editor",
      "chat-thread",
    ]);
    expect(
      resolved.root.kind === "tabs" ? resolved.root.showTriggers : undefined,
    ).toBe(false);
  });

  it("resolves the daily office shell regions", () => {
    const template = templates.find((item) => item.id === "daily-office-v1");
    if (!template) throw new Error("daily-office-v1 template missing");
    const result = validateWorkspace(template.raw, {
      schema,
      registry: widgetRegistry,
    });
    if (!result.ok) throw new Error("daily-office-v1 template invalid");

    const resolved = resolveWorkspaceLayout(result.workspace, widgetRegistry);
    expect(resolved.diagnostics).toEqual([]);

    expect(resolved.regions?.header?.map((panel) => panel.widget)).toEqual([
      "day-brief",
    ]);
    expect(resolved.regions?.sidebar?.map((panel) => panel.widget)).toEqual([
      "today-inbox",
      "agent-roster",
    ]);
    expect(resolved.regions?.overlay?.map((panel) => panel.widget)).toEqual([
      "task-progress",
    ]);
    expect(resolved.regions?.splash?.map((panel) => panel.widget)).toEqual([
      "daily-briefing",
    ]);
    expect(resolved.regions?.splash?.[0]?.presence?.repeat).toBe("once-per-day");

    const rootPanels = collectPanels(resolved.root);
    expect(rootPanels.map((panel) => panel.widget)).toEqual([
      "slide-editor",
      "document-editor",
      "file-list",
      "chat-thread",
    ]);
    expect(rootPanels.every((panel) => panel.status === "ready")).toBe(true);

    const assistant = collectPanels(resolved.root).find(
      (panel) => panel.widget === "chat-thread",
    );
    expect(assistant?.props.attachTo).toBe("body");
  });

  it("resolves the war-room panels to ready widgets", () => {
    const template = templates.find((item) => item.id === "coding-war-room");
    if (!template) throw new Error("war-room template missing");
    const result = validateWorkspace(template.raw, {
      schema,
      registry: widgetRegistry,
    });
    if (!result.ok) throw new Error("war-room template invalid");

    const resolved = resolveWorkspaceLayout(result.workspace, widgetRegistry);
    expect(resolved.diagnostics).toEqual([]);
    const panels = collectPanels(resolved.root);
    expect(panels.map((panel) => panel.widget)).toEqual([
      "task-board",
      "run-viewer",
      "agent-roster",
    ]);
    expect(panels.every((panel) => panel.status === "ready")).toBe(true);
  });
});
