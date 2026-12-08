import type { WidgetManifest } from "@openbuddy/core";

export const runViewerManifest: WidgetManifest = {
  name: "run-viewer",
  version: "0.1.0",
  displayName: "运行记录",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  whenToUse: [
    "把任务交给 Agent 之后,要看它的实时工作记录、差异与终端输出",
    "需要审批 Agent 的方案(批准执行 / 要求修改)时",
  ],
  keywords: ["run", "agent", "transcript", "approval", "terminal", "diff"],
  examples: [{ title: "执行中的运行视图", props: {} }],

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
