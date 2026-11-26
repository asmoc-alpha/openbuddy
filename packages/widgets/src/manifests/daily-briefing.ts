import type { WidgetManifest } from "@openbuddy/core";

export const dailyBriefingManifest: WidgetManifest = {
  name: "daily-briefing",
  version: "1.0.0",
  displayName: "今日简报",
  protocolVersion: "1.0",
  kind: "surface",
  role: "transient",
  category: "overlay",
  description:
    "启动时的今日简报:三行说清今天有多少会、要交什么、等你决定什么,然后自己消失。",
  whenToUse: [
    "日常办公工作台希望每天早上用一条简报开场,而不是一个品牌动画",
    "需要在不打断的前提下把“今天”推到用户面前时",
  ],
  keywords: ["briefing", "splash", "morning", "digest"],
  examples: [{ title: "今日简报", props: {} }],
  propsSchema: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  events: [],
  dataDeps: ["calendar.read"],
  dataSources: ["day.today"],
  placement: { regions: ["app.splash"], role: "transient" },
  presence: {
    mode: "transient",
    showOn: { type: "app.start" },
    dismissOn: { type: "timeout", ms: 2800 },
    repeat: "once-per-day",
  },
  implemented: true,
};
