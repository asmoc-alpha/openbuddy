import type {
  ResolvedNode,
  ResolvedRegions,
  SnapshotMeta,
  ValidationIssue,
  Workspace,
} from "@openbuddy/core/client";

export interface WorkspaceSnapshotPayload {
  id: string;
  workspace: Workspace;
  resolved: {
    root: ResolvedNode;
    regions?: ResolvedRegions;
    diagnostics: ValidationIssue[];
  };
  revision: number;
  history: SnapshotMeta[];
  template: { id: string; name: string; version: string } | null;
}

export interface ManualSettingsRequest {
  accentColor?: string;
  density?: "compact" | "comfortable";
  locale?: string;
}

export type ProposeRequest =
  | { source: "ai"; intent: string }
  | { source: "manual"; settings: ManualSettingsRequest };
