import type { WidgetManifest } from "@openbuddy/core";

export const dayBriefManifest: WidgetManifest = {
  name: "day-brief",
  version: "1.0.0",
  displayName: "今天",
  protocolVersion: "1.0",
  kind: "surface",
  role: "chrome",
  category: "side",
  description:
    "顶栏的“今天”:日期、今天有几个会/几件要交/几件等你决定,以及下一件事。",
  whenToUse: [
    "日常办公工作台需要一条时间脊线,让人一眼知道今天走到哪儿了",
    "需要在顶栏常驻显示待办与会议计数,而不占用主区时",
  ],
  keywords: ["today", "calendar", "agenda", "header", "chrome"],
  examples: [{ title: "今天的概览", props: {} }],
  propsSchema: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  events: ["select"],
  dataDeps: ["calendar.read"],
  dataSources: ["day.today"],
  placement: { regions: ["app.header"], role: "chrome" },
  presence: { mode: "persistent" },
  implemented: true,
};
