import type { WidgetCategory } from "./registry";
import type { SurfacePlacement, SurfacePresence } from "./surfaces";
import type { ValidationIssue } from "./validation";
import type { Provenance } from "./workspace";

export type PanelStatus =
  | "ready"
  | "unimplemented"
  | "unknown-widget"
  | "invalid-props"
  | "missing-grant";

export interface ResolvedPanel {
  kind: "panel";
  id: string;
  title: string;
  widget: string;
  /** The plugin's own name, for when a panel has no title of its own. */
  displayName?: string;
  props: Record<string, unknown>;
  category?: WidgetCategory;
  status: PanelStatus;
  diagnostics: ValidationIssue[];
  provenance?: Provenance;
  placement?: SurfacePlacement;
  presence?: SurfacePresence;
}

export interface ResolvedSplit {
  kind: "split";
  direction: "row" | "column";
  sizes: number[];
  children: ResolvedNode[];
}

export interface ResolvedTabs {
  kind: "tabs";
  active: string;
  showTriggers?: boolean;
  children: ResolvedPanel[];
}

export type ResolvedNode = ResolvedSplit | ResolvedTabs | ResolvedPanel;

export interface ResolvedRegions {
  header?: ResolvedPanel[];
  sidebar?: ResolvedPanel[];
  footer?: ResolvedPanel[];
  overlay?: ResolvedPanel[];
  splash?: ResolvedPanel[];
}

export interface ResolveResult {
  root: ResolvedNode;
  regions?: ResolvedRegions;
  diagnostics: ValidationIssue[];
}
