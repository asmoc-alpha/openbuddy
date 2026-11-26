import type { WidgetManifest } from "@openbuddy/core";

export const slideEditorManifest: WidgetManifest = {
  name: "slide-editor",
  version: "1.0.0",
  displayName: "幻灯片编辑器",
  protocolVersion: "1.0",
  kind: "editor",
  role: "content",
  category: "content",
  description: "轻量幻灯片编辑器:编辑每页标题与要点,本地草稿。",
  whenToUse: [
    "需要在工作台内整理幻灯片大纲或标题/要点时",
    "需要让排版/文案 Agent 有可编辑的幻灯片内容载体时",
  ],
  examples: [{ title: "幻灯片", props: { grid: "smart" } }],
  propsSchema: {
    type: "object",
    properties: { grid: { enum: ["smart", "fixed"] } },
    additionalProperties: false,
  },
  events: ["select", "context", "command"],
  dataDeps: [],
  placement: { regions: ["app.main"], role: "content" },
  presence: { mode: "persistent" },
  implemented: true,
};
