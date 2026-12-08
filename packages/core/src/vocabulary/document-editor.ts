import type { WidgetManifest } from "@openbuddy/core";

export const documentEditorManifest: WidgetManifest = {
  name: "document-editor",
  version: "1.0.0",
  displayName: "文档编辑器",
  protocolVersion: "1.0",
  kind: "editor",
  role: "content",
  category: "content",
  description: "轻量文档编辑器:Markdown/文本编辑,本地草稿。",
  whenToUse: [
    "需要在工作台内撰写或整理文档时",
    "需要让文案 Agent 有可编辑的文档内容载体时",
  ],
  examples: [{ title: "复盘纪要", props: { mode: "markdown" } }],
  propsSchema: {
    type: "object",
    properties: { mode: { enum: ["markdown", "rich-text"] } },
    additionalProperties: false,
  },
  events: ["select", "context", "command"],
  dataDeps: [],
  placement: { regions: ["app.main"], role: "content" },
  presence: { mode: "persistent" },
  implemented: true,
};
