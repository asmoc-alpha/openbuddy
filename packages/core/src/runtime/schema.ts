import { Context, Service } from "@cordisjs/core";

import { loadWorkspaceSchema } from "../node/load-schema";

/**
 * 工作区 JSON Schema:运行时唯一的真相,校验链的第一层。
 * 进程内只加载一次。
 */
export class SchemaService extends Service {
  static [Service.provide] = "schema";
  static inject = ["paths"];

  readonly workspaceSchema: object;

  constructor(ctx: Context) {
    super(ctx, "schema", true);
    this.workspaceSchema = loadWorkspaceSchema(this.ctx.paths.repoRoot);
  }
}

declare module "@cordisjs/core" {
  interface Context {
    schema: SchemaService;
  }
}
