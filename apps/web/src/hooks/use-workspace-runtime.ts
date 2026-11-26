"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  HarnessMode,
  HarnessSnapshot,
  TaskRun,
} from "@openbuddy/core/client";
import type { WorkspaceRuntime } from "@openbuddy/widgets";

import {
  approveTaskApi,
  assignTaskApi,
  cancelTaskApi,
  createTaskApi,
  fetchHarnessSnapshot,
  fetchTaskRun,
} from "@/lib/harness-api.client";

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A cheap deep-equality key. The payloads are small plain JSON. */
function stableKey(value: unknown): string {
  return JSON.stringify(value);
}

const ACTIVE_INTERVAL = 3000;
const IDLE_INTERVAL = 10000;

function hasLiveWork(snapshot: HarnessSnapshot | null): boolean {
  return (
    snapshot?.tasks.some(
      (task) =>
        task.status === "running" ||
        task.status === "waiting-approval" ||
        task.status === "assigned",
    ) ?? false
  );
}

export function useWorkspaceRuntime(workspaceId: string, enabled = true) {
  const [snapshot, setSnapshot] = useState<HarnessSnapshot | null>(null);
  const [run, setRun] = useState<TaskRun | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [activePanelId, setActivePanelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<HarnessMode>("demo");
  const [workingDirectory, setWorkingDirectory] = useState<string | null>(null);

  // What we last rendered, so an identical poll response does not touch state.
  // Without this every tick re-creates `runtime`, re-runs every selector and
  // re-renders the whole widget tree — three times a second.
  const snapshotKey = useRef<string | null>(null);
  const runKey = useRef<string | null>(null);
  // Whether anything is actually in flight — decides the poll cadence. Set from
  // the data callback rather than during render so it stays side-effect free.
  const liveRef = useRef(false);

  const commitSnapshot = useCallback((next: HarnessSnapshot) => {
    liveRef.current = hasLiveWork(next);
    // Which kind of workbench this is follows the snapshot, not the route.
    setMode(next.mode ?? "demo");
    setWorkingDirectory(next.workingDirectory ?? null);
    const key = stableKey(next);
    if (key === snapshotKey.current) return;
    snapshotKey.current = key;
    setSnapshot(next);
  }, []);

  const commitRun = useCallback((next: TaskRun) => {
    const key = stableKey(next);
    if (key === runKey.current) return;
    runKey.current = key;
    setRun(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      commitSnapshot(await fetchHarnessSnapshot(workspaceId));
      setError(null);
    } catch (cause) {
      setError(describe(cause));
    }
  }, [workspaceId, commitSnapshot]);

  const loadRun = useCallback(
    async (taskId: string) => {
      try {
        commitRun(await fetchTaskRun(workspaceId, taskId));
        setError(null);
      } catch (cause) {
        setError(describe(cause));
      }
    },
    [workspaceId, commitRun],
  );

  // Poll the harness. Faster while something is actually running, slower when
  // the desk is quiet, and never while the tab is hidden — a background tab
  // that keeps refetching looks exactly like the app refreshing itself.
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let timer: number | undefined;

    const schedule = () => {
      window.clearTimeout(timer);
      if (disposed || document.hidden) return;
      timer = window.setTimeout(() => {
        void tick();
      }, liveRef.current ? ACTIVE_INTERVAL : IDLE_INTERVAL);
    };

    async function tick() {
      await refresh();
      schedule();
    }

    const onVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(timer);
        return;
      }
      void tick();
    };

    void tick();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || !selectedTaskId) return;
    let cancelled = false;

    const tick = async () => {
      if (document.hidden) return;
      try {
        const value = await fetchTaskRun(workspaceId, selectedTaskId);
        if (!cancelled) commitRun(value);
      } catch (cause) {
        if (!cancelled) setError(describe(cause));
      }
    };

    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [workspaceId, selectedTaskId, enabled, commitRun]);

  const selectTask = useCallback((taskId: string | null) => {
    setSelectedTaskId(taskId);
    if (!taskId) setRun(null);
  }, []);

  const navigate = useCallback((panelId: string) => {
    setActivePanelId(panelId);
  }, []);

  const assignTask = useCallback(
    async (taskId: string, agentId: string) => {
      await assignTaskApi(workspaceId, taskId, agentId);
      setSelectedTaskId(taskId);
      await refresh();
    },
    [workspaceId, refresh],
  );

  const cancelTask = useCallback(
    async (taskId: string) => {
      await cancelTaskApi(workspaceId, taskId);
      await refresh();
      if (selectedTaskId === taskId) await loadRun(taskId);
    },
    [workspaceId, refresh, loadRun, selectedTaskId],
  );

  const approveTask = useCallback(
    async (
      taskId: string,
      decision: "approve" | "request-change",
      note = "",
    ) => {
      await approveTaskApi(workspaceId, taskId, decision, note);
      await loadRun(taskId);
      await refresh();
    },
    [workspaceId, loadRun, refresh],
  );

  const createTask = useCallback(
    async (input: { title: string; details?: string }) => {
      const task = await createTaskApi(workspaceId, input);
      setSelectedTaskId(task.id);
      await refresh();
    },
    [workspaceId, refresh],
  );

  const runtime: WorkspaceRuntime = useMemo(
    () => ({
      tasks: snapshot?.tasks ?? [],
      agents: snapshot?.agents ?? [],
      mode,
      workingDirectory,
      run,
      selectedTaskId,
      navigation: { activePanelId, navigate },
      selectTask,
      assignTask,
      cancelTask,
      approveTask,
      createTask,
    }),
    [
      snapshot,
      run,
      mode,
      workingDirectory,
      createTask,
      selectedTaskId,
      activePanelId,
      navigate,
      selectTask,
      assignTask,
      cancelTask,
      approveTask,
    ],
  );

  return { runtime, error, refresh };
}
