import type { ChatMessage, FileKind, SlideData } from "./types";

export interface FileFixture {
  path: string;
  kind: FileKind;
  modifiedAt: string;
  /** Human hint shown on the second line: pages, duration, size. */
  meta?: string;
}

/**
 * Static fixtures stand in for the kernel's future `fs.read` data source.
 * Dates are fixed so rendering stays byte-for-byte deterministic.
 */
export const fileFixtures: readonly FileFixture[] = [
  {
    path: "repos/main/README.md",
    kind: "other",
    modifiedAt: "2026-11-17T18:02:00Z",
    meta: "运行说明",
  },
  {
    path: "repos/main/src/auth/login.ts",
    kind: "other",
    modifiedAt: "2026-11-17T15:44:00Z",
  },
  {
    path: "repos/main/src/auth/session.ts",
    kind: "other",
    modifiedAt: "2026-11-14T11:08:00Z",
  },
  {
    path: "repos/main/src/calc.py",
    kind: "other",
    modifiedAt: "2026-11-16T09:30:00Z",
  },
  {
    path: "repos/main/tests/test_calc.py",
    kind: "other",
    modifiedAt: "2026-11-16T10:12:00Z",
  },
  {
    path: "repos/main/tools/release.sh",
    kind: "other",
    modifiedAt: "2026-11-10T09:00:00Z",
  },
  {
    path: "docs/2026/Q3 产品路线图.pptx",
    kind: "pptx",
    modifiedAt: "2026-11-16T09:12:00Z",
    meta: "14 页 · 2.4 MB",
  },
  {
    path: "docs/2026/Q3 复盘纪要.docx",
    kind: "docx",
    modifiedAt: "2026-11-12T15:40:00Z",
    meta: "3 节 · 186 KB",
  },
  {
    path: "docs/2026/预算审批.pdf",
    kind: "pdf",
    modifiedAt: "2026-11-05T11:05:00Z",
    meta: "6 页 · 480 KB",
  },
  {
    path: "docs/archive/2025 年报.pptx",
    kind: "pptx",
    modifiedAt: "2026-10-29T08:30:00Z",
    meta: "32 页 · 8.1 MB",
  },
  {
    path: "docs/brand/字体与配色规范.docx",
    kind: "docx",
    modifiedAt: "2026-10-27T17:20:00Z",
    meta: "2 节 · 96 KB",
  },
  {
    path: "documents/产品需求说明.docx",
    kind: "docx",
    modifiedAt: "2026-11-15T10:20:00Z",
    meta: "5 节 · 240 KB",
  },
  {
    path: "documents/发布会大纲.pptx",
    kind: "pptx",
    modifiedAt: "2026-11-13T16:40:00Z",
    meta: "9 页 · 1.8 MB",
  },
  {
    path: "documents/品牌规范.pdf",
    kind: "pdf",
    modifiedAt: "2026-11-08T09:10:00Z",
    meta: "12 页 · 1.1 MB",
  },
  {
    path: "media/产品演示-主片.mp4",
    kind: "video",
    modifiedAt: "2026-11-14T10:00:00Z",
    meta: "02:41 · 1080p",
  },
  {
    path: "media/访谈-原始素材.mp4",
    kind: "video",
    modifiedAt: "2026-11-09T14:35:00Z",
    meta: "18:06 · 4K",
  },
  {
    path: "media/封面.png",
    kind: "image",
    modifiedAt: "2026-11-01T09:00:00Z",
    meta: "1600×900",
  },
];

export const slideFixtures: readonly SlideData[] = [
  {
    id: "slide-1",
    title: "Q3 产品路线图",
    bullets: [
      "三条主线：稳定性、协作、开放能力",
      "本季度完成 M0 与 M1 的关键闭环",
      "下一季度聚焦模板流通与外部 Agent",
    ],
    notes:
      "开场 30 秒：先说结论——我们这季度做完了两件事，下一季度押注模板流通。",
  },
  {
    id: "slide-2",
    title: "问题与机会",
    bullets: [
      "工具不贴人：办公、开发、视频共用一套聊天界面",
      "AI 是玩具不是同事：缺少任务、审批与沉淀",
      "机会：工作台即数据，每个人有自己的界面",
    ],
    notes: "这一页留给张总的问题：为什么不是把聊天做得更好？答案在第三点。",
  },
  {
    id: "slide-3",
    title: "方案：可塑工作台",
    bullets: [
      "不变的内核 + 可变的 workspace.json",
      "AI 只在设计时编辑，运行时零 LLM",
      "能力白名单与 revision 回滚",
    ],
    notes: "强调「可回滚」：每一次 AI 改动都是一个可以退回去的版本。",
  },
  {
    id: "slide-4",
    title: "下一步",
    bullets: [
      "轻办公楔子：文档、幻灯片、排版 Agent",
      "模板导入与分享",
      "接入真实外部 Agent",
    ],
    notes: "收尾要一句明确请求：要两个人力做模板流通。",
  },
];

export const documentFixture = {
  title: "Q3 复盘纪要",
  content: `# Q3 复盘纪要

## 结论

- 工作台即数据的方向成立。
- 用户最需要的是把任务交给 Agent，并在一个地方看见执行过程。
- 排版与文案是最高频的两个 AI 编辑场景。

## 下一步

1. 完成轻办公工作台的最小闭环。
2. 把 Agent 的产出纳入审批与回滚。
3. 用模板验证跨领域复用。
`,
};

export interface DayEntryFixture {
  id: string;
  title: string;
  meta: string;
  /** Wall-clock start, e.g. "14:00". Meetings use start/end for the track. */
  time?: string;
  end?: string;
  tone?: "urgent" | "soon" | "neutral";
}

/**
 * A single office day, standing in for the kernel's future `calendar.read` /
 * `mail.read` sources. Everything — including the current time — is fixed so
 * the header track, the inbox and the briefing stay byte-for-byte
 * deterministic. A real `calendar.read` source would supply the same shape.
 */
export const dayFixture = {
  iso: "2026-11-19",
  /** The demo "now", so past / live / next states are self-consistent. */
  now: "11:20",
  window: { start: "09:00", end: "18:30" },
  meetings: [
    {
      id: "cal-1",
      time: "10:00",
      end: "10:45",
      title: "产品周会",
      meta: "会议室 A · 5 人",
    },
    {
      id: "cal-2",
      time: "14:00",
      end: "15:00",
      title: "季度汇报评审",
      meta: "张总 · 要初稿",
    },
    {
      id: "cal-3",
      time: "16:30",
      end: "16:50",
      title: "供应商沟通",
      meta: "线上 · 3 人",
    },
  ] satisfies readonly DayEntryFixture[],
  deadlines: [
    {
      id: "due-1",
      title: "季度汇报初稿",
      meta: "今天 18:00 前交给张总",
      tone: "urgent",
    },
    { id: "due-2", title: "周报", meta: "今天下班前", tone: "soon" },
  ] satisfies readonly DayEntryFixture[],
  decisions: [
    {
      id: "dec-1",
      title: "合同第 4 版等你确认",
      meta: "法务已回话 · 10:20",
      tone: "urgent",
    },
    {
      id: "dec-2",
      title: "报销单等你批准",
      meta: "财务 · 昨天 17:40",
      tone: "soon",
    },
  ] satisfies readonly DayEntryFixture[],
  briefing: {
    greeting: "早上好",
    footnote: "Agent 夜里把季度汇报的版式改好了,等你批准。",
  },
};

export const chatMessages: readonly ChatMessage[] = [
  {
    id: "m1",
    role: "user",
    text: "把 Q3 路线图的排版统一成公司风格。",
    at: "11-16 09:20",
  },
  {
    id: "m2",
    role: "assistant",
    text: "已按品牌素材库的字体与配色重排 14 页，内容未改动。",
    at: "11-16 09:21",
  },
  {
    id: "m3",
    role: "user",
    text: "第 3 页留白太多了，再收一下。",
    at: "11-16 09:24",
  },
];
