import { existsSync } from "node:fs";

import {
  resolveWorkspaceLayout,
  validateWorkspace,
  type ResolveResult,
  type ValidationIssue,
  type Workspace,
} from "@openbuddy/core";
import {
  FileRevisionStore,
  synthesizeInstanceMeta,
  writeInstanceMeta,
} from "@openbuddy/core/node";

import { getValidationContext, instanceDirectory } from "./templates.server";
import {
  getWorkspaceService,
  type WorkspaceSnapshotPayload,
} from "./workspace-service.server";

export type SetupFailureCode = "invalid" | "not-found" | "grants-required";

export type SetupResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      code: SetupFailureCode;
      message: string;
      errors: ValidationIssue[];
      grants?: string[];
    };

function invalid(message: string, code: SetupFailureCode = "invalid"): SetupResult<never> {
  return { ok: false, code, message, errors: [] };
}

export function previewSetupDraft(
  raw: unknown,
): SetupResult<{ workspace: Workspace; resolved: ResolveResult }> {
  const context = getValidationContext();
  const result = validateWorkspace(raw, context);
  if (!result.ok) {
    return {
      ok: false,
      code: "invalid",
      message: "配置草稿未通过校验链",
      errors: result.errors,
    };
  }
  return {
    ok: true,
    value: {
      workspace: result.workspace,
      resolved: resolveWorkspaceLayout(result.workspace, context.registry),
    },
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function nextInstanceId(): string {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(
    now.getUTCDate(),
  )}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(
    now.getUTCSeconds(),
  )}`;

  let id = `ws-${stamp}`;
  let suffix = 2;
  while (existsSync(instanceDirectory(id))) {
    id = `ws-${stamp}-${suffix}`;
    suffix += 1;
  }
  return id;
}

export interface ActivateSetupInput {
  draft: unknown;
  workspaceId?: string;
  confirmGrants?: boolean;
  /** What the user did, when it was not a save from the setup room. */
  intent?: string;
}

/** The reasons a layout is written that the API will put in the history. */
const SAVE_INTENTS: Record<string, string> = {
  "layout-resize": "拖动分隔线调整分栏",
  "layout-arrange": "拖动面板调整布局",
};

export type ActivateSetupValue = {
  workspaceId: string;
  snapshot?: WorkspaceSnapshotPayload;
};

export function activateSetupDraft(
  input: ActivateSetupInput,
): SetupResult<ActivateSetupValue> {
  const context = getValidationContext();
  const result = validateWorkspace(input.draft, context);
  if (!result.ok) {
    return {
      ok: false,
      code: "invalid",
      message: "配置草稿未通过校验链",
      errors: result.errors,
    };
  }

  if (input.workspaceId) {
    const service = getWorkspaceService(input.workspaceId);
    if (!service) {
      return invalid("工作台不存在", "not-found");
    }
    const current = service.snapshot().workspace;
    const currentGrants = new Set(current.grants ?? []);
    const newGrants = (result.workspace.grants ?? [])
      .filter((grant) => !currentGrants.has(grant))
      .sort();
    if (newGrants.length > 0 && !input.confirmGrants) {
      return {
        ok: false,
        code: "grants-required",
        message: "保存这份配置需要新增授权",
        errors: [],
        grants: newGrants,
      };
    }
    const applied = service.applyCandidate(
      result.workspace,
      input.intent ? SAVE_INTENTS[input.intent] : undefined,
    );
    if (!applied.ok) {
      return {
        ok: false,
        code: "invalid",
        message: applied.message,
        errors: applied.issues ?? [],
      };
    }
    return {
      ok: true,
      value: {
        workspaceId: input.workspaceId,
        snapshot: applied.value,
      },
    };
  }

  const workspaceId = nextInstanceId();
  const createdAt = new Date().toISOString();
  const seed: Workspace = {
    ...structuredClone(result.workspace),
    id: workspaceId,
    baseTemplate: "generated@1",
    editedBy: "system",
    updatedAt: createdAt,
  };

  const finalValidation = validateWorkspace(seed, context);
  if (!finalValidation.ok) {
    return {
      ok: false,
      code: "invalid",
      message: "实例化结果未通过校验链",
      errors: finalValidation.errors,
    };
  }

  const directory = instanceDirectory(workspaceId);
  const store = new FileRevisionStore(
    finalValidation.workspace,
    context,
    directory,
  );
  writeInstanceMeta(
    directory,
    synthesizeInstanceMeta({
      id: workspaceId,
      origin: "generated",
      createdAt,
      headRevision: store.getRevision(),
    }),
  );

  return {
    ok: true,
    value: {
      workspaceId,
      snapshot: {
        id: workspaceId,
        workspace: store.getCurrent(),
        resolved: resolveWorkspaceLayout(store.getCurrent(), context.registry),
        revision: store.getRevision(),
        history: store.list(),
        template: null,
      },
    },
  };
}
