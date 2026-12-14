import type {
  ComposeOperation,
  ResolveResult,
  ValidationIssue,
  Workspace,
  WorkspacePlan,
} from "@openbuddy/core/client";
import type { WorkspaceSnapshotPayload } from "@/lib/workspace-api.types";

export class SetupApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly issues: ValidationIssue[] = [],
    readonly grants: string[] = [],
    /** 服务端给的下一步建议(如"检查模型名")。 */
    readonly hint?: string,
  ) {
    super(message);
    this.name = "SetupApiError";
  }
}

export interface SetupCatalogPlugin {
  id: string;
  name: string;
  /** The plugin's name for people; `id` is what the data refers to. */
  displayName?: string;
  description: string;
  category: "content" | "side" | "overlay";
  implemented: boolean;
  dataDeps: string[];
  propsSchema: Record<string, unknown>;
}

export interface SetupWarning {
  path: string;
  message: string;
}

export interface GenerateSetupResult {
  workspace: Workspace;
  resolved: ResolveResult;
  summary: string;
  warnings: SetupWarning[];
  addedGrants: string[];
  plan: WorkspacePlan;
  attempts: number;
  usage?: { inputTokens: number; outputTokens: number };
  patch?: unknown[];
  changedPaths?: string[];
}

export interface ComposeSetupResult {
  workspace: Workspace;
  resolved: ResolveResult;
  summary: string;
  warnings: SetupWarning[];
  addedGrants: string[];
  patch: unknown[];
  changedPaths: string[];
}

async function parse<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // fall through
  }
  if (!response.ok) {
    const error = (body as {
      error?: {
        code?: string;
        message?: string;
        issues?: ValidationIssue[];
        grants?: string[];
        hint?: string;
      };
    } | null)?.error;
    throw new SetupApiError(
      error?.code ?? "http-error",
      error?.message ?? `请求失败(HTTP ${response.status})`,
      response.status,
      error?.issues ?? [],
      error?.grants ?? [],
      error?.hint,
    );
  }
  return body as T;
}

export async function fetchSetupCatalog(): Promise<SetupCatalogPlugin[]> {
  const response = await fetch("/api/setup/catalog", { cache: "no-store" });
  const body = await parse<{ plugins: SetupCatalogPlugin[] }>(response);
  return body.plugins;
}

export async function generateSetupWorkspace(input: {
  description: string;
  currentWorkspace?: Workspace;
  workspaceId?: string;
}): Promise<GenerateSetupResult> {
  const response = await fetch("/api/setup/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  return parse<GenerateSetupResult>(response);
}

export async function composeSetupWorkspace(input: {
  workspace: Workspace;
  operation: ComposeOperation;
}): Promise<ComposeSetupResult> {
  const response = await fetch("/api/setup/compose", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  return parse<ComposeSetupResult>(response);
}

export interface ActivateSetupResult {
  workspaceId: string;
  /** Present when an existing workspace was saved into; absent on first activation. */
  snapshot?: WorkspaceSnapshotPayload;
}

export type LayoutIntent = "layout-resize" | "layout-arrange";

export async function activateSetupWorkspace(input: {
  draft: Workspace;
  workspaceId?: string;
  confirmGrants?: boolean;
  intent?: LayoutIntent;
}): Promise<ActivateSetupResult> {
  const response = await fetch("/api/setup/activate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  return parse<ActivateSetupResult>(response);
}
