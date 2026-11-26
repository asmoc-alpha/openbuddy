"use client";

import { useCallback, useState } from "react";
import { Sparkles } from "lucide-react";

import {
  matchContextActions,
  type Action,
  type EntityRef,
  type Workspace,
  type WorkspaceEvent,
} from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openbuddy/ui/components/dropdown-menu";

import type { WorkspaceRuntime } from "../data/runtime";
import { ActionPreviewDialog } from "./action-preview-dialog";
import { useEventBus, useWorkspaceEvent } from "./event-bus-provider";
import { TaskAssignDialog } from "./task-assign-dialog";

interface MenuState {
  entity: EntityRef;
  x: number;
  y: number;
}

export function WorkspaceContextMenu({
  actions,
  workspace,
  runtime,
}: {
  actions: Action[];
  workspace: Workspace;
  runtime?: WorkspaceRuntime;
}) {
  const bus = useEventBus();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [preview, setPreview] = useState<{
    action: Action;
    entity: EntityRef;
  } | null>(null);
  const [assignTaskId, setAssignTaskId] = useState<string | null>(null);

  useWorkspaceEvent(
    "context",
    useCallback((event: Extract<WorkspaceEvent, { type: "context" }>) => {
      setMenu({
        entity: event.payload.entity,
        x: event.payload.client?.x ?? 0,
        y: event.payload.client?.y ?? 0,
      });
    }, []),
  );

  const items = menu ? matchContextActions(actions, menu.entity) : [];
  const label =
    menu?.entity.path ??
    menu?.entity.branch ??
    menu?.entity.name ??
    menu?.entity.id ??
    "对象";

  return (
    <>
      <DropdownMenu
        open={menu !== null}
        onOpenChange={(open) => {
          if (!open) setMenu(null);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed z-50 h-px w-px"
            style={{ left: menu?.x ?? 0, top: menu?.y ?? 0 }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
            {label}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {items.map((action) => (
            <DropdownMenuItem
              key={action.id}
              onSelect={() => {
                const entity = menu?.entity;
                if (!entity) return;
                const capability =
                  action.run.type === "call-capability"
                    ? action.run.capability
                    : null;

                if (
                  capability === "task.assign" &&
                  entity.kind === "task" &&
                  entity.id
                ) {
                  setAssignTaskId(entity.id);
                  setMenu(null);
                  return;
                }

                if (
                  capability === "task.cancel" &&
                  entity.kind === "task" &&
                  entity.id
                ) {
                  setMenu(null);
                  if (!runtime) {
                    window.alert("任务运行时尚未加载");
                    return;
                  }
                  if (
                    !window.confirm(`取消任务「${entity.name ?? entity.id}」?`)
                  ) {
                    return;
                  }
                  void runtime.cancelTask(entity.id).catch((cause) => {
                    window.alert(
                      cause instanceof Error ? cause.message : String(cause),
                    );
                  });
                  return;
                }

                setPreview({ action, entity });
                setMenu(null);
                bus.emit({
                  type: "command",
                  panel: "kernel",
                  payload: {
                    command: "action.preview",
                    args: { action: action.id },
                  },
                });
              }}
            >
              <span className="flex-1 truncate">{action.label}</span>
              {action.provenance?.by === "ai" ? (
                <Badge
                  variant="outline"
                  className="gap-1 text-[11px]"
                  title={action.provenance.intent ?? undefined}
                >
                  <Sparkles className="size-3" />
                  AI
                </Badge>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <ActionPreviewDialog
        action={preview?.action ?? null}
        entity={preview?.entity ?? null}
        workspace={workspace}
        onClose={() => setPreview(null)}
      />

      <TaskAssignDialog
        open={assignTaskId !== null}
        onOpenChange={(next) => {
          if (!next) setAssignTaskId(null);
        }}
        task={
          assignTaskId
            ? (runtime?.tasks.find((task) => task.id === assignTaskId) ?? null)
            : null
        }
        workspace={workspace}
        runtime={runtime}
      />
    </>
  );
}
