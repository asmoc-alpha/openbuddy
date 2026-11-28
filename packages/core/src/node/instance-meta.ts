import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export type InstanceOrigin = "template" | "generated";

export interface WorkspaceInstanceMeta {
  id: string;
  origin: InstanceOrigin;
  templateId?: string;
  templateVersion?: string;
  createdAt: string;
  headRevision: number;
  /** The workbench `/` opens by default. At most one instance carries it. */
  home?: boolean;
}

export function instanceMetaPath(directory: string): string {
  return path.join(directory, "instance.json");
}

export function readInstanceMeta(
  directory: string,
): WorkspaceInstanceMeta | null {
  const file = instanceMetaPath(directory);
  if (!existsSync(file)) return null;

  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (typeof raw !== "object" || raw === null) return null;
    const meta = raw as Partial<WorkspaceInstanceMeta>;
    if (
      typeof meta.id !== "string" ||
      typeof meta.createdAt !== "string" ||
      typeof meta.headRevision !== "number"
    ) {
      return null;
    }
    const origin: InstanceOrigin =
      meta.origin === "generated" ? "generated" : "template";
    return {
      id: meta.id,
      origin,
      ...(typeof meta.templateId === "string"
        ? { templateId: meta.templateId }
        : {}),
      ...(typeof meta.templateVersion === "string"
        ? { templateVersion: meta.templateVersion }
        : {}),
      createdAt: meta.createdAt,
      headRevision: meta.headRevision,
      ...(meta.home === true ? { home: true } : {}),
    };
  } catch {
    return null;
  }
}

export function writeInstanceMeta(
  directory: string,
  meta: WorkspaceInstanceMeta,
): void {
  const target = instanceMetaPath(directory);
  const temporary = `${target}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(meta, null, 2)}\n`, "utf8");
  renameSync(temporary, target);
}

export function synthesizeInstanceMeta(input: {
  id: string;
  origin?: InstanceOrigin;
  templateId?: string;
  templateVersion?: string;
  createdAt: string;
  headRevision: number;
}): WorkspaceInstanceMeta {
  return {
    id: input.id,
    origin: input.origin ?? "template",
    ...(input.templateId ? { templateId: input.templateId } : {}),
    ...(input.templateVersion
      ? { templateVersion: input.templateVersion }
      : {}),
    createdAt: input.createdAt,
    headRevision: input.headRevision,
  };
}

/** Every copy of a record, minus the home mark. */
function withoutHome(meta: WorkspaceInstanceMeta): WorkspaceInstanceMeta {
  const rest: WorkspaceInstanceMeta = { ...meta };
  delete rest.home;
  return rest;
}

/**
 * Marks one workbench as the one `/` opens by default. At most one carries
 * the mark: giving it to one takes it from whoever held it. It lives with
 * the instance, so deleting the workbench takes the mark with it.
 */
export function setInstanceHome(
  dataRoot: string,
  id: string,
  home: boolean,
): "ok" | "not-found" {
  if (!INSTANCE_ID_PATTERN.test(id)) return "not-found";
  const directory = path.join(instancesRoot(dataRoot), id);
  const meta = readInstanceMeta(directory);
  if (!meta) return "not-found";

  if (home) {
    for (const other of listInstanceDirectories(dataRoot)) {
      const otherMeta = readInstanceMeta(other);
      if (otherMeta?.home) writeInstanceMeta(other, withoutHome(otherMeta));
    }
  }
  writeInstanceMeta(directory, home ? { ...meta, home: true } : withoutHome(meta));
  return "ok";
}

/** An instance directory may only be called what an id may be. */
export const INSTANCE_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export function instancesRoot(dataRoot: string): string {
  return path.join(dataRoot, "workspaces");
}

/**
 * Every directory under `<dataRoot>/workspaces` that could be an instance,
 * by name. Whatever else is in there — editor droppings, a quarantined copy
 * with a suffix on its name — is left out.
 */
export function listInstanceDirectories(dataRoot: string): string[] {
  const root = instancesRoot(dataRoot);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && INSTANCE_ID_PATTERN.test(entry.name),
    )
    .map((entry) => path.join(root, entry.name))
    .sort();
}
