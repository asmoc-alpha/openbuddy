import type { WidgetManifest } from "@openbuddy/core";

export const fileListManifest: WidgetManifest = {
  name: "file-list",
  version: "0.1.0",
  displayName: "文件列表",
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
