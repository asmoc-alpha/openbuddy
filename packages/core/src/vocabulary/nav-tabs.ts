import type { WidgetManifest } from "@openbuddy/core";

export const navTabsManifest: WidgetManifest = {
  name: "nav-tabs",
  version: "1.0.0",
  displayName: "导航标签",
  protocolVersion: "1.0",
  kind: "surface",
  role: "navigation",
  category: "content",
  description: "在侧栏或顶栏切换主区 route 的导航标签。",
  whenToUse: [
    "需要在侧栏或顶栏提供工作台导航时",
    "主区需要按导航切换内容面板时",
  ],
  examples: [
    {
      title: "轻办公导航",
      props: {
        orientation: "horizontal",
        activeId: "slide",
        items: [
          { id: "slide", label: "幻灯片" },
          { id: "outline", label: "文档" },
          { id: "chat", label: "助手" },
        ],
      },
    },
  ],
  propsSchema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            label: { type: "string" },
          },
          required: ["id", "label"],
          additionalProperties: true,
        },
      },
      orientation: { enum: ["horizontal", "vertical"] },
      activeId: { type: "string" },
    },
    additionalProperties: false,
  },
  events: ["navigate"],
  dataDeps: [],
  dataSources: ["navigation"],
  placement: {
    regions: ["app.header", "app.sidebar"],
    role: "navigation",
  },
  presence: { mode: "persistent" },
  implemented: true,
};
