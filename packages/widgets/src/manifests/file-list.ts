import type { WidgetManifest } from "@openbuddy/core";

export const fileListManifest: WidgetManifest = {
  name: "file-list",
  version: "0.1.0",
  displayName: "文件列表",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  whenToUse: [
    "以文件为主轴的工作台:文档、素材、产出",
    "按类型、时间浏览或检索文件库时",
  ],
  keywords: ["file", "document", "library", "list", "browse"],
  examples: [
    { title: "文档库(按周分组)", props: { source: "docs/", groupBy: "week" } },
  ],

  category: "side",
  minSize: { width: 180 },
  description: "文件/素材列表,支持过滤、分组与卡片式缩略图。",
  propsSchema: {
    type: "object",
    properties: {
      source: { type: "string" },
      filter: { type: "array", items: { type: "string" } },
      groupBy: { enum: ["week", "none"] },
      defaultSort: { enum: ["recent", "name"] },
      card: { enum: ["row", "thumbnail"] },
    },
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: ["fs.read"],
  implemented: true,
};
