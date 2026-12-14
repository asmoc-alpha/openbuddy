"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import type {
  EntityRef,
  ResolvedNode,
  ResolvedRegions,
  Workspace,
  WorkspaceEvent,
} from "@openbuddy/core/client";
import {
  EventBusProvider,
  WorkspaceContextMenu,
  useWorkspaceEvent,
  type WorkspaceRuntime,
} from "@openbuddy/widgets";

import { useLayoutResize } from "@/hooks/use-layout-resize";
import { useWorkspaceRuntime } from "@/hooks/use-workspace-runtime";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { setWorkspaceHome } from "@/lib/workspace-api.client";
import { GeneratedSpecsProvider } from "@openbuddy/widgets";
import type { GeneratedWidgetSpec } from "@openbuddy/core/client";
import { workspaceThemeStyle } from "@/lib/workspace-theme";

import { KernelInspector } from "./kernel-inspector";
import { PersonalizationDialog } from "./personalization/personalization-dialog";
import { WorkingDirectoryDialog } from "./working-directory-dialog";
import { WorkspaceHeader } from "./workspace-header";
import { WorkspaceShell } from "./workspace-shell";
import type { WorkspaceLibrary } from "@/lib/instances.server";

export function WorkspaceHost({
  id,
  workspace: seedWorkspace,
  root: seedRoot,
  regions: seedRegions,
  library,
  /** Agent-installed widget specs: data, rendered by one interpreter. */
  generatedSpecs = [],
  persistLayout = false,
}: {
  id: string;
  workspace: Workspace;
  root: ResolvedNode;
  regions?: ResolvedRegions;
  /** What the switcher offers: this machine's workbenches and the templates. */
  library: WorkspaceLibrary;
  generatedSpecs?: GeneratedWidgetSpec[];
  /**
   * Whether dragging a divider is written into the workspace. An example is
   * not anyone's to change, so there the new shares last for the visit only.
   */
  persistLayout?: boolean;
}) {
  const session = useWorkspaceSession({
    id,
    workspace: seedWorkspace,
    root: seedRoot,
    regions: seedRegions,
  });
  const { workspace, root, regions } = session;
  const usesRuntime = useMemo(
    () => regionsUseRuntime(regions) || layoutUsesRuntime(root),
    [regions, root],
  );
  const {
    runtime,
    error: runtimeError,
    refresh: refreshRuntime,
  } = useWorkspaceRuntime(workspace.id ?? id, usesRuntime);
  const [selection, setSelection] = useState<EntityRef | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [personalizeOpen, setPersonalizeOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const layout = useLayoutResize(session, id);
  const router = useRouter();

  const instanceId = workspace.id ?? id;
  const isHome = library.instances.some(
    (instance) => instance.id === instanceId && instance.home,
  );
  const toggleHome = useCallback(async () => {
    try {
      await setWorkspaceHome(instanceId, !isHome);
      setHomeError(null);
      // The mark rides on the server-rendered library; fetch it again.
      router.refresh();
    } catch (cause) {
      setHomeError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [instanceId, isHome, router]);

  const handleSelect = useCallback(
    (entity: EntityRef) => {
      setSelection(entity);
      if (entity.kind === "task" && entity.id) {
        runtime.selectTask(entity.id);
      }
    },
    [runtime],
  );

  return (
    <GeneratedSpecsProvider specs={generatedSpecs}>
    <EventBusProvider>
      <div
        style={workspaceThemeStyle(workspace.settings)}
        data-density={workspace.settings?.density ?? "comfortable"}
        className="flex h-svh flex-col overflow-hidden bg-card"
      >
        <WorkspaceHeader
          workspace={workspace}
          library={library}
          workingDirectory={runtime.workingDirectory}
          isHome={isHome}
          onToggleHome={workspace.id ? () => void toggleHome() : undefined}
          onOpenDirectory={() => setDirectoryOpen(true)}
          onOpenInspector={() => setInspectorOpen(true)}
          onOpenPersonalize={() => setPersonalizeOpen(true)}
        />

        {homeError ? (
          <div className="border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
            首页设置没能保存:{homeError}
          </div>
        ) : null}

        {session.loadError ? (
          <div className="border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
            个性化状态同步失败,当前显示模板版本:{session.loadError}
          </div>
        ) : null}

        {runtimeError ? (
          <div className="border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
            Harness 同步失败(任务/运行视图可能过期):{runtimeError}
          </div>
        ) : null}

        {layout.error ? (
          <div className="border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
            分栏宽度没能保存,刷新后会恢复原样:{layout.error}
          </div>
        ) : null}

        <main className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="h-full min-w-[760px]">
            <WorkspaceShell
              workspace={workspace}
              root={root}
              regions={regions}
              runtime={runtime}
              selection={selection}
              onResize={persistLayout ? layout.resize : undefined}
              onArrange={persistLayout ? layout.arrange : undefined}
            />
          </div>
        </main>

        <WorkspaceContextMenu
          actions={workspace.actions}
          workspace={workspace}
          runtime={runtime}
        />
        <KernelInspector
          workspace={workspace}
          selection={selection}
          open={inspectorOpen}
          onOpenChange={setInspectorOpen}
        />
        <PersonalizationDialog
          open={personalizeOpen}
          onOpenChange={setPersonalizeOpen}
          session={session}
        />
        {workspace.id ? (
          <WorkingDirectoryDialog
            open={directoryOpen}
            onOpenChange={setDirectoryOpen}
            workspaceId={workspace.id}
            // Look again now rather than at the next poll: whether this is a
            // live workbench just changed.
            onChanged={() => void refreshRuntime()}
          />
        ) : null}
        <SelectionBridge onSelect={handleSelect} />
        <RuntimeCommandBridge runtime={runtime} />
      </div>
    </EventBusProvider>
    </GeneratedSpecsProvider>
  );
}

function regionsUseRuntime(regions?: ResolvedRegions): boolean {
  return Boolean(
    regions &&
      (regions.header?.length ||
        regions.sidebar?.length ||
        regions.footer?.length ||
        regions.overlay?.length ||
        regions.splash?.length),
  );
}

function layoutUsesRuntime(node: ResolvedNode): boolean {
  if (node.kind === "panel") {
    if (node.widget === "run-viewer") return true;
    return (
      node.widget === "task-board" &&
      (node.props as { mode?: unknown }).mode === "tasks"
    );
  }
  return node.children.some(layoutUsesRuntime);
}

function SelectionBridge({
  onSelect,
}: {
  onSelect: (entity: EntityRef) => void;
}) {
  useWorkspaceEvent(
    "select",
    useCallback(
      (event: Extract<WorkspaceEvent, { type: "select" }>) => {
        onSelect(event.payload.entity);
      },
      [onSelect],
    ),
  );
  return null;
}

function RuntimeCommandBridge({ runtime }: { runtime: WorkspaceRuntime }) {
  useWorkspaceEvent(
    "command",
    useCallback(
      (event: Extract<WorkspaceEvent, { type: "command" }>) => {
        if (event.payload.command !== "task.approve") return;
        const args = event.payload.args as
          | { taskId?: unknown; decision?: unknown; note?: unknown }
          | undefined;
        if (typeof args?.taskId !== "string") return;
        const decision =
          args.decision === "request-change" ? "request-change" : "approve";
        const note = typeof args.note === "string" ? args.note : "";
        void runtime.approveTask(args.taskId, decision, note).catch((cause) => {
          window.alert(cause instanceof Error ? cause.message : String(cause));
        });
      },
      [runtime],
    ),
  );
  return null;
}
