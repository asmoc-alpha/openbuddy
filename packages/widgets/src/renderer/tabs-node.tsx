"use client";

import { useState, type ReactNode } from "react";

import type { ResolvedPanel, ResolvedTabs } from "@openbuddy/core/client";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@openbuddy/ui/components/tabs";
import { cn } from "@openbuddy/ui/lib/utils";

import { startPanelDrag } from "./drag-drop";

export function TabsNodeView({
  node,
  renderPanel,
  panelActions,
  activePanelId,
  headerMeta,
  draggable = false,
  dragging = null,
  onDragStart,
  onDragEnd,
}: {
  node: ResolvedTabs;
  renderPanel: (panel: ResolvedPanel) => ReactNode;
  panelActions?: (panel: ResolvedPanel) => ReactNode;
  activePanelId?: string | null;
  /** Optional trailing slot in the titlebar (document-level metadata). */
  headerMeta?: ReactNode;
  /** Each tab becomes the handle by which its panel is dragged. */
  draggable?: boolean;
  /** The panel being dragged, if any. */
  dragging?: string | null;
  onDragStart?: (panelId: string) => void;
  onDragEnd?: () => void;
}) {
  const [active, setActive] = useState(node.active);
  // A tab group hidden behind header/sidebar navigation is driven from
  // outside; it only yields to an id that names one of its own panels.
  const driven =
    activePanelId && node.children.some((panel) => panel.id === activePanelId);
  const resolvedActive = driven ? activePanelId : active;
  const shown =
    node.children.find((panel) => panel.id === resolvedActive) ??
    node.children[0];
  const showTabs = node.showTriggers !== false;
  // When header/sidebar navigation owns the tabs, the bar would only repeat
  // the section's name. It stays only if something acts on the panel there.
  const showHeader = showTabs || Boolean(headerMeta) || Boolean(panelActions);

  return (
    <Tabs
      value={resolvedActive}
      onValueChange={setActive}
      className="pane gap-0"
    >
      {showHeader ? (
        <div data-panel-header className="pane-header">
          {showTabs ? (
            <TabsList>
              {node.children.map((panel) => (
                <TabsTrigger
                  key={panel.id}
                  value={panel.id}
                  draggable={draggable}
                  onDragStart={
                    draggable
                      ? (event) => {
                          startPanelDrag(event, panel.id);
                          onDragStart?.(panel.id);
                        }
                      : undefined
                  }
                  onDragEnd={draggable ? onDragEnd : undefined}
                  className={cn(
                    "h-7 px-2.5",
                    draggable && "cursor-grab active:cursor-grabbing",
                    dragging === panel.id && "opacity-40",
                  )}
                >
                  {panel.title}
                </TabsTrigger>
              ))}
            </TabsList>
          ) : (
            <h2 className="truncate text-sm font-medium leading-none text-foreground">
              {shown?.title}
            </h2>
          )}
          {headerMeta || panelActions ? (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {headerMeta ? (
                <div className="text-xs text-muted-foreground">{headerMeta}</div>
              ) : null}
              {panelActions && shown ? panelActions(shown) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {node.children.map((panel) => (
        <TabsContent
          key={panel.id}
          value={panel.id}
          className="relative mt-0 min-h-0 flex-1 overflow-hidden"
        >
          {renderPanel(panel)}
        </TabsContent>
      ))}
    </Tabs>
  );
}
