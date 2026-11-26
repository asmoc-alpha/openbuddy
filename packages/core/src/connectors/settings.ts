/**
 * The agent settings file: which directories may be opened, and which one
 * each workbench works in.
 *
 * Only a person writes this file, through the settings pages. An agent never
 * does — the model that lays out workbenches has no say in where it may run.
 */

export interface AgentSettingsFile {
  /** Roots an agent may work under. */
  allowedDirectories?: string[];
  /** Per workbench: the directory its tasks run in. */
  workspaces?: Record<string, { workingDirectory: string }>;
}

export interface AgentSettingsView {
  allowedDirectories: string[];
  workspaces: Record<string, { workingDirectory: string }>;
  /** Where the file is, and whether it exists yet. */
  filePath: string;
  exists: boolean;
  /** Problems found while reading it. A broken file must not lock the page that fixes it. */
  issues: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Tolerant parse: whatever is wrong with the file becomes an issue, never an
 * exception. Unknown fields and malformed entries are dropped.
 */
export function parseAgentSettings(raw: unknown): {
  settings: AgentSettingsFile;
  issues: string[];
} {
  const issues: string[] = [];
  const settings: AgentSettingsFile = {};
  if (raw === undefined || raw === null) return { settings, issues };
  if (!isRecord(raw)) {
    return { settings, issues: ["Agent 设置文件必须是 JSON 对象"] };
  }

  if (raw.allowedDirectories !== undefined) {
    if (!Array.isArray(raw.allowedDirectories)) {
      issues.push("allowedDirectories 必须是数组,已忽略");
    } else {
      const kept = raw.allowedDirectories.filter(
        (item): item is string => typeof item === "string" && item.trim() !== "",
      );
      if (kept.length !== raw.allowedDirectories.length) {
        issues.push("allowedDirectories 里有不是字符串的项,已忽略");
      }
      if (kept.length > 0) settings.allowedDirectories = kept;
    }
  }

  if (raw.workspaces !== undefined) {
    if (!isRecord(raw.workspaces)) {
      issues.push("workspaces 必须是对象,已忽略");
    } else {
      const workspaces: Record<string, { workingDirectory: string }> = {};
      for (const [id, value] of Object.entries(raw.workspaces)) {
        if (
          isRecord(value) &&
          typeof value.workingDirectory === "string" &&
          value.workingDirectory.trim() !== ""
        ) {
          workspaces[id] = { workingDirectory: value.workingDirectory };
        } else {
          issues.push(`workspaces.${id} 的格式不对,已忽略`);
        }
      }
      if (Object.keys(workspaces).length > 0) settings.workspaces = workspaces;
    }
  }

  return { settings, issues };
}

export function toAgentSettingsView(
  settings: AgentSettingsFile,
  meta: { filePath: string; exists: boolean; issues?: string[] },
): AgentSettingsView {
  return {
    allowedDirectories: [...(settings.allowedDirectories ?? [])],
    workspaces: Object.fromEntries(
      Object.entries(settings.workspaces ?? {}).map(([id, value]) => [
        id,
        { workingDirectory: value.workingDirectory },
      ]),
    ),
    filePath: meta.filePath,
    exists: meta.exists,
    issues: meta.issues ?? [],
  };
}
