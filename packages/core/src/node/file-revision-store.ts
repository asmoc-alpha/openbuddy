import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { MemoryRevisionStore } from "../revision/store";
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
import { validateWorkspace } from "../validation/validate-workspace";

export type WorkspaceInstanceErrorCode = "corrupt-state" | "io-error";

export class WorkspaceInstanceError extends Error {
  constructor(
    readonly code: WorkspaceInstanceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "WorkspaceInstanceError";
  }
}

export interface FileRevisionStoreOptions {
  history?: RevisionHistory;
  repairedHead?: boolean;
}

const REVISION_FILE = /^rev-(\d+)\.json$/;

function historyFile(directory: string): string {
  return path.join(directory, "history.json");
}

function headFile(directory: string): string {
  return path.join(directory, "HEAD");
}

function writeAtomic(target: string, contents: string): void {
  const temporary = `${target}.tmp`;
  writeFileSync(temporary, contents, "utf8");
  renameSync(temporary, target);
}

function readPersistedHistory(directory: string): Map<number, SnapshotMeta> {
  const byRevision = new Map<number, SnapshotMeta>();
  const file = historyFile(directory);
  if (!existsSync(file)) return byRevision;

  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as {
      snapshots?: unknown;
    };
    if (!Array.isArray(parsed.snapshots)) return byRevision;
    for (const raw of parsed.snapshots) {
      if (typeof raw !== "object" || raw === null) continue;
      const meta = raw as Partial<SnapshotMeta>;
      if (
        typeof meta.revision !== "number" ||
        typeof meta.at !== "string" ||
        (meta.by !== "user" && meta.by !== "ai" && meta.by !== "system")
      ) {
        continue;
      }
      byRevision.set(meta.revision, {
        revision: meta.revision,
        at: meta.at,
        by: meta.by,
        ...(typeof meta.intent === "string" ? { intent: meta.intent } : {}),
      });
    }
  } catch {
    return byRevision;
  }
  return byRevision;
}

/**
 * File-backed revision store (one JSON file per revision + HEAD + history).
 *
 * `open()` re-reads an existing instance without writing: HEAD is
 * authoritative, snapshots above HEAD are ignored (they may be leftovers of a
 * rollback), and a damaged HEAD snapshot is repaired to the highest valid
 * revision ≤ HEAD.
 */
export class FileRevisionStore implements WorkspaceRevisionStore {
  private readonly memory: MemoryRevisionStore;
  readonly repairedHead: boolean;

  constructor(
    seed: Workspace | null,
    context: ValidationContext,
    private readonly directory: string,
    options: FileRevisionStoreOptions = {},
  ) {
    this.memory = new MemoryRevisionStore(seed, context, options.history);
    this.repairedHead = options.repairedHead ?? false;
    mkdirSync(directory, { recursive: true });
    if (!options.history) this.persistCurrent();
  }

  static open(
    seed: Workspace,
    context: ValidationContext,
    directory: string,
  ): FileRevisionStore {
    if (!existsSync(headFile(directory))) {
      return new FileRevisionStore(seed, context, directory);
    }
    const { history, repairedHead } = FileRevisionStore.readHistory(
      context,
      directory,
    );
    return new FileRevisionStore(seed, context, directory, {
      history,
      repairedHead,
    });
  }

  /** Opens a template-less (generated) instance from disk. */
  static openExisting(
    context: ValidationContext,
    directory: string,
  ): FileRevisionStore {
    if (!existsSync(headFile(directory))) {
      throw new WorkspaceInstanceError("corrupt-state", "实例没有 HEAD");
    }
    const { history, repairedHead } = FileRevisionStore.readHistory(
      context,
      directory,
    );
    return new FileRevisionStore(null, context, directory, {
      history,
      repairedHead,
    });
  }

  private static readHistory(
    context: ValidationContext,
    directory: string,
  ): { history: RevisionHistory; repairedHead: boolean } {
    const headPath = headFile(directory);
    let head: number;
    try {
      head = Number.parseInt(readFileSync(headPath, "utf8").trim(), 10);
    } catch (error) {
      throw new WorkspaceInstanceError(
        "io-error",
        `无法读取 HEAD:${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (!Number.isFinite(head)) {
      throw new WorkspaceInstanceError("corrupt-state", "HEAD 不是有效 revision");
    }

    const persistedMeta = readPersistedHistory(directory);
    const byRevision = new Map<number, RevisionSnapshot>();
    let revisions: string[] = [];
    try {
      revisions = readdirSync(directory).filter((name) =>
        REVISION_FILE.test(name),
      );
    } catch (error) {
      throw new WorkspaceInstanceError(
        "io-error",
        `无法读取实例目录:${error instanceof Error ? error.message : String(error)}`,
      );
    }

    for (const name of revisions) {
      try {
        const raw = JSON.parse(
          readFileSync(path.join(directory, name), "utf8"),
        ) as unknown;
        const result = validateWorkspace(raw, context);
        if (!result.ok) continue;
        const workspace = result.workspace;
        if (workspace.revision > head) continue;

        const persisted = persistedMeta.get(workspace.revision);
        const meta: SnapshotMeta = persisted ?? {
          revision: workspace.revision,
          at: workspace.updatedAt ?? new Date(0).toISOString(),
          by: workspace.editedBy ?? "system",
        };
        byRevision.set(workspace.revision, { meta, workspace });
      } catch {
        // Skip unreadable snapshots; HEAD repair handles a corrupt head file.
      }
    }

    const snapshots = [...byRevision.values()].sort(
      (left, right) => left.meta.revision - right.meta.revision,
    );
    if (snapshots.length === 0) {
      throw new WorkspaceInstanceError(
        "corrupt-state",
        "实例没有任何可用快照",
      );
    }

    const exactIndex = snapshots.findIndex(
      (snapshot) => snapshot.meta.revision === head,
    );
    const headIndex = exactIndex === -1 ? snapshots.length - 1 : exactIndex;

    return {
      history: { snapshots, headIndex },
      repairedHead: exactIndex === -1,
    };
  }

  getCurrent(): Workspace {
    return this.memory.getCurrent();
  }

  getRevision(): number {
    return this.memory.getRevision();
  }

  list(): SnapshotMeta[] {
    return this.memory.list();
  }

  apply(edit: ApplyEdit): ApplyResult {
    const result = this.memory.apply(edit);
    if (result.ok) this.persistCurrent();
    return result;
  }

  rollbackTo(revision: number): Workspace {
    const workspace = this.memory.rollbackTo(revision);
    this.persistCurrent();
    return workspace;
  }

  undo(): Workspace | null {
    const workspace = this.memory.undo();
    if (workspace) this.persistCurrent();
    return workspace;
  }

  resetToBaseTemplate(): Workspace {
    const workspace = this.memory.resetToBaseTemplate();
    this.persistCurrent();
    return workspace;
  }

  private revisionFile(revision: number): string {
    return path.join(
      this.directory,
      `rev-${String(revision).padStart(4, "0")}.json`,
    );
  }

  private persistCurrent(): void {
    const workspace = this.memory.getCurrent();
    writeAtomic(
      this.revisionFile(workspace.revision),
      `${JSON.stringify(workspace, null, 2)}\n`,
    );
    writeAtomic(headFile(this.directory), `${workspace.revision}\n`);
    writeAtomic(
      historyFile(this.directory),
      `${JSON.stringify({ snapshots: this.memory.list() }, null, 2)}\n`,
    );
  }
}
