"use client";

import { useEffect, useState } from "react";

import type {
  EntityRef,
  Workspace,
  WorkspaceEvent,
} from "@openbuddy/core/client";
import { useEventBus } from "@openbuddy/widgets";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Separator } from "@openbuddy/ui/components/separator";

function describeEvent(event: WorkspaceEvent): string {
  if (event.type === "command") {
    return event.payload.command;
  }
  if (event.type === "navigate") {
    return event.payload.panelId;
  }
  const entity = event.payload.entity;
  return (
    entity.path ??
    entity.name ??
    entity.id ??
    entity.branch ??
    entity.kind
  );
}

export function KernelInspector({
  workspace,
  selection,
  open,
  onOpenChange,
}: {
  workspace: Workspace;
  selection: EntityRef | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const bus = useEventBus();
  const [events, setEvents] = useState<WorkspaceEvent[]>([]);

  useEffect(
    () => bus.onAny((event) => setEvents((prev) => [event, ...prev].slice(0, 30))),
    [bus],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>内核检查器</DialogTitle>
          <DialogDescription>
            事件日志、授权白名单与当前选中对象。渲染整个过程零 LLM 调用。
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[62vh] pr-3">
          <div className="space-y-4">
            <section className="space-y-2">
              <h3 className="ob-overline">
                工作台
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <Info label="id" value={workspace.id ?? "—"} />
                <Info label="version" value={workspace.version} />
                <Info label="revision" value={String(workspace.revision)} />
                <Info label="editedBy" value={workspace.editedBy ?? "—"} />
              </div>
            </section>

            <Separator />

            <section className="space-y-2">
              <h3 className="ob-overline">
                授权({workspace.grants?.length ?? 0})
              </h3>
              <div className="flex flex-wrap gap-1">
                {(workspace.grants ?? []).map((grant) => (
                  <Badge key={grant} className="h-5 font-mono text-[11px]">
                    {grant}
                  </Badge>
                ))}
              </div>
              <h3 className="pt-1 ob-overline">
                Agent
              </h3>
              <div className="flex flex-wrap gap-1">
                {workspace.agents.map((agent) => (
                  <Badge key={agent.id} size="sm" className="h-5">
                    {agent.name}
                  </Badge>
                ))}
              </div>
            </section>

            <Separator />

            <section className="space-y-2">
              <h3 className="ob-overline">
                当前选中
              </h3>
              {selection ? (
                <pre className="overflow-auto rounded-md bg-muted px-3 py-2 font-mono text-xs leading-relaxed text-secondary-foreground">
                  {JSON.stringify(selection, null, 2)}
                </pre>
              ) : (
                <p className="text-xs text-muted-foreground">
                  未选择对象。点击文件、Agent 或任务卡片试试。
                </p>
              )}
            </section>

            <Separator />

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="ob-overline">
                  事件日志({events.length})
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEvents([])}
                >
                  清空
                </Button>
              </div>
              {events.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  还没有事件。选中对象或右键菜单会产生 select / context 事件。
                </p>
              ) : (
                <ul className="overflow-hidden rounded-lg border border-border">
                  {events.map((event, index) => (
                    <li
                      key={`${event.type}-${index}`}
                      className="flex items-center gap-2 border-b border-border px-2.5 py-1.5 text-xs last:border-b-0"
                    >
                      <Badge size="sm" className="h-5 font-mono text-[11px]">
                        {event.type}
                      </Badge>
                      <span className="text-muted-foreground">
                        panel:{event.panel}
                      </span>
                      <span className="min-w-0 truncate">
                        {describeEvent(event)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-2.5 py-1.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="truncate font-mono text-xs text-secondary-foreground">{value}</div>
    </div>
  );
}
