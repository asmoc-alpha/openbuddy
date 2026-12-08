import { Context, Service } from "@cordisjs/core";

import { ProposalCache } from "../node/proposal-cache";
import { INSTANCE_ID_PATTERN } from "../node/instance-meta";
import {
  WorkspaceService,
} from "../node/workspace-service";

/**
 * 工作台服务的中枢:每个实例一个 WorkspaceService(修订存储、提案缓存),
 * 容器持有它们的生命周期——旧实现挂在 globalThis 上,现在归容器。
 */
export class WorkspacesService extends Service {
  static [Service.provide] = "workspaces";
  static inject = ["paths", "schema", "validation", "templates"];

  constructor(ctx: Context) {
    super(ctx, "workspaces", true);
  }


  private readonly services = new Map<string, WorkspaceService>();
  private readonly proposals = new ProposalCache();

  get(id: string): WorkspaceService | null {
    if (!INSTANCE_ID_PATTERN.test(id)) return null;
    const directory = this.ctx.paths.instanceDirectory(id);
    const registry = this.ctx.templates.getTemplateRegistry();
    let template = registry.get(id);
    const meta = this.ctx.instances.readMeta(directory);

    if (!template) {
      if (!meta) return null;
      // 生成的实例没有模板谱系;模板副本从 instance.json 里找回来源。
      if (meta.origin === "generated" || !meta.templateId) {
        const generated = WorkspaceService.openGenerated(
          id,
          this.ctx.validation.getContext(),
          directory,
          this.proposals,
        );
        if (!generated) return null;
        this.services.set(id, generated);
        return generated;
      }
      template = registry.get(meta.templateId);
      if (!template) return null;
    }

    const existing = this.services.get(id);
    if (existing instanceof WorkspaceService) {
      existing.useTemplate(template);
      return existing;
    }
    // 旧模块副本(服务端代码重载后)直接换新:一切都在磁盘上。
    if (existing) this.services.delete(id);

    const service = WorkspaceService.open(
      id,
      template,
      this.ctx.validation.getContext(),
      directory,
      this.proposals,
    );
    this.services.set(id, service);
    return service;
  }

  /** 删除工作台时清掉缓存里的服务实例(磁盘由调用方处理)。 */
  release(id: string): void {
    this.services.delete(id);
    this.proposals.clearInstance(id);
  }
}

export type {
  ServiceResult,
  WorkspaceServiceErrorCode,
  WorkspaceSnapshotPayload,
} from "../node/workspace-service";
export { WorkspaceService } from "../node/workspace-service";

declare module "@cordisjs/core" {
  interface Context {
    workspaces: WorkspacesService;
  }
}
