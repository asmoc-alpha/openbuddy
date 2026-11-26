"use client";

import { useCallback, useEffect, useState } from "react";

import type {
  ResolvedNode,
  ResolvedRegions,
  SnapshotMeta,
  Workspace,
  WorkspaceEditProposal,
} from "@openbuddy/core/client";

import {
  applyWorkspaceProposal,
  fetchWorkspaceSnapshot,
  proposeWorkspaceEdit,
  resetWorkspace,
  rollbackWorkspace,
} from "@/lib/workspace-api.client";
import type {
  ManualSettingsRequest,
  WorkspaceSnapshotPayload,
} from "@/lib/workspace-api.types";

export interface WorkspaceSessionSeed {
  id: string;
  workspace: Workspace;
  root: ResolvedNode;
  regions?: ResolvedRegions;
}

export function useWorkspaceSession(seed: WorkspaceSessionSeed) {
  const [workspace, setWorkspace] = useState<Workspace>(seed.workspace);
  const [root, setRoot] = useState<ResolvedNode>(seed.root);
  const [regions, setRegions] = useState<ResolvedRegions | undefined>(
    seed.regions,
  );
  const [history, setHistory] = useState<SnapshotMeta[]>(() => [
    {
      revision: seed.workspace.revision,
      at: seed.workspace.updatedAt ?? "",
      by: seed.workspace.editedBy ?? "system",
    },
  ]);
  const [template, setTemplate] = useState<
    WorkspaceSnapshotPayload["template"] | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const applySnapshot = useCallback((snapshot: WorkspaceSnapshotPayload) => {
    setWorkspace(snapshot.workspace);
    setRoot(snapshot.resolved.root);
    setRegions(snapshot.resolved.regions);
    setHistory(snapshot.history);
    setTemplate(snapshot.template);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchWorkspaceSnapshot(seed.id)
      .then((snapshot) => {
        if (!cancelled) {
          applySnapshot(snapshot);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : String(error),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [seed.id, applySnapshot]);

  const proposeIntent = useCallback(
    (intent: string): Promise<WorkspaceEditProposal> =>
      proposeWorkspaceEdit(seed.id, { source: "ai", intent }),
    [seed.id],
  );

  const proposeSettings = useCallback(
    (settings: ManualSettingsRequest): Promise<WorkspaceEditProposal> =>
      proposeWorkspaceEdit(seed.id, { source: "manual", settings }),
    [seed.id],
  );

  const applyProposal = useCallback(
    async (proposalId: string) => {
      const snapshot = await applyWorkspaceProposal(seed.id, proposalId);
      applySnapshot(snapshot);
      return snapshot;
    },
    [seed.id, applySnapshot],
  );

  const rollback = useCallback(
    async (revision: number) => {
      const snapshot = await rollbackWorkspace(seed.id, revision);
      applySnapshot(snapshot);
      return snapshot;
    },
    [seed.id, applySnapshot],
  );

  const reset = useCallback(async () => {
    const snapshot = await resetWorkspace(seed.id);
    applySnapshot(snapshot);
    return snapshot;
  }, [seed.id, applySnapshot]);

  return {
    workspace,
    root,
    regions,
    revision: workspace.revision,
    history,
    template,
    loadError,
    proposeIntent,
    proposeSettings,
    applyProposal,
    /** Puts a snapshot from any source on screen, as the saved ones do. */
    applySnapshot,
    rollback,
    reset,
  };
}

export type WorkspaceSession = ReturnType<typeof useWorkspaceSession>;
