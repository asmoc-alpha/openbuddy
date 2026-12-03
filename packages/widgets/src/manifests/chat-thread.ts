import type { WidgetManifest } from "@openbuddy/core";

export const chatThreadManifest: WidgetManifest = {
  name: "chat-thread",
  version: "0.1.0",
  displayName: "对话助手",
  protocolVersion: "1.0",
  kind: "editor",
  role: "content",
  whenToUse: [
    "附着在某个对象上的助手对话:问问题、要总结、改草稿",
    "需要一个随时能问的助手面板时",
  ],
  keywords: ["chat", "assistant", "ask", "thread", "conversation"],
  examples: [{ title: "附着助手的对话", props: {} }],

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
