import type { WidgetManifest } from "@openbuddy/core";

export const taskProgressManifest: WidgetManifest = {
  name: "task-progress",
  version: "1.0.0",
  displayName: "任务进度",
  protocolVersion: "1.0",
  kind: "surface",
  role: "overlay",
  category: "content",
  description: "任务执行时在浮层显示进度,任务结束后自动隐藏。",
  whenToUse: [
    "需要在任务运行时把执行状态带到工作台其他区域时",
    "需要在不切换主区的情况下显示当前任务进度时",
  ],
  examples: [{ title: "紧凑进度", props: { compact: true } }],
  propsSchema: {
    type: "object",
    properties: { compact: { type: "boolean" } },
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: [],
  dataSources: ["task.run", "task.list", "agent.list"],
  placement: {
    regions: ["app.overlay"],
    role: "overlay",
    behavior: { modal: false, dismissible: true, stacking: 10 },
  },
  presence: {
    mode: "conditional",
    showWhen: { type: "task", state: "running", scope: "any" },
    dismissOn: { type: "task", state: "done", scope: "any" },
  },
  implemented: true,
};
