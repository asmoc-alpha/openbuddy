import type { WidgetManifest } from "@openbuddy/core";

export const agentRosterManifest: WidgetManifest = {
  name: "agent-roster",
  version: "0.1.0",
  displayName: "Agent 名单",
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
