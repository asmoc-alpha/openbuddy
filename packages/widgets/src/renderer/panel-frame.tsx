"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { Sparkles } from "lucide-react";

import type {
  EntityRef,
  ResolvedPanel,
  WidgetEventInput,
  Workspace,
  WorkspaceEvent,
} from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

import { startPanelDrag } from "./drag-drop";

import type { WorkspaceRuntime } from "../data/runtime";
import { widgetImplementations } from "../implementations";
import { WidgetPlaceholder } from "../implementations/widget-placeholder";
import { useEventBus } from "./event-bus-provider";
import {
  findGeneratedSpec,
  GeneratedWidgetView,
  useGeneratedSpecs,
} from "./generated";

const statusCopy = {
  ready: null,
  unimplemented: "即将推出",
  "unknown-widget": "未知插件",
  "invalid-props": "配置有误",
  "missing-grant": "缺少授权",
} as const;

export function PanelContent({
  panel,
  workspace,
  selection,
  runtime,
}: {
  panel: ResolvedPanel;
  workspace: Workspace;
  selection: EntityRef | null;
  runtime?: WorkspaceRuntime;
}) {
  const bus = useEventBus();
  const emit = useCallback(
    (input: WidgetEventInput) => {
      bus.emit({ ...input, panel: panel.id } as WorkspaceEvent);
    },
    [bus, panel.id],
  );

  const implementation = widgetImplementations[panel.widget];
  const generatedSpec = findGeneratedSpec(useGeneratedSpecs(), panel.widget);
  const data = useMemo(
    () =>
      implementation
        ? implementation.selectData({ workspace, panel, runtime })
        : null,
    [implementation, workspace, panel, runtime],
  );

  if (!implementation && generatedSpec) {
    // An agent-installed widget: data, rendered by the one interpreter.
    return (
      <GeneratedWidgetView
        spec={generatedSpec}
        props={panel.props}
        runtime={runtime}
        emit={emit}
      />
    );
  }

  if (!implementation || panel.status !== "ready") {
    return <WidgetPlaceholder panel={panel} />;
  }

  const Component = implementation.component;
  return (
    <Component
      props={panel.props}
      data={data}
      selection={selection}
      runtime={runtime}
      emit={emit}
    />
  );
}

/**
 * A panel is a pane: flush with its neighbours, its titlebar along the top,
 * whatever acts on it at the right end of that bar. In a rail the same header
 * becomes a section heading, because a rail is one surface with no bars.
 */
export function PanelFrame({
  panel,
  children,
  chrome = "pane",
  actions,
  draggable = false,
  dragging = false,
  onDragStart,
  onDragEnd,
}: {
  panel: ResolvedPanel;
  children: ReactNode;
  chrome?: "pane" | "section" | "none";
  actions?: ReactNode;
  /** The titlebar becomes the handle by which the panel is dragged. */
  draggable?: boolean;
  dragging?: boolean;
  onDragStart?: (panelId: string) => void;
  onDragEnd?: () => void;
}) {
  if (chrome === "none") {
    return <div className="flex h-full min-h-0 min-w-0 flex-col">{children}</div>;
  }

  const statusLabel = statusCopy[panel.status];

  const heading =
    chrome === "section" ? (
      <h2 className="ob-overline truncate">{panel.title}</h2>
    ) : (
      <h2 className="min-w-0 truncate text-sm font-medium leading-none text-foreground">
        {panel.title}
      </h2>
    );

  const canDrag = draggable && Boolean(panel.id);

  const header = (
    <header
      data-panel-header
      data-panel-id={panel.id}
      draggable={canDrag}
      onDragStart={
        canDrag
          ? (event) => {
              startPanelDrag(event, panel.id!);
              onDragStart?.(panel.id!);
            }
          : undefined
      }
      onDragEnd={canDrag ? onDragEnd : undefined}
      className={cn(
        chrome === "section"
          ? "flex h-8 shrink-0 items-center gap-2 px-2"
          : "pane-header",
        canDrag && "cursor-grab active:cursor-grabbing",
      )}
    >
      {heading}
      {panel.provenance?.by === "ai" ? (
        <span
          className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary"
          title={panel.provenance.intent ?? undefined}
        >
          <Sparkles className="size-3" />
          AI
        </span>
      ) : null}
      {statusLabel ? (
        <span
          className={cn(
            "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium leading-none",
            panel.status === "unimplemented"
              ? "bg-secondary text-secondary-foreground"
              : "bg-destructive/10 text-destructive",
          )}
        >
          {statusLabel}
        </span>
      ) : null}
      {actions ? (
        <span className="ml-auto flex shrink-0 items-center">{actions}</span>
      ) : null}
    </header>
  );

  return (
    <section
      className={cn(
        "pane",
        chrome === "section" && "bg-card",
        dragging && "opacity-40",
      )}
    >
      {header}
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}
