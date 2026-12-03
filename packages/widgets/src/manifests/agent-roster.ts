import type { WidgetManifest } from "@openbuddy/core";

export const agentRosterManifest: WidgetManifest = {
  name: "agent-roster",
  version: "0.1.0",
  displayName: "Agent 名单",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  whenToUse: [
    "需要一张可用的 Agent 名单:谁能做什么、在不在、要不要审批",
    "把任务分派出去之前,先看能力与档位时",
  ],
  keywords: ["agent", "roster", "capability", "assign", "health"],
  examples: [{ title: "Agent 名单", props: {} }],

  category: "side",
  minSize: { width: 200 },
  description: "工作台上的 Agent 名单:模型、权限、审批档位与出处。",
  propsSchema: {
    type: "object",
    properties: {
      showCost: { type: "boolean" },
      showHealth: { type: "boolean" },
    },
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: [],
  dataSources: ["agent.list"],
  implemented: true,
};
