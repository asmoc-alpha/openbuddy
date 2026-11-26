import type { EntityRef } from "./events";

export type TaskStatus =
  | "queued"
  | "assigned"
  | "running"
  | "waiting-approval"
  | "done"
  | "failed"
  | "cancelled";

export interface ApprovalRequest {
  id: string;
  summary: string;
  risk: "read" | "write" | "execute";
  details?: unknown;
}

export interface ArtifactRef {
  id: string;
  kind: "file" | "diff" | "video" | "text";
  path?: string;
  digest?: string;
  taskId: string;
  provenance: string;
}

export type RunEntry =
  | { seq: number; at: string; type: "status"; state: TaskStatus }
  | {
      seq: number;
      at: string;
      type: "message";
      role: "assistant" | "user";
      text: string;
    }
  | {
      seq: number;
      at: string;
      type: "tool-call";
      callId: string;
      name: string;
      input?: unknown;
    }
  | {
      seq: number;
      at: string;
      type: "tool-result";
      callId: string;
      ok: boolean;
      output?: string;
    }
  | {
      seq: number;
      at: string;
      type: "terminal";
      stream: "stdout" | "stderr";
      text: string;
    }
  | { seq: number; at: string; type: "diff"; path: string; patch: string }
  | { seq: number; at: string; type: "artifact"; artifact: ArtifactRef }
  | { seq: number; at: string; type: "approval"; request: ApprovalRequest }
  | { seq: number; at: string; type: "cost"; amount: number; unit: string }
  | {
      seq: number;
      at: string;
      type: "extension";
      connector: string;
      name: string;
      payload: unknown;
    };

export interface TaskRecord {
  id: string;
  workspaceId: string;
  title: string;
  taskType: string;
  status: TaskStatus;
  assigneeAgentId?: string;
  entityRefs: EntityRef[];
  createdAt: string;
  updatedAt: string;
  runId?: string;
  provenance: {
    requestedBy: "user" | "agent" | "workflow";
    intent?: string;
  };
}

export interface TaskRun {
  taskId: string;
  agentId: string;
  connectorType: string;
  state: TaskStatus;
  entries: RunEntry[];
  artifacts: ArtifactRef[];
  lastSeq: number;
}

export interface HarnessAgent {
  id: string;
  name: string;
  kind: "internal" | "external";
  connectorId?: string;
  connectorType?: string;
  health: "ok" | "degraded" | "offline";
  capabilities: string[];
  model?: string;
  description?: string;
}

export type HarnessMode = "demo" | "live";

export interface HarnessSnapshot {
  workspaceId: string;
  tasks: TaskRecord[];
  agents: HarnessAgent[];
  /**
   * "live" when the workbench has a working directory and its tasks go to a
   * real agent; "demo" when it shows the built-in sample. Absent means demo.
   */
  mode?: HarnessMode;
  /** Where a live workbench's tasks run. */
  workingDirectory?: string | null;
}
