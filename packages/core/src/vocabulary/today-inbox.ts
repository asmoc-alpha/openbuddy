import type { WidgetManifest } from "@openbuddy/core";

export const todayInboxManifest: WidgetManifest = {
  name: "today-inbox",
  version: "1.0.0",
  displayName: "今日收件箱",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  category: "side",
  description:
    "“落在我身上”的收件箱:等你决定 / 今天要交 / 今天的会,按紧迫度而不是按项目分组。",
  whenToUse: [
    "日常办公工作台需要以“今天有什么在等我”为主轴,而不是以文件为轴",
    "需要把会议、截止与待批放在同一个地方时",
  ],
  keywords: ["inbox", "today", "calendar", "deadline", "approval"],
  examples: [{ title: "今天的收件箱", props: {} }],
  propsSchema: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: ["calendar.read", "mail.read"],
  dataSources: ["day.today"],
  placement: { regions: ["app.sidebar"], role: "content" },
  presence: { mode: "persistent" },
  implemented: true,
};
