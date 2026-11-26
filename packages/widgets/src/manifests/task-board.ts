import type { WidgetManifest } from "@openbuddy/core";

export const taskBoardManifest: WidgetManifest = {
  name: "task-board",
  version: "0.2.0",
  displayName: "任务面板",
  category: "content",
  description:
    "任务面板:dispatch 规则视图,或来自 Harness 的任务收件箱(今天/进行中/未分配/历史)。",
  propsSchema: {
    type: "object",
    properties: {
      groupBy: { enum: ["agent", "taskType"] },
      mode: { enum: ["dispatch", "tasks"] },
      period: { enum: ["today", "all"] },
      showHistory: { type: "boolean" },
      showUnassigned: { type: "boolean" },
    },
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: [],
  dataSources: ["task.list"],
  implemented: true,
};
