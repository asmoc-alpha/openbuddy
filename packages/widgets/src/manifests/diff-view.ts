import type { WidgetManifest } from "@openbuddy/core";

/**
 * The file diffs a run produced. They arrive through the run record, so the
 * panel works wherever tasks run — real ones in a live workbench.
 */
export const diffViewManifest: WidgetManifest = {
  name: "diff-view",
  version: "0.2.0",
  displayName: "差异视图",
  category: "content",
  description: "当前任务运行产出的文件差异,按文件分块、按行着色。",
  propsSchema: {
    type: "object",
    properties: {
      source: { enum: ["git", "revision"] },
    },
    additionalProperties: false,
  },
  events: ["select", "context"],
  dataDeps: [],
  dataSources: ["task.run"],
  implemented: true,
};
