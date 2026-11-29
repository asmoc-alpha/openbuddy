import type { WidgetManifest } from "@openbuddy/core";

/**
 * Registered vocabulary entries without renderers in this build. Examples
 * reference them, so keeping them in the registry lets the strict rule
 * "widget name ∈ registry" hold while the renderer shows a placeholder.
 */
export const vocabularyStubs: readonly WidgetManifest[] = [
  {
    name: "code-editor",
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
