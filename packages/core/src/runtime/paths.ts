import { Context, Service } from "@cordisjs/core";
import path from "node:path";

import { findRepoRoot } from "../node/repo-root";

export interface PathsConfig {
  dataRoot?: string;
  repoRoot?: string;
}

/**
 * 平台所有落盘位置的根:仓库本体(含 schema/examples/templates)与
 * 数据目录(workspaces/tasks/widgets/buddy/trash)。整个容器里只有这里
 * 知道路径怎么算,其他服务一律注入本服务。
 */
export class PathsService extends Service<PathsConfig | undefined> {
  static [Service.provide] = "paths";
  static [Service.immediate] = true;

  readonly repoRoot: string;
  readonly dataRoot: string;

  constructor(ctx: Context, config?: PathsConfig) {
    super(ctx, 'paths', true);
    this.repoRoot = config?.repoRoot ?? findRepoRoot();
    this.dataRoot =
      config?.dataRoot ??
      process.env.OPENBUDDY_DATA_DIR ??
      path.join(this.repoRoot, ".openbuddy");
  }

  instanceDirectory(instanceId: string): string {
    return path.join(this.dataRoot, "workspaces", instanceId);
  }

  tasksDirectory(): string {
    return path.join(this.dataRoot, "tasks");
  }

  widgetsDirectory(): string {
    return path.join(this.dataRoot, "widgets");
  }

  buddyDirectory(): string {
    return path.join(this.dataRoot, "buddy");
  }

  trashDirectory(): string {
    return path.join(this.dataRoot, "trash");
  }
}

declare module "@cordisjs/core" {
  interface Context {
    paths: PathsService;
  }
}
