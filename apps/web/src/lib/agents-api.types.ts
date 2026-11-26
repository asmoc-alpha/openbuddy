/** Mirrors of what `/api/agents/settings` and the working-directory route return. */

export interface ClaudeCodeStatus {
  state: "ok" | "not-logged-in" | "not-installed" | "unknown";
  version: string | null;
  checkedAt: string | null;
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
  /** Still under one of the allowed roots. */
  allowed: boolean;
  containsDataDirectory: boolean;
}

export interface AgentSettingsView {
  filePath: string;
  exists: boolean;
  issues: string[];
  allowedDirectories: AllowedDirectory[];
  workspaces: Record<string, WorkingDirectory>;
}
