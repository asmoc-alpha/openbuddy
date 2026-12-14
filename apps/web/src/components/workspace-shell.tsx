"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  EntityRef,
  ResolvedNode,
  ResolvedPanel,
  ResolvedRegions,
  SurfaceTrigger,
  Workspace,
  WorkspaceEvent,
  ArrangeInput,
} from "@openbuddy/core/client";
import {
  PanelContent,
  PanelFrame,
  WorkspaceRenderer,
  useWorkspaceEvent,
  type WorkspaceRuntime,
} from "@openbuddy/widgets";

/**
 * The desk: a bar along the top for the workspace's own navigation, a rail on
 * the left for what it keeps within reach, the panes of the layout in the
 * middle. Every one of them is flush against the next, divided by a hairline.
 */
export function WorkspaceShell({
  workspace,
  root,
  regions,
  runtime,
  selection,
  onResize,
  onArrange,
}: {
  workspace: Workspace;
  root: ResolvedNode;
  regions?: ResolvedRegions;
  runtime: WorkspaceRuntime;
  selection: EntityRef | null;
  onResize?: (
    path: string,
    sizes: number[],
  ) => Promise<boolean> | boolean | void;
  /** 拖拽排布:面板落到另一块面板的边缘(上下堆叠 / 左右并排)。 */
  onArrange?: (input: ArrangeInput) => boolean;
}) {
  const header = regions?.header ?? [];
  const sidebar = regions?.sidebar ?? [];
  const footer = regions?.footer ?? [];
  const overlays = (regions?.overlay ?? []).filter((panel) =>
    isOverlayVisible(panel, runtime),
  );
  const splashPanels = regions?.splash;
  const [splashVisible, setSplashVisible] = useState(false);
  // A transient surface belongs to the mount, not the render. `regions` gets
  // a fresh identity every time a snapshot lands (personalisation, rollback,
  // the initial fetch), so guarding on the panel's stable id is what keeps the
  // briefing from replaying — that replay is what looks like a page refresh.
  const splashId = splashPanels?.[0]?.id ?? null;
  const splashMs =
    typeof splashPanels?.[0]?.presence?.dismissOn?.ms === "number"
      ? splashPanels[0].presence.dismissOn.ms
      : 1200;
  const splashShownFor = useRef<string | null>(null);

  useEffect(() => {
    if (!splashId || splashShownFor.current === splashId) return;
    const presence = splashPanels?.[0]?.presence;
    const repeat = presence?.repeat;
    const key = `openbuddy.splash.${workspace.id ?? "draft"}`;

    if (repeat === "once-per-session") {
      try {
        if (window.sessionStorage.getItem(key)) return;
        window.sessionStorage.setItem(key, "1");
      } catch {
        // Session storage unavailable; still show the splash.
      }
    }

    if (repeat === "once-per-day") {
      // A daily briefing is a once-a-day surface: session storage resets on
      // every new tab, so the day key has to live in local storage.
      const dayKey = `${key}.${new Date().toISOString().slice(0, 10)}`;
      try {
        if (window.localStorage.getItem(dayKey)) return;
        window.localStorage.setItem(dayKey, "1");
      } catch {
        // Local storage unavailable; still show the splash.
      }
    }

    splashShownFor.current = splashId;
    // No cleanup on purpose: React's StrictMode mounts, cleans up and mounts
    // again in development, and clearing these timers there is exactly what
    // makes a transient surface never appear. Both timers resolve within
    // `splashMs`, and setState after a real unmount is a no-op.
    window.setTimeout(() => setSplashVisible(true), 0);
    window.setTimeout(() => setSplashVisible(false), splashMs);
  }, [splashId, splashMs, splashPanels, workspace.id]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header.length > 0 ? (
        // Each header widget brings its own side padding, because the same
        // widget pads itself wherever a generated layout puts it.
        <div data-strip className="flex h-11 shrink-0 items-center gap-2 border-b">
          {header.map((panel) => (
            <PanelContent
              key={panel.id}
              panel={panel}
              workspace={workspace}
              selection={selection}
              runtime={runtime}
            />
          ))}
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1">
        {sidebar.length > 0 ? (
          <aside data-rail className="rail">
            {sidebar.map((panel) => (
              // placement.sizing.weight is the workspace's say over how much
              // of the rail a panel deserves (an inbox vs. an agent roster).
              <div
                key={panel.id}
                className="flex min-h-0 flex-col px-1 pb-2"
                style={{
                  flexGrow: panel.placement?.sizing?.weight ?? 1,
                  flexBasis: 0,
                }}
              >
                <PanelFrame panel={panel} chrome="section">
                  <PanelContent
                    panel={panel}
                    workspace={workspace}
                    selection={selection}
                    runtime={runtime}
                  />
                </PanelFrame>
              </div>
            ))}
          </aside>
        ) : null}

        <main className="min-w-0 flex-1">
          <WorkspaceRenderer
            workspace={workspace}
            root={root}
            selection={selection}
            runtime={runtime}
            activePanelId={runtime.navigation.activePanelId}
            onResize={onResize}
            onArrange={onArrange}
          />
        </main>
      </div>

      {footer.length > 0 ? (
        <div className="flex h-9 shrink-0 items-center gap-3 border-t px-4">
          {footer.map((panel) => (
            <PanelContent
              key={panel.id}
              panel={panel}
              workspace={workspace}
              selection={selection}
              runtime={runtime}
            />
          ))}
        </div>
      ) : null}

      {overlays.length > 0 ? (
        <div className="pointer-events-none fixed right-4 bottom-4 z-40 flex flex-col gap-2">
          {overlays.map((panel) => (
            <div key={panel.id} className="pointer-events-auto">
              <PanelContent
                panel={panel}
                workspace={workspace}
                selection={selection}
                runtime={runtime}
              />
            </div>
          ))}
        </div>
      ) : null}

      {splashVisible && splashPanels?.[0] ? (
        <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <PanelContent
            panel={splashPanels[0]}
            workspace={workspace}
            selection={null}
            runtime={runtime}
          />
        </div>
      ) : null}

      <NavigationBridge runtime={runtime} />
    </div>
  );
}

function isTaskTriggerMatch(
  trigger: SurfaceTrigger | undefined,
  runtime: WorkspaceRuntime,
): boolean {
  if (!trigger || trigger.type !== "task") return false;
  const state = typeof trigger.state === "string" ? trigger.state : undefined;
  const taskType =
    typeof trigger.taskType === "string" ? trigger.taskType : undefined;
  const scope = trigger.scope === "selected" ? "selected" : "any";
  const candidates =
    scope === "selected" && runtime.selectedTaskId
      ? runtime.tasks.filter((task) => task.id === runtime.selectedTaskId)
      : runtime.tasks;
  return candidates.some(
    (task) =>
      (!state || task.status === state) &&
      (!taskType || task.taskType === taskType),
  );
}

function isOverlayVisible(
  panel: ResolvedPanel,
  runtime: WorkspaceRuntime,
): boolean {
  const presence = panel.presence;
  if (!presence || presence.mode === "persistent") return true;
  if (presence.mode === "conditional") {
    const when = presence.showWhen;
    if (!when) return false;
    if (when.type === "task") return isTaskTriggerMatch(when, runtime);
    if (when.type === "route") {
      return typeof when.route === "string"
        ? runtime.navigation.activePanelId === when.route
        : false;
    }
    return false;
  }
  return true;
}

function NavigationBridge({ runtime }: { runtime: WorkspaceRuntime }) {
  useWorkspaceEvent(
    "navigate",
    useCallback(
      (event: Extract<WorkspaceEvent, { type: "navigate" }>) => {
        runtime.navigation.navigate(event.payload.panelId);
      },
      [runtime],
    ),
  );
  return null;
}
