/**
 * Hand-written types for the mutable layer (workspace.json).
 * The JSON Schema at schema/workspace.schema.json remains the runtime source
 * of truth; these types describe the same shape with discriminated unions so
 * renderer and validation code can narrow precisely.
 */

import type { SurfacePlacement, SurfacePresence } from "./surfaces";

export type EditorKind = "user" | "ai" | "system";

export interface Provenance {
  by: EditorKind;
  at: string;
  intent?: string;
}

export interface Settings {
  locale?: string;
  density?: "compact" | "comfortable";
  accentColor?: string;
}

export interface KnowledgeBase {
  id: string;
  name: string;
  source: {
    type: "folder" | "upload" | "notion" | "url";
    path?: string;
    url?: string;
  };
}

export interface WidgetRef {
  widget: string;
  props?: Record<string, unknown>;
}

export interface PanelNode {
  type: "panel";
  id?: string;
  title?: string;
  widget: WidgetRef;
  placement?: SurfacePlacement;
  presence?: SurfacePresence;
  provenance?: Provenance;
}

export interface TabsNode {
  type: "tabs";
  children: PanelNode[];
  active?: string;
  /** false = the workspace header/sidebar navigation owns the active panel. */
  showTriggers?: boolean;
}

export interface SurfaceRegions {
  header?: PanelNode[];
  sidebar?: PanelNode[];
  footer?: PanelNode[];
  overlay?: PanelNode[];
  splash?: PanelNode[];
}

export interface SplitNode {
  type: "split";
  direction: "row" | "column";
  children: LayoutNode[];
  sizes?: number[];
}

export type LayoutNode = SplitNode | TabsNode | PanelNode;

export interface CapabilityRun {
  type: "call-capability";
  capability: string;
  params: Record<string, unknown>;
}

export interface AgentRun {
  type: "invoke-agent";
  agent: string;
  task: string;
}

export interface ChainRun {
  type: "chain";
  steps: string[];
}

export type RunSpec = CapabilityRun | AgentRun | ChainRun;

export interface Action {
  id: string;
  label: string;
  icon?: string;
  menus?: string[];
  shortcut?: string;
  confirm?: boolean;
  run: RunSpec;
  provenance?: Provenance;
}

export interface ModelSpecObject {
  primary: string;
  fallback?: string;
}

export type ModelSpec = string | ModelSpecObject;

export interface AgentLimits {
  approval?: "auto" | "ask" | "forbidden";
  maxCostPerTask?: number;
  concurrency?: number;
}

export interface Agent {
  id: string;
  name: string;
  model: ModelSpec;
  systemPrompt?: string;
  tools?: string[];
  knowledge?: string[];
  limits?: AgentLimits;
  provenance?: Provenance;
}

export type DispatchMode = "single" | "fan-out" | "pipeline";

export interface DispatchRule {
  id: string;
  match: {
    taskType?: string;
    entity?: string;
  };
  assign: {
    agents: string[];
    mode: DispatchMode;
    onComplete?: string;
  };
  provenance?: Provenance;
}

export type Trigger =
  | { type: "schedule"; cron: string }
  | { type: "event"; event: string; filter?: Record<string, unknown> };

export interface Workflow {
  id: string;
  name?: string;
  trigger: Trigger;
  steps: string[];
  provenance?: Provenance;
}

export interface Workspace {
  $schema?: string;
  id?: string;
  version: string;
  revision: number;
  title: string;
  description?: string;
  baseTemplate?: string;
  editedBy?: EditorKind;
  updatedAt?: string;
  settings?: Settings;
  grants?: string[];
  knowledge?: KnowledgeBase[];
  views: {
    root: LayoutNode;
    regions?: SurfaceRegions;
  };
  actions: Action[];
  agents: Agent[];
  dispatch?: DispatchRule[];
  workflows?: Workflow[];
}
