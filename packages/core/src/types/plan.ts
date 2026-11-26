/**
 * Client-safe types for the AI-authored workspace plan. The plan is a flat
 * node list (not a recursive schema) so structured outputs stay reliable; the
 * compiler turns it into the workspace layout tree.
 */

export interface PlanNodeBase {
  id: string;
  parentId?: string;
}

export interface PlanPanelNode extends PlanNodeBase {
  type: "panel";
  title: string;
  plugin: string;
  props?: Record<string, unknown>;
}

export interface PlanSplitNode extends PlanNodeBase {
  type: "split";
  direction: "row" | "column";
  sizes?: number[];
  children: string[];
}

export interface PlanTabsNode extends PlanNodeBase {
  type: "tabs";
  active?: string;
  children: string[];
}

export type PlanNode = PlanPanelNode | PlanSplitNode | PlanTabsNode;

export interface PlanAgent {
  id: string;
  name: string;
  purpose: string;
  tools: string[];
}

export interface WorkspacePlan {
  title: string;
  description?: string;
  layout: {
    rootId: string;
    nodes: PlanNode[];
  };
  agents: PlanAgent[];
  theme?: {
    accentColor?: string;
    density?: "compact" | "comfortable";
  };
}

export interface PlanIssue {
  path: string;
  message: string;
}

export type PlanLimitResult =
  | { ok: true }
  | { ok: false; issues: PlanIssue[] };

export const PLAN_LIMITS = {
  maxPanels: 12,
  maxNodes: 18,
  maxDepth: 4,
  maxAgents: 4,
  maxTitle: 80,
  maxDescription: 200,
  maxAgentPurpose: 200,
  maxAgentTools: 6,
  maxSplitChildren: 3,
  maxTabsChildren: 4,
} as const;
