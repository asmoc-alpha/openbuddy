import { Context, Service } from "@cordisjs/core";
import { statSync } from "node:fs";

import type { TemplateManifest } from "../personalization/templates";
import { TemplateRegistry } from "../personalization/templates";
import { validateWorkspace } from "../validation/validate-workspace";
import { loadWorkspaceExamples } from "../node/load-examples";
import { loadWorkspaceTemplates } from "../node/load-templates";

/**
 * 示例与模板清单:按仓库文件的修改时间戳缓存,文件一变自动重建。
 * (逻辑自 apps/web/templates.server 迁入:工作台实例与修订是领域逻辑,
 * 归 core;Web 层只做展示。)
 */
export class TemplatesService extends Service {
  static [Service.provide] = "templates";
  static inject = ["schema"];

  constructor(ctx: Context) {
    super(ctx, "templates", true);
  }


  private registry: TemplateRegistry | null = null;
  private stamp = "";

  private filesStamp(): string {
    const root = this.ctx.paths.repoRoot;
    const stamps: string[] = [];
    for (const loaded of [
      ...loadWorkspaceExamples(root),
      ...loadWorkspaceTemplates(root),
    ]) {
      try {
        const stats = statSync(loaded.file);
        stamps.push(`${loaded.id}:${stats.mtimeMs}:${stats.size}`);
      } catch {
        stamps.push(`${loaded.id}:missing`);
      }
    }
    return stamps.join("|");
  }

  getTemplateRegistry(): TemplateRegistry {
    const stamp = this.filesStamp();
    if (!this.registry || stamp !== this.stamp) {
      const root = this.ctx.paths.repoRoot;
      const context = this.ctx.validation.getContext();
      const manifests: TemplateManifest[] = [];
      for (const source of [
        ...loadWorkspaceExamples(root),
        ...loadWorkspaceTemplates(root),
      ]) {
        const result = validateWorkspace(source.raw, context);
        if (!result.ok) continue;
        manifests.push({
          id: source.id,
          name: result.workspace.title,
          version: result.workspace.version,
          description: result.workspace.description,
          seed: result.workspace,
        });
      }
      this.registry = new TemplateRegistry(manifests);
      this.stamp = stamp;
    }
    return this.registry;
  }
}

declare module "@cordisjs/core" {
  interface Context {
    templates: TemplatesService;
  }
}
