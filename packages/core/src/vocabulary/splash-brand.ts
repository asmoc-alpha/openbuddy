import type { WidgetManifest } from "@openbuddy/core";

export const splashBrandManifest: WidgetManifest = {
  name: "splash-brand",
  version: "1.0.0",
  displayName: "启动画面",
  protocolVersion: "1.0",
  kind: "surface",
  role: "transient",
  category: "content",
  description: "应用启动时的品牌/加载动画,工作台 ready 后消失。",
  whenToUse: ["需要在应用启动时展示品牌或加载状态时"],
  examples: [{ title: "轻办公启动", props: { label: "OpenBuddy · 轻办公" } }],
  propsSchema: {
    type: "object",
    properties: { label: { type: "string" } },
    additionalProperties: false,
  },
  events: [],
  dataDeps: [],
  dataSources: [],
  placement: {
    regions: ["app.splash"],
    role: "transient",
  },
  presence: {
    mode: "transient",
    showOn: { type: "app.start" },
    dismissOn: { type: "timeout", ms: 1200 },
    repeat: "once-per-session",
  },
  implemented: true,
};
