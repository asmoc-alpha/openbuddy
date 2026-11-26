import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import {
  checkAllowedRoot,
  checkWorkingDirectory,
  containsDataDirectory,
  normalizePath,
  parseAgentSettings,
  toAgentSettingsView,
  type AgentSettingsFile,
  type PathRules,
} from "@openbuddy/core";

import { dataRoot } from "../templates.server";

/**
 * Agent connection settings, kept in `<dataRoot>/agents.json`:
 *
 *   allowedDirectories  roots an agent may work under
 *   workspaces          per workbench, the directory its tasks run in
 *
 * Only people write this file, from the settings pages. Whether a workbench
 * is "live" at all follows from it: one with a working directory hands its
 * tasks to a real agent; one without stays a demo.
 */

const SETTINGS_FILE = "agents.json";
const MAX_ALLOWED_DIRECTORIES = 50;

function settingsPath(): string {
  return path.join(dataRoot(), SETTINGS_FILE);
}

/** The path with symlinks resolved and the shape normalised; null if nothing is there. */
function canonicalPath(input: string): string | null {
  try {
    return normalizePath(realpathSync(input), "/");
  } catch {
    return null;
  }
}

/** The same, for a directory only: a file where a directory was asked for counts as missing. */
function resolveDirectory(input: string): string | null {
  const resolved = canonicalPath(input);
  if (!resolved) return null;
  try {
    // A directory the person chose, anywhere on disk: never part of the build.
    return statSync(/* turbopackIgnore: true */ resolved).isDirectory()
      ? resolved
      : null;
  } catch {
    return null;
  }
}

export function pathRules(): PathRules {
  return {
    home: canonicalPath(homedir()) ?? normalizePath(homedir(), "/") ?? "/",
    dataDirectory:
      canonicalPath(dataRoot()) ?? normalizePath(dataRoot(), "/") ?? "/",
  };
}

function readSettingsFile(): {
  settings: AgentSettingsFile;
  issues: string[];
  exists: boolean;
  filePath: string;
} {
  const filePath = settingsPath();
  if (!existsSync(filePath)) {
    return { settings: {}, issues: [], exists: false, filePath };
  }
  try {
    const { settings, issues } = parseAgentSettings(
      JSON.parse(readFileSync(filePath, "utf8")),
    );
    return { settings, issues, exists: true, filePath };
  } catch (error) {
    return {
      settings: {},
      issues: [
        `Agent 设置文件不是合法 JSON:${
          error instanceof Error ? error.message : String(error)
        }`,
      ],
      exists: true,
      filePath,
    };
  }
}

function writeSettingsFile(settings: AgentSettingsFile): void {
  const filePath = settingsPath();
  mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  renameSync(temporary, filePath);
}

export interface AllowedDirectory {
  path: string;
  exists: boolean;
  /** OpenBuddy's data (with the model key) is somewhere inside this one. */
  containsDataDirectory: boolean;
}

export interface WorkingDirectory {
  workingDirectory: string;
  exists: boolean;
  /** Still under one of the roots; false once the list has moved out from under it. */
  allowed: boolean;
  containsDataDirectory: boolean;
}

export interface AgentSettingsResponse {
  filePath: string;
  exists: boolean;
  issues: string[];
  allowedDirectories: AllowedDirectory[];
  workspaces: Record<string, WorkingDirectory>;
}

/** What the settings pages show, with each directory checked as it is on disk now. */
export function getAgentSettings(): AgentSettingsResponse {
  const file = readSettingsFile();
  const rules = pathRules();
  const view = toAgentSettingsView(file.settings, file);

  const allowedDirectories: AllowedDirectory[] = view.allowedDirectories.map(
    (entry) => {
      const resolved = resolveDirectory(entry) ?? entry;
      return {
        path: resolved,
        exists: resolveDirectory(entry) !== null,
        containsDataDirectory: containsDataDirectory(resolved, rules),
      };
    },
  );

  const roots = allowedDirectories.map((entry) => entry.path);
  const workspaces: Record<string, WorkingDirectory> = {};
  for (const [id, entry] of Object.entries(view.workspaces)) {
    const resolved = resolveDirectory(entry.workingDirectory) ?? entry.workingDirectory;
    workspaces[id] = {
      workingDirectory: resolved,
      exists: resolveDirectory(entry.workingDirectory) !== null,
      allowed: checkWorkingDirectory(entry.workingDirectory, rules, roots).ok,
      containsDataDirectory: containsDataDirectory(resolved, rules),
    };
  }

  return {
    filePath: view.filePath,
    exists: view.exists,
    issues: view.issues,
    allowedDirectories,
    workspaces,
  };
}

export type AgentSettingsResult =
  | { ok: true; value: AgentSettingsResponse }
  | { ok: false; message: string };

/**
 * Checks a working directory as the person wrote it. Symlinks are resolved
 * first: the list holds real paths, and on macOS `/tmp` is `/private/tmp`, so
 * comparing the two as written would turn a directory inside a root away.
 */
function checkedDirectory(
  input: string,
  roots: readonly string[],
): { ok: true; resolved: string } | { ok: false; message: string } {
  const rules = pathRules();
  const lexical = normalizePath(input, rules.home);
  const candidate = (lexical ? resolveDirectory(lexical) : null) ?? lexical;
  if (!candidate) {
    return { ok: false, message: "请填写绝对路径,例如 /Users/you/projects/xxx 或 ~/projects/xxx" };
  }
  const check = checkWorkingDirectory(candidate, rules, roots);
  if (!check.ok) return check;
  const resolved = resolveDirectory(check.path);
  return resolved ? { ok: true, resolved } : { ok: false, message: `${input}:目录不存在` };
}

export function setAllowedDirectories(inputs: unknown): AgentSettingsResult {
  if (
    !Array.isArray(inputs) ||
    inputs.some((item) => typeof item !== "string")
  ) {
    return { ok: false, message: "allowedDirectories 必须是字符串数组" };
  }
  if (inputs.length > MAX_ALLOWED_DIRECTORIES) {
    return { ok: false, message: `最多允许 ${MAX_ALLOWED_DIRECTORIES} 个目录` };
  }

  const rules = pathRules();
  const kept: string[] = [];
  for (const input of inputs as string[]) {
    const check = checkAllowedRoot(input, rules);
    if (!check.ok) return { ok: false, message: `${input}:${check.message}` };
    const resolved = resolveDirectory(check.path);
    if (!resolved) return { ok: false, message: `${input}:目录不存在` };
    if (!kept.includes(resolved)) kept.push(resolved);
  }

  const file = readSettingsFile();
  writeSettingsFile({ ...file.settings, allowedDirectories: kept });
  return { ok: true, value: getAgentSettings() };
}

export function setWorkingDirectory(
  workspaceId: string,
  input: string,
): AgentSettingsResult {
  const file = readSettingsFile();
  const checked = checkedDirectory(input, file.settings.allowedDirectories ?? []);
  if (!checked.ok) return checked;

  // Keep the real directory, so the agent starts where the path actually
  // leads, whatever the path looked like on the way in.
  const resolved = checked.resolved;

  writeSettingsFile({
    ...file.settings,
    workspaces: {
      ...(file.settings.workspaces ?? {}),
      [workspaceId]: { workingDirectory: resolved },
    },
  });
  return { ok: true, value: getAgentSettings() };
}

export function workingDirectoryEntry(workspaceId: string): boolean {
  return Boolean(readSettingsFile().settings.workspaces?.[workspaceId]);
}

export function clearWorkingDirectory(workspaceId: string): AgentSettingsResponse {
  const file = readSettingsFile();
  const rest = Object.fromEntries(
    Object.entries(file.settings.workspaces ?? {}).filter(
      ([id]) => id !== workspaceId,
    ),
  );
  writeSettingsFile({
    ...file.settings,
    workspaces: Object.keys(rest).length > 0 ? rest : undefined,
  });
  return getAgentSettings();
}

/**
 * The directory a workbench's tasks run in, or null when it has none that is
 * still usable. Checked every time: a directory that was removed, or dropped
 * from the list, takes the workbench back to being a demo.
 */
export function resolveWorkingDirectory(workspaceId: string): string | null {
  const file = readSettingsFile();
  const entry = file.settings.workspaces?.[workspaceId];
  if (!entry) return null;
  const checked = checkedDirectory(
    entry.workingDirectory,
    file.settings.allowedDirectories ?? [],
  );
  return checked.ok ? checked.resolved : null;
}
