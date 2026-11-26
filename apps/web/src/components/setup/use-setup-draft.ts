"use client";

import { useCallback, useRef, useState } from "react";

import type {
  ComposeOperation,
  ResolvedNode,
  ValidationIssue,
  Workspace,
  WorkspacePlan,
} from "@openbuddy/core/client";

import {
  activateSetupWorkspace,
  composeSetupWorkspace,
  generateSetupWorkspace,
  SetupApiError,
  type ActivateSetupResult,
  type SetupWarning,
} from "@/lib/setup-api.client";

export interface SetupInitial {
  workspaceId: string;
  workspace: Workspace;
  root: ResolvedNode;
}

interface DraftSnapshot {
  workspace: Workspace;
  root: ResolvedNode;
}

export interface DraftActionResult {
  ok: boolean;
  summary?: string;
  message?: string;
}

const MAX_HISTORY = 20;

function errorMessage(error: unknown): string {
  if (error instanceof SetupApiError) {
    const first = error.issues[0]?.message;
    if (first) return `${error.message}:${first}`;
    if (error.hint) return `${error.message}( ${error.hint} )`;
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}

export function useSetupDraft(initial: SetupInitial | null) {
  const [workspace, setWorkspace] = useState<Workspace | null>(
    initial?.workspace ?? null,
  );
  const [root, setRoot] = useState<ResolvedNode | null>(initial?.root ?? null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(
    initial?.workspaceId ?? null,
  );
  const [phase, setPhase] = useState<"entry" | "draft">(
    initial ? "draft" : "entry",
  );
  const [plan, setPlan] = useState<WorkspacePlan | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<SetupWarning[]>([]);
  const [addedGrants, setAddedGrants] = useState<string[]>([]);
  const [changedPaths, setChangedPaths] = useState<string[]>([]);
  const [patch, setPatch] = useState<unknown[]>([]);
  const [history, setHistory] = useState<DraftSnapshot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorIssues, setErrorIssues] = useState<ValidationIssue[]>([]);
  const [pendingGrants, setPendingGrants] = useState<string[]>([]);
  const requestRef = useRef(0);

  const recordError = useCallback((cause: unknown) => {
    setError(errorMessage(cause));
    setErrorCode(cause instanceof SetupApiError ? cause.code : null);
    if (cause instanceof SetupApiError) {
      setErrorIssues(cause.issues);
      if (cause.code === "grants-required" && cause.grants.length > 0) {
        setPendingGrants(cause.grants);
      }
    } else {
      setErrorIssues([]);
    }
    return errorMessage(cause);
  }, []);

  const applySnapshot = useCallback(
    (next: {
      workspace: Workspace;
      root: ResolvedNode;
      summary: string;
      warnings?: SetupWarning[];
      addedGrants?: string[];
      changedPaths?: string[];
      patch?: unknown[];
      plan?: WorkspacePlan;
    }) => {
      if (workspace && root) {
        setHistory((prev) =>
          [...prev, { workspace, root }].slice(-MAX_HISTORY),
        );
      }
      setWorkspace(next.workspace);
      setRoot(next.root);
      setPlan(next.plan ?? null);
      setSummary(next.summary);
      setWarnings(next.warnings ?? []);
      setAddedGrants(next.addedGrants ?? []);
      setChangedPaths(next.changedPaths ?? []);
      setPatch(next.patch ?? []);
      setError(null);
      setErrorCode(null);
      setErrorIssues([]);
      setPhase("draft");
    },
    [workspace, root],
  );

  const start = useCallback(
    async (description: string): Promise<DraftActionResult> => {
      const text = description.trim();
      if (!text) return { ok: false, message: "请描述你的工作方式" };
      const request = ++requestRef.current;
      setBusy(true);
      setError(null);
      setErrorCode(null);
      setErrorIssues([]);
      try {
        const result = await generateSetupWorkspace({ description: text });
        if (request !== requestRef.current) return { ok: false };
        setHistory([]);
        setWorkspaceId(null);
        applySnapshot({
          workspace: result.workspace,
          root: result.resolved.root,
          summary: result.summary,
          warnings: result.warnings,
          addedGrants: result.addedGrants,
          plan: result.plan,
        });
        return { ok: true, summary: result.summary };
      } catch (cause) {
        if (request !== requestRef.current) return { ok: false };
        const message = recordError(cause);
        return { ok: false, message };
      } finally {
        if (request === requestRef.current) setBusy(false);
      }
    },
    [applySnapshot, recordError],
  );

  const edit = useCallback(
    async (description: string): Promise<DraftActionResult> => {
      if (!workspace) return start(description);
      const text = description.trim();
      if (!text) return { ok: false, message: "请描述你想怎么改" };
      const request = ++requestRef.current;
      setBusy(true);
      setError(null);
      setErrorCode(null);
      setErrorIssues([]);
      try {
        const result = await generateSetupWorkspace({
          description: text,
          currentWorkspace: workspace,
          ...(workspaceId ? { workspaceId } : {}),
        });
        if (request !== requestRef.current) return { ok: false };
        applySnapshot({
          workspace: result.workspace,
          root: result.resolved.root,
          summary: result.summary,
          warnings: result.warnings,
          addedGrants: result.addedGrants,
          changedPaths: result.changedPaths,
          patch: result.patch,
          plan: result.plan,
        });
        return { ok: true, summary: result.summary };
      } catch (cause) {
        if (request !== requestRef.current) return { ok: false };
        const message = recordError(cause);
        return { ok: false, message };
      } finally {
        if (request === requestRef.current) setBusy(false);
      }
    },
    [workspace, workspaceId, start, applySnapshot, recordError],
  );

  const compose = useCallback(
    async (operation: ComposeOperation): Promise<DraftActionResult> => {
      if (!workspace) return { ok: false, message: "还没有草稿" };
      const request = ++requestRef.current;
      setBusy(true);
      setError(null);
      setErrorCode(null);
      try {
        const result = await composeSetupWorkspace({ workspace, operation });
        if (request !== requestRef.current) return { ok: false };
        applySnapshot({
          workspace: result.workspace,
          root: result.resolved.root,
          summary: result.summary,
          warnings: result.warnings,
          addedGrants: result.addedGrants,
          changedPaths: result.changedPaths,
          patch: result.patch,
        });
        return { ok: true, summary: result.summary };
      } catch (cause) {
        if (request !== requestRef.current) return { ok: false };
        const message = recordError(cause);
        return { ok: false, message };
      } finally {
        if (request === requestRef.current) setBusy(false);
      }
    },
    [workspace, applySnapshot, recordError],
  );

  const undo = useCallback(() => {
    if (history.length === 0) return;
    const previous = history[history.length - 1]!;
    setHistory(history.slice(0, -1));
    setWorkspace(previous.workspace);
    setRoot(previous.root);
    setPlan(null);
    setSummary("已撤销上一处改动");
    setWarnings([]);
    setAddedGrants([]);
    setChangedPaths([]);
    setPatch([]);
    setError(null);
    setErrorIssues([]);
  }, [history]);

  const activate = useCallback(
    async (confirmGrants = false): Promise<ActivateSetupResult | null> => {
      if (!workspace) return null;
      setBusy(true);
      setError(null);
      setErrorCode(null);
      try {
        const result = await activateSetupWorkspace({
          draft: workspace,
          ...(workspaceId ? { workspaceId } : {}),
          confirmGrants,
        });
        setPendingGrants([]);
        setWorkspaceId(result.workspaceId);
        if (result.snapshot) {
          setWorkspace(result.snapshot.workspace);
          setRoot(result.snapshot.resolved.root);
        }
        return result;
      } catch (cause) {
        recordError(cause);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [workspace, workspaceId, recordError],
  );

  return {
    workspace,
    root,
    workspaceId,
    phase,
    plan,
    summary,
    warnings,
    addedGrants,
    changedPaths,
    patch,
    busy,
    error,
    errorCode,
    errorIssues,
    pendingGrants,
    canUndo: history.length > 0,
    hasDraft: workspace !== null,
    start,
    edit,
    compose,
    undo,
    activate,
    clearError: () => {
      setError(null);
      setErrorCode(null);
      setErrorIssues([]);
    },
    dismissGrants: () => setPendingGrants([]),
  };
}

export type SetupDraft = ReturnType<typeof useSetupDraft>;
