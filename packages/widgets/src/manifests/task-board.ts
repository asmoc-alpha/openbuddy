import type { WidgetManifest } from "@openbuddy/core";

export const taskBoardManifest: WidgetManifest = {
  name: "task-board",
  version: "0.2.0",
  displayName: "任务面板",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  whenToUse: [
    "需要以任务为主轴的工作台:今天做什么、进展如何、谁来执行",
    "把任务分派、审批与状态收进同一个面板时",
  ],
  keywords: ["task", "board", "assign", "approval", "dispatch", "inbox"],
  examples: [
    { title: "今天的代码任务", props: { mode: "tasks", period: "today", groupBy: "taskType", showUnassigned: true } },
    { title: "按 Agent 看分派规则", props: { mode: "dispatch", groupBy: "agent" } },
  ],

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
