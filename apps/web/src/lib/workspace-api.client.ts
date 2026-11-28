import type {
  ValidationIssue,
  WorkspaceEditProposal,
} from "@openbuddy/core/client";

import type {
  ProposeRequest,
  WorkspaceSnapshotPayload,
} from "./workspace-api.types";

export class WorkspaceApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly issues: ValidationIssue[] = [],
  ) {
    super(message);
    this.name = "WorkspaceApiError";
  }
}

interface ErrorPayload {
  error?: {
    code?: string;
    message?: string;
    issues?: ValidationIssue[];
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Non-JSON error bodies fall through to the generic message.
  }

  if (!response.ok) {
    const error = (body as ErrorPayload | null)?.error;
    throw new WorkspaceApiError(
      error?.code ?? "http-error",
      error?.message ?? `请求失败(HTTP ${response.status})`,
      response.status,
      error?.issues ?? [],
    );
  }

  return body as T;
}

function workspaceUrl(id: string, suffix = ""): string {
  return `/api/workspaces/${encodeURIComponent(id)}${suffix}`;
}

export async function fetchWorkspaceSnapshot(
  id: string,
): Promise<WorkspaceSnapshotPayload> {
  const response = await fetch(workspaceUrl(id), { cache: "no-store" });
  const body = await parseResponse<{ snapshot: WorkspaceSnapshotPayload }>(
    response,
  );
  return body.snapshot;
}

export async function proposeWorkspaceEdit(
  id: string,
  request: ProposeRequest,
): Promise<WorkspaceEditProposal> {
  const response = await fetch(workspaceUrl(id, "/propose"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  const body = await parseResponse<{ proposal: WorkspaceEditProposal }>(
    response,
  );
  return body.proposal;
}

export async function applyWorkspaceProposal(
  id: string,
  proposalId: string,
): Promise<WorkspaceSnapshotPayload> {
  const response = await fetch(workspaceUrl(id, "/apply"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ proposalId }),
  });
  const body = await parseResponse<{ snapshot: WorkspaceSnapshotPayload }>(
    response,
  );
  return body.snapshot;
}

export async function rollbackWorkspace(
  id: string,
  revision: number,
): Promise<WorkspaceSnapshotPayload> {
  const response = await fetch(workspaceUrl(id, "/rollback"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ revision }),
  });
  const body = await parseResponse<{ snapshot: WorkspaceSnapshotPayload }>(
    response,
  );
  return body.snapshot;
}

export async function renameWorkspace(
  id: string,
  title: string,
): Promise<WorkspaceSnapshotPayload> {
  const response = await fetch(workspaceUrl(id), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title }),
  });
  const body = await parseResponse<{ snapshot: WorkspaceSnapshotPayload }>(
    response,
  );
  return body.snapshot;
}

export async function deleteWorkspace(id: string): Promise<void> {
  const response = await fetch(workspaceUrl(id), { method: "DELETE" });
  await parseResponse<{ id: string }>(response);
}

/** Chooses the workbench `/` opens by default (or gives the choice up). */
export async function setWorkspaceHome(
  id: string,
  home: boolean,
): Promise<{ id: string; home: boolean }> {
  const response = await fetch(workspaceUrl(id), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ home }),
  });
  return parseResponse<{ id: string; home: boolean }>(response);
}

export async function resetWorkspace(
  id: string,
): Promise<WorkspaceSnapshotPayload> {
  const response = await fetch(workspaceUrl(id, "/reset"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const body = await parseResponse<{ snapshot: WorkspaceSnapshotPayload }>(
    response,
  );
  return body.snapshot;
}
