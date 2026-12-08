import type { WidgetManifest } from "@openbuddy/core";

/** The file library as a directory tree, from the same data the list reads. */
export const fileTreeManifest: WidgetManifest = {
  name: "file-tree",
  version: "0.2.0",
  displayName: "文件树",
  protocolVersion: "1.0",
  kind: "viewer",
  role: "content",
  whenToUse: [
    "侧栏需要一个可展开的目录树,按层级浏览文件库",
    "库里有嵌套目录,平铺列表不够用时",
  ],
  keywords: ["file", "tree", "directory", "folder", "hierarchy"],
  examples: [
    { title: "仓库目录树", props: { root: "repos/main", ignore: ["node_modules", "dist"] } },
  ],

  category: "side",
  description: "可展开的目录树:目录折叠,文件带类型与时间。",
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
  implemented: true,
};
