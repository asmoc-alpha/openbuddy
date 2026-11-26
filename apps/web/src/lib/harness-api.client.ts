import type {
  HarnessSnapshot,
  TaskRecord,
  TaskRun,
} from "@openbuddy/core/client";

export class HarnessApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "HarnessApiError";
  }
}

interface ErrorPayload {
  error?: { code?: string; message?: string };
}

async function parse<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // fall through
  }
  if (!response.ok) {
    const error = (body as ErrorPayload | null)?.error;
    throw new HarnessApiError(
      error?.code ?? "http-error",
      error?.message ?? `请求失败(HTTP ${response.status})`,
      response.status,
    );
  }
  return body as T;
}

function harnessUrl(workspaceId: string, suffix = ""): string {
  return `/api/harness/${encodeURIComponent(workspaceId)}${suffix}`;
}

export async function fetchHarnessSnapshot(
  workspaceId: string,
): Promise<HarnessSnapshot> {
  const response = await fetch(harnessUrl(workspaceId), { cache: "no-store" });
  const body = await parse<{ snapshot: HarnessSnapshot }>(response);
  return body.snapshot;
}

export async function fetchTaskRun(
  workspaceId: string,
  taskId: string,
  sinceSeq = 0,
): Promise<TaskRun> {
  const response = await fetch(
    harnessUrl(
      workspaceId,
      `/tasks/${encodeURIComponent(taskId)}/run?sinceSeq=${sinceSeq}`,
    ),
    { cache: "no-store" },
  );
  const body = await parse<{ run: TaskRun }>(response);
  return body.run;
}

export async function assignTaskApi(
  workspaceId: string,
  taskId: string,
  agentId: string,
): Promise<TaskRecord> {
  const response = await fetch(
    harnessUrl(workspaceId, `/tasks/${encodeURIComponent(taskId)}/assign`),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ agentId }),
    },
  );
  const body = await parse<{ task: TaskRecord }>(response);
  return body.task;
}

export async function cancelTaskApi(
  workspaceId: string,
  taskId: string,
): Promise<TaskRecord> {
  const response = await fetch(
    harnessUrl(workspaceId, `/tasks/${encodeURIComponent(taskId)}/cancel`),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    },
  );
  const body = await parse<{ task: TaskRecord }>(response);
  return body.task;
}

export async function approveTaskApi(
  workspaceId: string,
  taskId: string,
  decision: "approve" | "request-change",
  note = "",
): Promise<TaskRecord> {
  const response = await fetch(
    harnessUrl(workspaceId, `/tasks/${encodeURIComponent(taskId)}/approve`),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision, note }),
    },
  );
  const body = await parse<{ task: TaskRecord }>(response);
  return body.task;
}

/** Hands a new task to the workbench's agent. Only a live workbench takes one. */
export async function createTaskApi(
  workspaceId: string,
  input: { title: string; details?: string },
): Promise<TaskRecord> {
  const response = await fetch(harnessUrl(workspaceId, "/tasks"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await parse<{ task: TaskRecord }>(response);
  return body.task;
}
