import { Context } from "@cordisjs/core";

import { GeneratedWidgetsService } from "./generated";
import { InstancesService } from "./instances";
import { PathsService, type PathsConfig } from "./paths";
import { SchemaService } from "./schema";
import { TemplatesService } from "./templates";
import { ValidationService } from "./validation";
import { WorkspacesService } from "./workspaces";

export * from "./paths";
export * from "./schema";
export * from "./generated";
export * from "./validation";
export * from "./templates";
export * from "./instances";
export * from "./workspaces";

export interface CoreRuntimeConfig {
  dataRoot?: string;
  repoRoot?: string;
}

/**
 * core 的领域容器:路径、Schema、示例/模板清单、实例元数据、校验上下文、
 * 工作台服务。应用容器(@openbuddy/web 的 runtime.server)在这个集合之上
 * 再加自己的服务。所有服务 immediate 且同步可用——它们都是"打开即读盘"
 * 的轻状态,不需要异步启动。
 */
export function applyCorePlugins(ctx: Context, config: CoreRuntimeConfig = {}): void {
  ctx.plugin(PathsService, config);
  ctx.plugin(SchemaService);
  ctx.plugin(ValidationService);
  ctx.plugin(GeneratedWidgetsService);
  ctx.plugin(TemplatesService);
  ctx.plugin(InstancesService);
  ctx.plugin(WorkspacesService);
}

export function createCoreRuntime(config: CoreRuntimeConfig = {}): Context {
  const ctx = new Context();
  applyCorePlugins(ctx, config);
  return ctx;
}
