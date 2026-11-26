import type {
  HarnessAgent,
  TaskRecord,
  TaskRun,
} from "@openbuddy/core/client";

/**
 * Kernel-provided runtime data for the task war room. Widgets never fetch the
 * harness directly; the host owns the session and passes this down.
 */
export interface WorkspaceNavigation {
  activePanelId: string | null;
  navigate(panelId: string): void;
}

export interface WorkspaceRuntime {
  tasks: TaskRecord[];
  agents: HarnessAgent[];
  run: TaskRun | null;
  selectedTaskId: string | null;
  navigation: WorkspaceNavigation;
  selectTask(taskId: string | null): void;
  assignTask(taskId: string, agentId: string): Promise<void>;
  cancelTask(taskId: string): Promise<void>;
  approveTask(
    taskId: string,
    decision: "approve" | "request-change",
  ): Promise<void>;
}
