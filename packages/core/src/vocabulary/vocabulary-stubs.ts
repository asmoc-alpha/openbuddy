import type { WidgetManifest } from "@openbuddy/core";

/**
 * Registered vocabulary entries without renderers in this build. Examples
 * reference them, so keeping them in the registry lets the strict rule
 * "widget name ∈ registry" hold while the renderer shows a placeholder.
 */
export const vocabularyStubs: readonly WidgetManifest[] = [
  {
    name: "code-editor",
    protocolVersion: "1.0",
    kind: "editor",
    whenToUse: ["需要直接查看与编辑代码文件的工作台"],
    keywords: ["code", "editor", "ide", "write"],
    examples: [{ title: "代码编辑器", props: { formatOnSave: true } }],
    version: "0.1.0",
    displayName: "代码编辑器",
    category: "content",
    description: "代码编辑器。",
    propsSchema: {
      type: "object",
      properties: {
        formatOnSave: { type: "boolean" },
      },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: ["fs.read", "fs.write"],
    implemented: false,
  },
  {
    name: "video-preview",
    protocolVersion: "1.0",
    kind: "viewer",
    whenToUse: ["视频工作台需要预览素材与成片时"],
    keywords: ["video", "preview", "player", "media"],
    examples: [{ title: "视频预览", props: { deck: "player" } }],
    version: "0.1.0",
    displayName: "视频预览",
    category: "content",
    description: "视频预览。",
    propsSchema: {
      type: "object",
      properties: {
        deck: { enum: ["timeline", "player"] },
      },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: ["ffmpeg.run"],
    implemented: false,
  },
  {
    name: "timeline",
    protocolVersion: "1.0",
    kind: "viewer",
    whenToUse: ["视频剪辑需要编排片段顺序与轨道时"],
    keywords: ["timeline", "edit", "video", "track"],
    examples: [{ title: "剪辑时间轴", props: {} }],
    version: "0.1.0",
    displayName: "时间轴",
    category: "content",
    description: "时间轴。",
    propsSchema: {
      type: "object",
      properties: {
        trackSource: { type: "string" },
      },
      additionalProperties: false,
    },
    events: ["select", "context", "command"],
    dataDeps: ["ffmpeg.run"],
    implemented: false,
  },
];
