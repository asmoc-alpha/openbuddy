import { existsSync, renameSync } from "node:fs";
import path from "node:path";

import {
  instantiateTemplate,
  type TemplateManifest,
} from "../personalization/templates";
import { mockWorkspaceEditor } from "../personalization/mock-editor";
import { buildManualProposal } from "../personalization/settings-editor";
import { checkProposalAgainstCurrent } from "../personalization/proposal-from-next";
import { resolveWorkspaceLayout } from "../layout/resolve";
import { validateWorkspace } from "../validation/validate-workspace";
import type { PersonalizationErrorCode } from "../types/personalization";
import type { WorkspaceEditProposal } from "../types/personalization";
import type { ResolveResult } from "../types/resolved";
import type { SnapshotMeta } from "../types/revision";
import type { ValidationContext, ValidationIssue } from "../types/validation";
import type { Workspace } from "../types/workspace";
import type { ManualSettings } from "../personalization/settings-editor";
import { INSTANCE_ID_PATTERN } from "./instance-meta";
import {
  FileRevisionStore,
  WorkspaceInstanceError,
} from "./file-revision-store";
import {
  readInstanceMeta,
  synthesizeInstanceMeta,
  writeInstanceMeta,
  type WorkspaceInstanceMeta,
} from "./instance-meta";
import { ProposalCache } from "./proposal-cache";

/**
 * 工作台实例与修订存储:领域逻辑,归 core(自 apps/web 迁入)。
 * 一个实例一份目录(HEAD + rev-*.json + history.json + instance.json),
 * 服务实例由容器(`@openbuddy/core/runtime` 的 workspaces 服务)持有。
 */

export type WorkspaceServiceErrorCode =
  | PersonalizationErrorCode
  | "proposal-not-found"
  | "stale-base"
  | "rollback-not-found"
  | "not-found"
  | "invalid-request"
  | "corrupt-state";

export type ServiceResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      code: WorkspaceServiceErrorCode;
      message: string;
      issues?: ValidationIssue[];
      currentRevision?: number;
    };

export interface WorkspaceSnapshotPayload {
  id: string;
  workspace: Workspace;
  resolved: ResolveResult;
  revision: number;
  history: SnapshotMeta[];
  template: { id: string; name: string; version: string } | null;
}

function fail<T>(
  code: WorkspaceServiceErrorCode,
  message: string,
  extra: { issues?: ValidationIssue[]; currentRevision?: number } = {},
): ServiceResult<T> {
  return { ok: false, code, message, ...extra };
}

export class WorkspaceService {
  private constructor(
    readonly id: string,
    // Replaced whole when an untouched instance takes up a newer template.
    private store: FileRevisionStore,
    private readonly context: ValidationContext,
    private readonly directory: string,
    private meta: WorkspaceInstanceMeta,
    // The template the instance came from, kept up to date with the registry.
    private template: TemplateManifest | null,
    private readonly proposals: ProposalCache,
  ) {}

  static open(
    id: string,
    template: TemplateManifest,
    context: ValidationContext,
    directory: string,
    proposals: ProposalCache,
  ): WorkspaceService {
    const now = new Date().toISOString();

    if (!existsSync(path.join(directory, "HEAD"))) {
      const instantiated = instantiateTemplate(template, id, now);
      const validation = validateWorkspace(instantiated.workspace, context);
      if (!validation.ok) {
        throw new WorkspaceInstanceError(
          "corrupt-state",
          "模板实例化结果未通过校验",
        );
      }
      const store = new FileRevisionStore(validation.workspace, context, directory);
      const meta = synthesizeInstanceMeta({
        id,
        templateId: template.id,
        templateVersion: template.version,
        createdAt: now,
        headRevision: store.getRevision(),
      });
      writeInstanceMeta(directory, meta);
      return new WorkspaceService(id, store, context, directory, meta, template, proposals);
    }

    let store: FileRevisionStore;
    try {
      store = FileRevisionStore.open(template.seed, context, directory);
      const validation = validateWorkspace(store.getCurrent(), context);
      if (!validation.ok) {
        throw new WorkspaceInstanceError(
          "corrupt-state",
          "实例当前快照未通过校验",
        );
      }
    } catch (error) {
      if (!(error instanceof WorkspaceInstanceError)) throw error;
      const quarantine = `${directory}.corrupt-${Date.now()}`;
      renameSync(directory, quarantine);
      return WorkspaceService.open(id, template, context, directory, proposals);
    }

    let meta = readInstanceMeta(directory);
    if (!meta) {
      const first = store.list()[0];
      meta = synthesizeInstanceMeta({
        id,
        templateId: template.id,
        templateVersion: template.version,
        createdAt: first?.at ?? now,
        headRevision: store.getRevision(),
      });
      writeInstanceMeta(directory, meta);
    } else if (meta.headRevision !== store.getRevision()) {
      meta = { ...meta, headRevision: store.getRevision() };
      writeInstanceMeta(directory, meta);
    }

    return new WorkspaceService(id, store, context, directory, meta, template, proposals);
  }

  /** Opens a generated instance that has no source template. */
  static openGenerated(
    id: string,
    context: ValidationContext,
    directory: string,
    proposals: ProposalCache,
  ): WorkspaceService | null {
    if (!existsSync(path.join(directory, "HEAD"))) return null;
    const meta = readInstanceMeta(directory);
    if (!meta || meta.origin !== "generated") return null;

    try {
      const store = FileRevisionStore.openExisting(context, directory);
      const validation = validateWorkspace(store.getCurrent(), context);
      if (!validation.ok) {
        throw new WorkspaceInstanceError(
          "corrupt-state",
          "生成实例当前快照未通过校验",
        );
      }
      return new WorkspaceService(id, store, context, directory, meta, null, proposals);
    } catch {
      return null;
    }
  }

  /** Takes the template as it is now, for an instance opened earlier. */
  useTemplate(template: TemplateManifest | null): void {
    this.template = template;
  }

  snapshot(): WorkspaceSnapshotPayload {
    this.followTemplate();
    const workspace = this.store.getCurrent();
    return {
      id: this.id,
      workspace,
      resolved: resolveWorkspaceLayout(workspace, this.context.registry),
      revision: workspace.revision,
      history: this.store.list(),
      template: this.template
        ? {
            id: this.template.id,
            name: this.template.name,
            version: this.template.version,
          }
        : null,
    };
  }

  proposeIntent(intent: string): ServiceResult<WorkspaceEditProposal> {
    const result = mockWorkspaceEditor.propose({
      current: this.store.getCurrent(),
      intent,
      context: this.context,
      instanceId: this.id,
      now: new Date().toISOString(),
    });
    if (!result.ok) {
      return fail(result.code, result.message, { issues: result.issues });
    }
    this.proposals.cache(this.id, result.proposal);
    return { ok: true, value: result.proposal };
  }

  proposeSettings(
    settings: ManualSettings,
  ): ServiceResult<WorkspaceEditProposal> {
    const result = buildManualProposal({
      current: this.store.getCurrent(),
      settings,
      context: this.context,
      instanceId: this.id,
      now: new Date().toISOString(),
    });
    if (!result.ok) {
      return fail(result.code, result.message, { issues: result.issues });
    }
    this.proposals.cache(this.id, result.proposal);
    return { ok: true, value: result.proposal };
  }

  apply(proposalId: string): ServiceResult<WorkspaceSnapshotPayload> {
    const cached = this.proposals.get(proposalId);
    if (!cached || cached.instanceId !== this.id) {
      return fail(
        "proposal-not-found",
        "提案已过期或不存在,请重新生成",
      );
    }

    const current = this.store.getCurrent();
    if (cached.proposal.baseRevision !== current.revision) {
      return fail("stale-base", "工作台已被修改,请重新生成提案", {
        currentRevision: current.revision,
      });
    }

    const checked = checkProposalAgainstCurrent(
      current,
      cached.proposal,
      this.context,
    );
    if (!checked.ok) {
      return fail(checked.code, checked.message, { issues: checked.issues });
    }

    const result = this.store.apply({
      patch: cached.proposal.patch,
      by: cached.proposal.source === "ai" ? "ai" : "user",
      intent: cached.proposal.intent,
    });
    if (!result.ok) {
      return fail("validation-failed", "应用失败,工作台保持原样", {
        issues: result.errors,
      });
    }

    // Keep sibling proposals so other tabs receive a 409 stale-base with the
    // current revision instead of a confusing 404.
    this.proposals.delete(proposalId);
    this.updateHead();
    return { ok: true, value: this.snapshot() };
  }

  /** Applies a user-confirmed setup/config draft as a new revision. */
  applyCandidate(
    candidate: Workspace,
    intent = "配置室保存",
  ): ServiceResult<WorkspaceSnapshotPayload> {
    if (candidate.id && candidate.id !== this.id) {
      return fail("invalid-request", "工作台 id 不一致");
    }
    const result = this.store.apply({
      next: { ...candidate, id: this.id },
      by: "user",
      intent,
    });
    if (!result.ok) {
      return fail("validation-failed", "保存失败,工作台保持原样", {
        issues: result.errors,
      });
    }
    this.proposals.clearInstance(this.id);
    this.updateHead();
    return { ok: true, value: this.snapshot() };
  }

  rollback(revision: number): ServiceResult<WorkspaceSnapshotPayload> {
    if (!this.store.list().some((snapshot) => snapshot.revision === revision)) {
      return fail("rollback-not-found", `revision ${revision} 不存在`);
    }
    this.store.rollbackTo(revision);
    this.proposals.clearInstance(this.id);
    this.updateHead();
    return { ok: true, value: this.snapshot() };
  }

  reset(): ServiceResult<WorkspaceSnapshotPayload> {
    this.store.resetToBaseTemplate();
    this.proposals.clearInstance(this.id);
    this.updateHead();
    return { ok: true, value: this.snapshot() };
  }

  /**
   * An instance nobody has edited yet follows its template: a fix in the
   * template reaches the desks that were never touched. The moment a person
   * or an agent writes a revision, the instance is theirs and stops following.
   */
  private followTemplate(): void {
    if (!this.template || !isUntouched(this.store)) return;
    const current = this.store.getCurrent();
    if (!differsFromTemplate(current, this.template, this.id)) return;
    const fresh = instantiateTemplate(
      this.template,
      this.id,
      current.updatedAt ?? new Date().toISOString(),
    ).workspace;
    const validation = validateWorkspace(fresh, this.context);
    if (!validation.ok) return;
    this.store = new FileRevisionStore(
      validation.workspace,
      this.context,
      this.directory,
    );
    this.updateHead();
  }

  private updateHead(): void {
    const revision = this.store.getRevision();
    if (this.meta.headRevision === revision) return;
    this.meta = { ...this.meta, headRevision: revision };
    // The home mark can flip while this service sits cached in memory
    // (setInstanceHome writes the file directly); never write a stale copy
    // of it back over what is on disk.
    const onDisk = readInstanceMeta(this.directory);
    if (onDisk) this.meta.home = onDisk.home;
    writeInstanceMeta(this.directory, this.meta);
  }
}

/** Only the first, system-written revision: nobody has changed anything here. */
function isUntouched(store: FileRevisionStore): boolean {
  const history = store.list();
  return history.length === 1 && history[0]?.by === "system";
}

/** Everything but the bookkeeping fields every write touches. */
function contentOf(workspace: Workspace): string {
  return JSON.stringify({ ...workspace, revision: 0, updatedAt: "" });
}

function differsFromTemplate(
  current: Workspace,
  template: TemplateManifest,
  instanceId: string,
): boolean {
  const fresh = instantiateTemplate(template, instanceId, current.updatedAt ?? "");
  return contentOf(current) !== contentOf(fresh.workspace);
}
