import type { WidgetManifest } from "@openbuddy/core";

/**
 * Registered vocabulary entries without renderers in this build. Examples
 * reference them, so keeping them in the registry lets the strict rule
 * "widget name ∈ registry" hold while the renderer shows a placeholder.
 */
export const vocabularyStubs: readonly WidgetManifest[] = [
  {
    name: "file-tree",
    version: "0.1.0",
    displayName: "文件树",
    category: "side",
    description: "可展开的目录树。",
    propsSchema: {
      type: "object",
      properties: {
        root: { type: "string" },
        ignore: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: ["fs.read"],
    implemented: false,
  },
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
    name: "diff-view",
    version: "0.1.0",
    displayName: "差异视图",
    category: "content",
    description: "Git diff 视图。",
    propsSchema: {
      type: "object",
      properties: {
        source: { enum: ["git", "revision"] },
      },
      additionalProperties: false,
    },
    events: ["select", "context"],
    dataDeps: ["git.diff"],
    implemented: false,
  },
  {
    name: "terminal",
    version: "0.1.0",
    displayName: "终端",
    category: "content",
    description: "终端。",
    propsSchema: {
      type: "object",
      properties: {
        shell: { type: "string" },
      },
      additionalProperties: false,
    },
    events: ["command", "context"],
    dataDeps: ["shell.run"],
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
