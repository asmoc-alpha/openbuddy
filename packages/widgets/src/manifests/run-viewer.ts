import type { WidgetManifest } from "@openbuddy/core";

export const runViewerManifest: WidgetManifest = {
  name: "run-viewer",
  version: "0.1.0",
  displayName: "运行记录",
  category: "content",
  description:
    "运行视图:消费归一化 RunTranscript,展示 Claude Code / Codex / 内部 Agent 的实时工作与审批。",
  propsSchema: {
    type: "object",
    properties: {
      follow: { type: "boolean" },
    },
    additionalProperties: false,
  },
  events: ["select", "context", "command"],
  dataDeps: [],
  dataSources: ["task.run"],
  implemented: true,
};
