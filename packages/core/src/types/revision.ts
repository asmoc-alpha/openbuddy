import type { Operation } from "fast-json-patch";

import type { ValidationIssue } from "./validation";
import type { EditorKind, Workspace } from "./workspace";

export interface SnapshotMeta {
  revision: number;
  at: string;
  by: EditorKind;
  intent?: string;
}

export interface RevisionSnapshot {
  meta: SnapshotMeta;
  workspace: Workspace;
}

export interface RevisionHistory {
  snapshots: RevisionSnapshot[];
  /** Index into snapshots that HEAD points at. */
  headIndex: number;
}

export interface ApplyEdit {
  /** RFC 6902 patch, applied to a clone of the current workspace. */
  patch?: Operation[];
  /** Or a complete replacement document. */
  next?: Workspace;
  by?: EditorKind;
  intent?: string;
}

export type ApplyResult =
  | { ok: true; workspace: Workspace; revision: number; warnings: ValidationIssue[] }
  | { ok: false; errors: ValidationIssue[]; warnings: ValidationIssue[] };

export interface WorkspaceRevisionStore {
  getCurrent(): Workspace;
  getRevision(): number;
  list(): SnapshotMeta[];
  apply(edit: ApplyEdit): ApplyResult;
  rollbackTo(revision: number): Workspace;
  undo(): Workspace | null;
  resetToBaseTemplate(): Workspace;
}
