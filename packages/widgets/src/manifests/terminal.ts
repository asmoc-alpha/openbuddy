import type { WidgetManifest } from "@openbuddy/core";

/**
 * The terminal a run spoke through, replayed read-only. Like the diff view,
 * the lines come with the run record rather than a shell of their own.
 */
export const terminalManifest: WidgetManifest = {
  name: "terminal",
  version: "0.2.0",
  displayName: "终端",
  category: "content",
  description: "当前任务运行时的终端输出,只读回放,跟着最新的任务走。",
  propsSchema: {
    type: "object",
    properties: {
      shell: { type: "string" },
    },
    additionalProperties: false,
  },
  events: ["command", "context"],
  dataDeps: [],
  dataSources: ["task.run"],
  implemented: true,
};
