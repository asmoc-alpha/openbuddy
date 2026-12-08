import { Context, Service } from "@cordisjs/core";
import { readdirSync } from "node:fs";

import { createWidgetRegistry, type WidgetRegistry } from "../types/registry";
import type { ValidationContext } from "../types/validation";
import type { Workspace } from "../types/workspace";
import { validateWorkspace } from "../validation/validate-workspace";
import { widgetManifests } from "../vocabulary";

/**
 * 校验上下文:第一层 schema + 合并词汇表的注册表(内置 + Agent 安装的面板)。
 * 注册表按文件戳缓存——示例/模板文件或安装的面板变了,下一次取用自动重建。
 */
export class ValidationService extends Service {
  static [Service.provide] = "validation";
  static inject = ["paths", "schema", "generatedWidgets"];

  constructor(ctx: Context) {
    super(ctx, "validation", true);
  }


  private context: ValidationContext | null = null;
  private stamp = "";

  private currentStamp(): string {
    const root = this.ctx.paths.repoRoot;
    const stamps: string[] = [];
    for (const dir of ["examples", "templates"]) {
      try {
        stamps.push(
          ...listWorkspaceFiles(`${root}/${dir}`).map(
            (name) => `${dir}/${name}`,
          ),
        );
      } catch {
        // 目录不存在就当空。
      }
    }
    stamps.push(`widgets:${this.ctx.generatedWidgets.stamp()}`);
    return stamps.join("|");
  }

  getContext(): ValidationContext {
    const stamp = this.currentStamp();
    if (!this.context || stamp !== this.stamp) {
      const manifests = [...widgetManifests, ...this.ctx.generatedWidgets.manifests()];
      const registry: WidgetRegistry = createWidgetRegistry(manifests);
      this.context = {
        schema: this.ctx.schema.workspaceSchema,
        registry,
      };
      this.stamp = stamp;
    }
    return this.context;
  }

  /** 用当前上下文校验一份工作区;校验失败的条目带 issues 返回。 */
  validate(raw: unknown): { ok: true; workspace: Workspace } | { ok: false; errors: { path?: string; message?: string }[] } {
    const result = validateWorkspace(raw, this.getContext());
    return result.ok
      ? { ok: true, workspace: result.workspace }
      : { ok: false, errors: result.errors };
  }
}

function listWorkspaceFiles(directory: string): string[] {
  try {
    return readdirSync(directory).filter((name) =>
      name.endsWith(".workspace.json"),
    );
  } catch {
    return [];
  }
}

declare module "@cordisjs/core" {
  interface Context {
    validation: ValidationService;
  }
}
