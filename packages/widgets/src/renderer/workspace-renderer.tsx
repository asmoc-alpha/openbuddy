"use client";

import { useState, type ReactNode } from "react";

import type {
  ArrangeInput,
  EntityRef,
  ResolvedNode,
  ResolvedPanel,
  Workspace,
} from "@openbuddy/core/client";
import { ROOT_PATH } from "@openbuddy/core/client";

import type { WorkspaceRuntime } from "../data/runtime";
import { DropTarget } from "./drag-drop";
import { PanelContent, PanelFrame } from "./panel-frame";
import { SplitNodeView } from "./split-node";
import { TabsNodeView } from "./tabs-node";

function findPanel(
  node: ResolvedNode,
  panelId: string,
): ResolvedPanel | null {
  if (node.kind === "panel") return node.id === panelId ? node : null;
  for (const child of node.children) {
    const found = findPanel(child, panelId);
    if (found) return found;
  }
  return null;
}

export function WorkspaceRenderer({
  workspace,
  root,
  selection,
  runtime,
  panelActions,
  activePanelId,
  onResize,
  onArrange,
  onDraggingChange,
}: {
  workspace: Workspace;
  root: ResolvedNode;
  selection: EntityRef | null;
  runtime?: WorkspaceRuntime;
  panelActions?: (panel: ResolvedPanel) => ReactNode;
  activePanelId?: string | null;
  onResize?: (
    path: string,
    sizes: number[],
  ) => Promise<boolean> | boolean | void;
  /** When given, panels can be dragged onto one another to rearrange the desk. */
  onArrange?: (input: ArrangeInput) => void;
  /** Told when a drag starts and ends, so the desk around can react. */
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const [dragging, trackDragging] = useState<string | null>(null);
  const editable = Boolean(onArrange);
  const setDragging = (panelId: string | null) => {
    trackDragging(panelId);
    onDraggingChange?.(panelId !== null);
  };
  const dragged = dragging ? findPanel(root, dragging) : null;
  // A tab group only holds content widgets, so only two of them can merge.
  const canGroup = (target: ResolvedPanel) =>
    target.category === "content" && dragged?.category === "content";

  const renderPanel = (panel: ResolvedPanel): ReactNode => (
    <PanelFrame
      panel={panel}
      actions={panelActions?.(panel)}
      draggable={editable}
      dragging={dragging === panel.id}
      onDragStart={setDragging}
      onDragEnd={() => setDragging(null)}
    >
      <PanelContent
        panel={panel}
        workspace={workspace}
        selection={selection}
        runtime={runtime}
      />
    </PanelFrame>
  );

  /** A lone panel: the frame itself, or wrapped so others can be dropped on it. */
  const renderPane = (panel: ResolvedPanel): ReactNode =>
    editable ? (
      <DropTarget
        targetId={panel.id}
        dragging={dragging}
        groupable={canGroup(panel)}
        onDrop={({ panelId, zone }) =>
          onArrange?.({ panelId, targetId: panel.id, zone })
        }
      >
        {renderPanel(panel)}
      </DropTarget>
    ) : (
      renderPanel(panel)
    );

  const renderNode = (node: ResolvedNode, path: string): ReactNode => {
    switch (node.kind) {
      case "split":
        return (
          <SplitNodeView
            node={node}
            path={path}
            onResize={onResize}
            renderChild={renderNode}
          />
        );
      case "tabs":
        return (
          <TabsNodeView
            node={node}
            panelActions={panelActions}
            activePanelId={activePanelId}
            draggable={editable}
            dragging={dragging}
            onDragStart={setDragging}
            onDragEnd={() => setDragging(null)}
            renderPanel={(panel) => (
              <DropTarget
                targetId={panel.id}
                dragging={dragging}
                groupable={canGroup(panel)}
                onDrop={({ panelId, zone }) =>
                  onArrange?.({ panelId, targetId: panel.id, zone })
                }
              >
                <PanelContent
                  panel={panel}
                  workspace={workspace}
                  selection={selection}
                  runtime={runtime}
                />
              </DropTarget>
            )}
          />
        );
      case "panel":
        return renderPane(node);
    }
  };

  return <div className="h-full min-h-0 w-full">{renderNode(root, ROOT_PATH)}</div>;
}
