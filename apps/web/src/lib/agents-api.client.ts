import type { AgentSettingsView, ClaudeCodeStatus } from "./agents-api.types";

class AgentApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AgentApiError";
  }
}

async function parse<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // A non-JSON error body falls through to the generic message.
  }
  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)
      ?.error;
    throw new AgentApiError(
      error?.code ?? "http-error",
      error?.message ?? `请求失败(HTTP ${response.status})`,
      response.status,
    );
  }
  return body as T;
}

async function send<T>(
  url: string,
  method: "GET" | "PUT" | "DELETE",
  payload?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    ...(payload !== undefined
      ? {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  return parse<T>(response);
}

/** The allow-list as it is on disk, and whether the local Claude Code can be used. */
export async function fetchAgentSettings(
  options: { force?: boolean } = {},
): Promise<{
  settings: AgentSettingsView;
  claudeCode: ClaudeCodeStatus;
  claudeCodeNote: string;
}> {
  return send(
    options.force ? "/api/agents/settings?force=1" : "/api/agents/settings",
    "GET",
  );
}

/** Replaces the whole allow-list. The server turns down one unusable directory and changes nothing. */
export async function saveAllowedDirectories(
  paths: string[],
): Promise<AgentSettingsView> {
  const body = await send<{ settings: AgentSettingsView }>(
    "/api/agents/settings",
    "PUT",
    { allowedDirectories: paths },
  );
  return body.settings;
}

function directoryUrl(id: string): string {
  return `/api/workspaces/${encodeURIComponent(id)}/directory`;
}

export async function fetchWorkingDirectory(
  id: string,
): Promise<{
  workingDirectory: AgentSettingsView["workspaces"][string] | null;
  allowedDirectories: AgentSettingsView["allowedDirectories"];
}> {
  return send(directoryUrl(id), "GET");
}

export async function saveWorkingDirectory(
  id: string,
  path: string,
): Promise<AgentSettingsView["workspaces"][string]> {
  const body = await send<{ workingDirectory: AgentSettingsView["workspaces"][string] }>(
    directoryUrl(id),
    "PUT",
    { path },
  );
  return body.workingDirectory;
}

export async function clearWorkingDirectory(id: string): Promise<void> {
  await send(directoryUrl(id), "DELETE");
}
