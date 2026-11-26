"use client";

import { Sparkles } from "lucide-react";

import { ScrollArea } from "@openbuddy/ui/components/scroll-area";

import type { AgentRosterData, ExternalRosterAgent } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import {
  AgentAvatar,
  APPROVAL,
  Band,
  Dot,
  EmptyState,
  HEALTH,
  Meta,
} from "../renderer/primitives";
import {
  capabilityLabel,
  connectorLabel,
  costLabel,
  modelLabel,
} from "../data/labels";

export interface AgentRosterProps {
  showCost?: boolean;
  showHealth?: boolean;
}

export function AgentRosterView({
  data,
  selection,
  emit,
}: WidgetViewProps<AgentRosterProps, AgentRosterData>) {
  if (data.agents.length === 0 && data.externalAgents.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="还没有 Agent"
        description="对 OpenBuddy 说「连接我的 Claude Code」试试。"
      />
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="w-full min-w-0 py-0.5">
        {data.agents.map((agent) => {
          const selected =
            selection?.kind === "agent" && selection.id === agent.id;
          const approval = APPROVAL[agent.approval];
          // What it may do comes first; what runs it and what it may cost follow.
          const bounds = [
            ...agent.tools.map(capabilityLabel),
            ...agent.knowledgeNames,
            modelLabel({
              primary: agent.primaryModel,
              ...(agent.fallbackModel ? { fallback: agent.fallbackModel } : {}),
            }),
            data.showCost && agent.maxCostPerTask !== undefined
              ? costLabel(agent.maxCostPerTask)
              : null,
          ].filter((part): part is string => Boolean(part));

          return (
            <button
              type="button"
              key={agent.id}
              data-selected={selected}
              onClick={() =>
                emit({
                  type: "select",
                  payload: {
                    entity: { kind: "agent", id: agent.id, name: agent.name },
                  },
                })
              }
              onContextMenu={(event) => {
                event.preventDefault();
                emit({
                  type: "context",
                  payload: {
                    entity: { kind: "agent", id: agent.id, name: agent.name },
                    client: { x: event.clientX, y: event.clientY },
                  },
                });
              }}
              className="ob-item items-center"
            >
              <AgentAvatar name={agent.name} size={22} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] leading-5 font-medium text-foreground">
                    {agent.name}
                  </span>
                  {agent.provenance?.by === "ai" ? (
                    <Sparkles
                      className="size-3 shrink-0 text-primary"
                      strokeWidth={1.8}
                      aria-label="由 AI 添加"
                    />
                  ) : null}
                </span>
                {bounds.length > 0 ? (
                  <Meta title={bounds.join(" · ")}>{bounds.join(" · ")}</Meta>
                ) : null}
              </span>
              <span
                className="ml-auto flex shrink-0 items-center gap-1.5 text-xs font-medium text-secondary-foreground"
                title={
                  agent.approval === "auto"
                    ? "产出无需人批准"
                    : agent.approval === "ask"
                      ? "产出需要人批准"
                      : "只读,不执行"
                }
              >
                <Dot tone={approval.tone} />
                {approval.label}
              </span>
            </button>
          );
        })}

        {data.externalAgents.length > 0 ? (
          <div>
            <Band label="外部" count={data.externalAgents.length} />
            {data.externalAgents.map((agent) => (
              <ExternalAgentRow
                key={agent.id}
                agent={agent}
                showHealth={data.showHealth}
                selected={
                  selection?.kind === "agent" && selection.id === agent.id
                }
                onSelect={() =>
                  emit({
                    type: "select",
                    payload: {
                      entity: { kind: "agent", id: agent.id, name: agent.name },
                    },
                  })
                }
                onContext={(client) =>
                  emit({
                    type: "context",
                    payload: {
                      entity: { kind: "agent", id: agent.id, name: agent.name },
                      client,
                    },
                  })
                }
              />
            ))}
          </div>
        ) : null}
      </div>
    </ScrollArea>
  );
}

function ExternalAgentRow({
  agent,
  showHealth,
  selected,
  onSelect,
  onContext,
}: {
  agent: ExternalRosterAgent;
  showHealth: boolean;
  selected: boolean;
  onSelect: () => void;
  onContext: (client: { x: number; y: number }) => void;
}) {
  const health = HEALTH[agent.health];
  const parts = [
    ...(agent.capabilities.includes("*")
      ? ["任何任务都可以交给它"]
      : agent.capabilities.length > 0
        ? [`能做:${agent.capabilities.map(capabilityLabel).join("、")}`]
        : []),
    connectorLabel(agent.connectorType),
    // Offline, say why: the platform says what is missing.
    ...(agent.health !== "ok" && agent.description ? [agent.description] : []),
  ];

  return (
    <button
      type="button"
      data-selected={selected}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.preventDefault();
        onContext({ x: event.clientX, y: event.clientY });
      }}
      className="ob-item items-center"
    >
      <AgentAvatar
        name={agent.name}
        external
        status={showHealth ? agent.health : undefined}
        size={22}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-5 font-medium text-foreground">
          {agent.name}
        </span>
        {parts.length > 0 ? <Meta>{parts.join(" · ")}</Meta> : null}
      </span>
      {showHealth ? (
        <span
          className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
          title={`连接${health.label}`}
        >
          <Dot tone={health.tone} />
          {health.label}
        </span>
      ) : null}
    </button>
  );
}
