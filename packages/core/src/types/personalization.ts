import type { Operation } from "fast-json-patch";

import type { EditorKind } from "./workspace";
import type { ValidationIssue } from "./validation";

export type EditSource = "ai" | "manual" | "system";

export type PersonalizationErrorCode =
  | "intent-unmatched"
  | "missing-argument"
  | "invalid-settings"
  | "empty-edit"
  | "patch-invalid"
  | "policy-violation"
  | "validation-failed";

export interface WorkspaceEditProposal {
  id: string;
  instanceId: string;
  baseRevision: number;
  source: EditSource;
  /** The user's own words, or a manual-config description. */
  intent: string;
  summary: string;
  patch: Operation[];
  changedPaths: string[];
  warnings: ValidationIssue[];
  createdAt: string;
  /** Allows AI layout edits (e.g. replacing /views/root) without allowing
   * grants/approval changes. Set only by the setup/generation pipeline. */
  structural?: boolean;
}

export type ProposalResult =
  | { ok: true; proposal: WorkspaceEditProposal }
  | {
      ok: false;
      code: PersonalizationErrorCode;
      message: string;
      issues: ValidationIssue[];
    };

export interface EditPolicyResult {
  ok: boolean;
  errors: ValidationIssue[];
}

export interface PersonalizationHistoryEntry {
  revision: number;
  at: string;
  by: EditorKind;
  intent?: string;
}
