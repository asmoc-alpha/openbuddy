"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  arrangePanels,
  setSplitSizes,
  type ArrangeInput,
  type Workspace,
} from "@openbuddy/core/client";

import type { WorkspaceSession } from "@/hooks/use-workspace-session";
import { activateSetupWorkspace } from "@/lib/setup-api.client";

/**
 * Writes the shares of a split into the workspace, as a new revision.
 *
 * Drags come faster than saves. Each one is built on the latest local state
 * and queued, so a second drag never overwrites the first; and only the last
 * queued save is put on screen, so a divider does not flicker back to an
 * older share while the next save is on its way.
 */
export function useLayoutResize(
  session: WorkspaceSession,
  workspaceId: string,
) {
  const latest = useRef(session.workspace);
  const pending = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [error, setError] = useState<string | null>(null);

  // A snapshot from anywhere else (a rollback, a saved proposal) is the new
  // base — unless a drag is still on its way, in which case that drag's save
  // carries the whole workspace and settles it.
  useEffect(() => {
    if (pending.current === 0) latest.current = session.workspace;
  }, [session.workspace]);

  const resize = useCallback(
    (path: string, sizes: number[]): boolean => {
      const base = latest.current;
      const result = setSplitSizes(base.views.root, path, sizes);
      if (!result.ok) return false;

      const next: Workspace = {
        ...base,
        views: { ...base.views, root: result.root },
      };
      latest.current = next;
      const ticket = ++pending.current;

      queue.current = queue.current.then(async () => {
        try {
          const saved = await activateSetupWorkspace({
            draft: next,
            workspaceId,
            intent: "layout-resize",
          });
          setError(null);
          if (ticket === pending.current && saved.snapshot) {
            session.applySnapshot(saved.snapshot);
          }
        } catch (cause) {
          // The server still has the older shares; the next drag that saves
          // carries this one along with it.
          setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
          pending.current -= 1;
        }
      });
      return true;
    },
    [session, workspaceId],
  );

  /**
   * 拖拽排布(面板落到另一块面板的边缘):与分隔线同一套排队保存——
   * 拖拽快于保存,队列保证最后一次落点生效。
   */
  const arrange = useCallback(
    (input: ArrangeInput): boolean => {
      const base = latest.current;
      const result = arrangePanels(base.views.root, input);
      if (!result.ok) return false;

      const next: Workspace = {
        ...base,
        views: { ...base.views, root: result.root },
      };
      latest.current = next;
      const ticket = ++pending.current;

      queue.current = queue.current.then(async () => {
        try {
          const saved = await activateSetupWorkspace({
            draft: next,
            workspaceId,
            intent: "layout-arrange",
          });
          setError(null);
          if (ticket === pending.current && saved.snapshot) {
            session.applySnapshot(saved.snapshot);
          }
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
          pending.current -= 1;
        }
      });
      return true;
    },
    [session, workspaceId],
  );

  return { resize, arrange, error };
}
