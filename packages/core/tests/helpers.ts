import {
  createWidgetRegistry,
  validateWorkspace,
  type LayoutNode,
  type PanelNode,
  type SplitNode,
  type TabsNode,
  type ValidationContext,
  type WidgetManifest,
  type Workspace,
} from "@openbuddy/core";

import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
} from "@openbuddy/core/node";

/**
 * Test registry mirrors the four implemented widgets plus the two stubs used
 * by light-office. The real registry contract is tested in the widgets package.
 */
const testManifests: WidgetManifest[] = [
  {
    name: "file-list",
    version: "test",
    category: "side",
    propsSchema: {
      type: "object",
      properties: {
        source: { type: "string" },
        filter: { type: "array", items: { type: "string" } },
        groupBy: { enum: ["week", "none"] },
      },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: ["fs.read"],
    implemented: true,
  },
  {
    name: "slide-editor",
    version: "test",
    category: "content",
    propsSchema: {
      type: "object",
      properties: { grid: { enum: ["smart", "fixed"] } },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: ["fs.read", "fs.write", "office.render"],
    implemented: false,
  },
  {
    name: "document-editor",
    version: "test",
    category: "content",
    propsSchema: {
      type: "object",
      properties: { mode: { enum: ["markdown", "rich-text"] } },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: ["fs.read", "fs.write"],
    implemented: false,
  },
  {
    name: "chat-thread",
    version: "test",
    category: "content",
    propsSchema: {
      type: "object",
      properties: {
        attachTo: { type: "string" },
        knowledge: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: [],
    implemented: true,
  },
  {
    name: "agent-roster",
    version: "test",
    category: "side",
    propsSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: [],
    implemented: true,
  },
];

export const testRegistry = createWidgetRegistry(testManifests);

export const repoRoot = findRepoRoot();
export const workspaceSchema = loadWorkspaceSchema(repoRoot);

export const testContext: ValidationContext = {
  schema: workspaceSchema,
  registry: testRegistry,
};

export function rawExample(id: string): unknown {
  const example = loadWorkspaceExamples(repoRoot).find(
    (candidate) => candidate.id === id,
  );
  if (!example) throw new Error(`example not found: ${id}`);
  return structuredClone(example.raw);
}

export function lightOfficeWorkspace(): Workspace {
  const result = validateWorkspace(rawExample("light-office"), testContext);
  if (!result.ok) {
    throw new Error(
      `light-office fixture is invalid: ${result.errors.map((issue) => issue.code).join(", ")}`,
    );
  }
  return structuredClone(result.workspace);
}

/**
 * The coding fixture uses vocabulary not in the core test registry, so it is
 * returned unvalidated — core tests only exercise integrity/menu semantics on
 * it. Full validation of every example lives in the widgets package.
 */
export function codingWorkspace(): Workspace {
  return rawExample("coding") as Workspace;
}

export function asSplit(node: LayoutNode): SplitNode {
  if (node.type !== "split") throw new Error(`expected split, got ${node.type}`);
  return node;
}

export function asTabs(node: LayoutNode): TabsNode {
  if (node.type !== "tabs") throw new Error(`expected tabs, got ${node.type}`);
  return node;
}

export function asPanel(node: LayoutNode): PanelNode {
  if (node.type !== "panel") throw new Error(`expected panel, got ${node.type}`);
  return node;
}
