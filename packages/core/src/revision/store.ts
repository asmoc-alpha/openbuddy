import type {
  ApplyEdit,
  ApplyResult,
  RevisionHistory,
  RevisionSnapshot,
  SnapshotMeta,
  WorkspaceRevisionStore,
} from "../types/revision";
import type { ValidationContext } from "../types/validation";
import type { Workspace } from "../types/workspace";

import { applyWorkspaceEdit } from "./apply-edit";

/**
 * In-memory revision history. Git-ized storage can replace this behind the
 * same interface later.
 */
export class MemoryRevisionStore implements WorkspaceRevisionStore {
  private snapshots: RevisionSnapshot[];
  private index: number;

  constructor(
    seed: Workspace | null,
    private readonly context: ValidationContext,
    history?: RevisionHistory,
  ) {
    if (history && history.snapshots.length > 0) {
      this.snapshots = history.snapshots.map((snapshot) => ({
        meta: { ...snapshot.meta },
        workspace: structuredClone(snapshot.workspace),
      }));
      this.index = Math.min(
        Math.max(history.headIndex, 0),
        this.snapshots.length - 1,
      );
      return;
    }

    if (!seed) {
      throw new Error("MemoryRevisionStore requires a seed or history");
    }

    this.snapshots = [
      {
        meta: {
          revision: seed.revision,
          at: seed.updatedAt ?? new Date().toISOString(),
          by: seed.editedBy ?? "system",
        },
        workspace: structuredClone(seed),
      },
    ];
    this.index = 0;
  }

  getCurrent(): Workspace {
    return structuredClone(this.currentSnapshot().workspace);
  }

  getRevision(): number {
    return this.currentSnapshot().meta.revision;
  }

  list(): SnapshotMeta[] {
    return this.snapshots.map((snapshot) => ({ ...snapshot.meta }));
  }

  apply(edit: ApplyEdit): ApplyResult {
    const result = applyWorkspaceEdit(this.getCurrent(), edit, this.context);
    if (!result.ok) return result;

    this.snapshots = this.snapshots.slice(0, this.index + 1);
    this.snapshots.push({
      meta: {
        revision: result.revision,
        at: result.workspace.updatedAt ?? new Date().toISOString(),
        by: edit.by ?? "ai",
        ...(edit.intent ? { intent: edit.intent } : {}),
      },
      workspace: structuredClone(result.workspace),
    });
    this.index = this.snapshots.length - 1;
    return result;
  }

  rollbackTo(revision: number): Workspace {
    const index = this.snapshots.findIndex(
      (snapshot) => snapshot.meta.revision === revision,
    );
    if (index === -1) {
      throw new Error(`revision ${revision} 不存在`);
    }
    this.index = index;
    return this.getCurrent();
  }

  undo(): Workspace | null {
    if (this.index === 0) return null;
    this.index -= 1;
    return this.getCurrent();
  }

  resetToBaseTemplate(): Workspace {
    this.index = 0;
    return this.getCurrent();
  }

  private currentSnapshot(): RevisionSnapshot {
    const snapshot = this.snapshots[this.index];
    if (!snapshot) throw new Error("revision store has no snapshot");
    return snapshot;
  }
}
