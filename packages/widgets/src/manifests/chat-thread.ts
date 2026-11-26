import type { WidgetManifest } from "@openbuddy/core";

export const chatThreadManifest: WidgetManifest = {
  name: "chat-thread",
  version: "0.1.0",
  displayName: "对话助手",
  category: "content",
  description: "附着在面板上的对话线;M0 只读展示。",
  propsSchema: {
    type: "object",
    properties: {
      attachTo: { type: "string" },
      knowledge: { type: "array", items: { type: "string" } },
    },
    additionalProperties: false,
  },
  events: ["select", "context", "command"],
  dataDeps: [],
  implemented: true,
};
