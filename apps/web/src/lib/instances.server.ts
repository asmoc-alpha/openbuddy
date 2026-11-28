import { cache } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  validateWorkspace,
  type EditorKind,
  type Workspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  listInstanceDirectories,
  loadWorkspaceTemplates,
  readInstanceMeta,
} from "@openbuddy/core/node";

import { listExamples, type ExampleSummary } from "./examples.server";
import {
  dataRoot,
  getTemplateRegistry,
  getValidationContext,
} from "./templates.server";

/**
 * Everything a person can open: the workbenches they have enabled, the
 * templates one can be started from, and the examples.
 */

/** Where a workbench came from. */
export type InstanceSource =
  | { kind: "generated" }
  | { kind: "template"; id: string; name: string }
  | { kind: "example"; id: string; name: string };

export interface InstanceSummary {
  id: string;
  title: string;
  source: InstanceSource;
  revision: number | null;
  updatedAt: string | null;
  editedBy: EditorKind | null;
  /** The files could not be read as they are; opening it will try to repair them. */
  damaged: boolean;
  /** Nobody has changed it: every revision on record was written by the system. */
  pristine: boolean;
  /**
   * On the main list: made by hand, by conversation, or changed since it began.
   * What merely mirrors a template or an example is not repeated here.
   */
  listed: boolean;
  /** The workbench `/` opens by default. At most one of them carries the mark. */
  home: boolean;
}

export interface TemplateSummary {
  id: string;
  title: string;
  description: string;
  version: string;
  revision: number;
}

export type WorkspaceLibrary = {
  instances: InstanceSummary[];
  templates: TemplateSummary[];
  examples: ExampleSummary[];
};

function readHead(directory: string): number | null {
  try {
    const value = Number.parseInt(
      readFileSync(path.join(directory, "HEAD"), "utf8").trim(),
      10,
    );
    return Number.isInteger(value) && value >= 1 ? value : null;
  } catch {
    return null;
  }
}

function readRevision(
  directory: string,
  revision: number,
): Workspace | null {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(
        path.join(directory, `rev-${String(revision).padStart(4, "0")}.json`),
        "utf8",
      ),
    );
    return typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as Workspace).title === "string"
      ? (parsed as Workspace)
      : null;
  } catch {
    return null;
  }
}

/** False when any revision was written by a person or an agent — or when it cannot be told. */
function isPristine(directory: string): boolean {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(path.join(directory, "history.json"), "utf8"),
    );
    const snapshots = (parsed as { snapshots?: unknown }).snapshots;
    if (!Array.isArray(snapshots)) return false;
    return snapshots.every(
      (snapshot) =>
        typeof snapshot === "object" &&
        snapshot !== null &&
        (snapshot as { by?: unknown }).by === "system",
    );
  } catch {
    return false;
  }
}

/**
 * Lists the instances on disk without opening any of them. A listing must
 * never fail because one workbench is in a bad way: that one is marked
 * `damaged` and the rest are shown.
 */
export function listInstances(): InstanceSummary[] {
  const templates = getTemplateRegistry();
  const examples = new Map(
    listExamples().map((example) => [example.id, example.title]),
  );
  const instances: InstanceSummary[] = [];

  for (const directory of listInstanceDirectories(dataRoot())) {
    const meta = readInstanceMeta(directory);
    // A directory that looks like an instance but holds no record is not one.
    if (!meta) continue;

    const head = readHead(directory) ?? meta.headRevision;
    const workspace = readRevision(directory, head);
    const fromId = meta.origin === "generated" ? undefined : meta.templateId ?? meta.id;
    const known = fromId ? templates.get(fromId) : undefined;
    const source: InstanceSource =
      meta.origin === "generated"
        ? { kind: "generated" }
        : examples.has(fromId!)
          ? { kind: "example", id: fromId!, name: known?.name ?? examples.get(fromId!)! }
          : { kind: "template", id: fromId!, name: known?.name ?? fromId! };
    const pristine = isPristine(directory);
    // A pristine instance that sits under its template's own id is that
    // template as far as anyone can see, and the template list shows it.
    const mirrorsSource = pristine && fromId === meta.id;

    instances.push({
      id: meta.id,
      title: workspace?.title ?? meta.id,
      source,
      revision: workspace?.revision ?? head,
      updatedAt: workspace?.updatedAt ?? null,
      editedBy: workspace?.editedBy ?? null,
      damaged: !workspace,
      pristine,
      listed: !pristine || !mirrorsSource,
      home: meta.home === true,
    });
  }

  // Most recently changed first; one that cannot be read goes last.
  return instances.sort(
    (left, right) =>
      Number(left.damaged) - Number(right.damaged) ||
      (right.updatedAt ?? "").localeCompare(left.updatedAt ?? ""),
  );
}

export function listTemplates(): TemplateSummary[] {
  const context = getValidationContext();
  return loadWorkspaceTemplates(findRepoRoot()).flatMap((source) => {
    const result = validateWorkspace(source.raw, context);
    return result.ok
      ? [
          {
            id: source.id,
            title: result.workspace.title,
            description: result.workspace.description ?? "",
            version: result.workspace.version,
            revision: result.workspace.revision,
          },
        ]
      : [];
  });
}

export const getWorkspaceLibrary = cache(
  (): WorkspaceLibrary => ({
    instances: listInstances(),
    templates: listTemplates(),
    examples: listExamples(),
  }),
);
