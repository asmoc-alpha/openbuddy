import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";

import { INSTANCE_ID_PATTERN, readInstanceMeta } from "@openbuddy/core/node";
import type { WorkspaceServiceErrorCode } from "@openbuddy/core/runtime";

import { getRuntime } from "./runtime.server";
import { dataRoot, instanceDirectory } from "./templates.server";
import { releaseLiveTasks } from "./agents/live-harness.server";
import {
  clearWorkingDirectory,
  workingDirectoryEntry,
} from "./agents/settings.server";

/**
 * 工作台服务的 Web 层入口:实现已迁入 core(@openbuddy/core/runtime 的
 * workspaces 服务,含 WorkspaceService 类与提案缓存)。本文件只保留
 * Web 侧的函数签名与工作台删除(它牵涉 trash、真实任务与工作目录,
 * 是应用层的编排)。
 */

export type {
  WorkspaceServiceErrorCode,
  ServiceResult,
  WorkspaceSnapshotPayload,
} from "@openbuddy/core/runtime";

export function getWorkspaceService(id: string) {
  return getRuntime().workspaces.get(id);
}

export function renameWorkspace(id: string, title: string) {
  const service = getWorkspaceService(id);
  if (!service) {
    return {
      ok: false as const,
      code: "not-found" as const,
      message: "工作台不存在",
    };
  }
  const current = service.snapshot().workspace;
  return service.applyCandidate({ ...current, title }, "重命名工作台");
}

/**
 * Chooses the workbench `/` opens by default. Bookkeeping, not content: no
 * revision is written, and the mark lives with the instance's own record.
 */
export function markWorkspaceHome(id: string, home: boolean) {
  if (!INSTANCE_ID_PATTERN.test(id)) {
    return {
      ok: false as const,
      code: "not-found" as const,
      message: "工作台不存在",
    };
  }
  return getRuntime().instances.setHome(id, home) === "ok"
    ? { ok: true as const, value: { id, home } }
    : {
        ok: false as const,
        code: "not-found" as const,
        message: "工作台不存在",
      };
}

/**
 * Takes an instance out of use. Its files are moved to `<dataRoot>/trash`,
 * not erased: a workbench carries its whole history, and a slip of the
 * pointer should not cost that.
 */
export function discardWorkspace(id: string): "removed" | "not-found" {
  if (!INSTANCE_ID_PATTERN.test(id)) return "not-found";
  const directory = instanceDirectory(id);
  // Only a directory that holds an instance record is one; nothing else in
  // the data directory is touched.
  if (!readInstanceMeta(directory)) return "not-found";

  getRuntime().workspaces.release(id);

  // A workbench that took real tasks leaves more than its own folder: its
  // task records, and the directory it was pointed at. They go with it.
  const stamp = Date.now();
  const trash = path.join(dataRoot(), "trash");
  mkdirSync(trash, { recursive: true });
  const tasks = releaseLiveTasks(id);
  if (tasks) renameSync(tasks, path.join(trash, `${id}.tasks.${stamp}`));
  if (workingDirectoryEntry(id)) clearWorkingDirectory(id);
  renameSync(directory, path.join(trash, `${id}.${stamp}`));
  return "removed";
}
