import {
  composeWorkspace,
  deriveGrantsFromPanels,
  diffWorkspace,
  resolveWorkspaceLayout,
  validateWorkspace,
  walkPanels,
  DROP_ZONES,
  type ComposeOperation,
  type DropZone,
  type ResolveResult,
  type ValidationIssue,
  type Workspace,
} from "@openbuddy/core";
import {
  generateWorkspacePlan,
  type CompileWarning,
  type PlanUsage,
  type WorkspacePlan,
} from "@openbuddy/core/setup";
import { widgetManifests } from "@openbuddy/widgets/manifests";

import { ClaudePlanModel } from "./ai/plan-model.server";
import { releaseAiSlot, tryAcquireAiSlot } from "./ai/guard.server";
import { HARNESS_AGENT_IDS } from "./harness.server";
import { generatedWidgetManifests } from "./widgets/generated.server";
import { dataRoot, getValidationContext } from "./templates.server";
import { getWorkspaceService } from "./workspace-service.server";

export class SetupRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: ValidationIssue[] = [],
  ) {
    super(message);
    this.name = "SetupRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseOptionalWorkspace(
  value: unknown,
): Workspace | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new SetupRequestError(400, "invalid-request", "workspace 必须是对象");
  }
  const context = getValidationContext();
  const result = validateWorkspace(value, context);
  if (!result.ok) {
    throw new SetupRequestError(
      400,
      "invalid-workspace",
      "当前工作台未通过校验",
      result.errors,
    );
  }
  return result.workspace;
}

export interface GenerateSetupResponse {
  workspace: Workspace;
  resolved: ResolveResult;
  summary: string;
  warnings: CompileWarning[];
  addedGrants: string[];
  plan: WorkspacePlan;
  attempts: number;
  usage?: PlanUsage;
  patch?: unknown[];
  changedPaths?: string[];
}

export async function generateSetupWorkspace(
  body: unknown,
): Promise<GenerateSetupResponse> {
  if (!isRecord(body)) {
    throw new SetupRequestError(400, "invalid-request", "请求体必须是对象");
  }
  const description = body.description;
  if (typeof description !== "string" || description.trim().length === 0) {
    throw new SetupRequestError(400, "invalid-request", "description 不能为空");
  }
  if (description.length > 2000) {
    throw new SetupRequestError(400, "invalid-request", "description 最长 2000 字符");
  }

  const clientWorkspace = parseOptionalWorkspace(body.currentWorkspace);
  const workspaceId =
    typeof body.workspaceId === "string" ? body.workspaceId : undefined;

  let serverWorkspace: Workspace | undefined;
  if (workspaceId) {
    const service = getWorkspaceService(workspaceId);
    if (!service) {
      throw new SetupRequestError(404, "not-found", "工作台不存在");
    }
    serverWorkspace = service.snapshot().workspace;
    if (
      clientWorkspace?.id &&
      clientWorkspace.id !== workspaceId
    ) {
      throw new SetupRequestError(
        400,
        "invalid-request",
        "workspace.id 与 workspaceId 不一致",
      );
    }
  }

  const base = clientWorkspace ?? serverWorkspace;
  const context = getValidationContext();

  tryAcquireAiSlot();
  try {
    const result = await generateWorkspacePlan({
      description,
      currentWorkspace: base,
      manifests: widgetManifests,
      schema: context.schema,
      model: new ClaudePlanModel(),
      allowStubs: true,
      defaultAgentModel: "claude-sonnet-5",
      defaultModelFallback: "glm-5",
      reservedAgentIds: HARNESS_AGENT_IDS,
      maxRepairs: 2,
    });

    if (!result.ok) {
      throw new SetupRequestError(
        422,
        "plan-invalid",
        "模型生成的工作台未通过校验",
        result.issues.map((issue) => ({
          code: "plan-invalid",
          path: issue.path,
          message: issue.message,
          severity: "error" as const,
        })),
      );
    }

    const diff = base
      ? diffWorkspace(base, result.compile.workspace)
      : undefined;

    return {
      workspace: result.compile.workspace,
      resolved: result.compile.resolved,
      summary: result.compile.summary,
      warnings: result.compile.warnings.filter(
        (warning) =>
          !warning.message.includes("已被忽略") &&
          !warning.message.includes("已忽略模型声明"),
      ),
      addedGrants: result.compile.addedGrants,
      plan: result.plan,
      attempts: result.attempts,
      ...(result.usage ? { usage: result.usage } : {}),
      ...(diff ? { patch: diff.patch, changedPaths: diff.changedPaths } : {}),
    };
  } finally {
    releaseAiSlot();
  }
}

export function setupCatalog() {
  return {
    plugins: [
      ...widgetManifests,
      // Agent-installed widgets are part of the vocabulary the generator and
      // the picker can assemble with.
      ...generatedWidgetManifests(dataRoot()),
    ]
      .sort(
        (left, right) =>
          Number(right.implemented) - Number(left.implemented) ||
          left.name.localeCompare(right.name),
      )
      .map((manifest) => ({
        id: manifest.name,
        name: manifest.name,
        displayName: manifest.displayName ?? manifest.name,
        description: manifest.description ?? "",
        category: manifest.category,
        implemented: manifest.implemented,
        dataDeps: manifest.dataDeps,
        propsSchema: manifest.propsSchema,
      })),
  };
}

function parseComposeOperation(value: unknown): ComposeOperation {
  if (!isRecord(value)) {
    throw new SetupRequestError(400, "invalid-request", "operation 必须是对象");
  }
  if (value.type === "add") {
    if (typeof value.plugin !== "string") {
      throw new SetupRequestError(400, "invalid-request", "add 需要 plugin");
    }
    return {
      type: "add",
      plugin: value.plugin,
      ...(isRecord(value.props) ? { props: value.props } : {}),
      ...(typeof value.title === "string" ? { title: value.title } : {}),
      ...(typeof value.targetPanelId === "string"
        ? { targetPanelId: value.targetPanelId }
        : {}),
    };
  }
  if (value.type === "remove") {
    if (typeof value.panelId !== "string") {
      throw new SetupRequestError(400, "invalid-request", "remove 需要 panelId");
    }
    return { type: "remove", panelId: value.panelId };
  }
  if (value.type === "replace") {
    if (
      typeof value.panelId !== "string" ||
      typeof value.plugin !== "string"
    ) {
      throw new SetupRequestError(
        400,
        "invalid-request",
        "replace 需要 panelId 与 plugin",
      );
    }
    return {
      type: "replace",
      panelId: value.panelId,
      plugin: value.plugin,
      ...(isRecord(value.props) ? { props: value.props } : {}),
      ...(typeof value.title === "string" ? { title: value.title } : {}),
    };
  }
  if (value.type === "configure") {
    if (
      typeof value.panelId !== "string" ||
      !isRecord(value.props)
    ) {
      throw new SetupRequestError(
        400,
        "invalid-request",
        "configure 需要 panelId 与 props 对象",
      );
    }
    return {
      type: "configure",
      panelId: value.panelId,
      props: value.props,
    };
  }
  if (value.type === "arrange") {
    if (
      typeof value.panelId !== "string" ||
      typeof value.targetId !== "string" ||
      !DROP_ZONES.includes(value.zone as DropZone)
    ) {
      throw new SetupRequestError(
        400,
        "invalid-request",
        "arrange 需要 panelId、targetId 与合法的 zone",
      );
    }
    return {
      type: "arrange",
      panelId: value.panelId,
      targetId: value.targetId,
      zone: value.zone as DropZone,
    };
  }
  if (value.type === "resize") {
    if (
      typeof value.path !== "string" ||
      !Array.isArray(value.sizes) ||
      value.sizes.some((size) => typeof size !== "number" || !Number.isFinite(size))
    ) {
      throw new SetupRequestError(
        400,
        "invalid-request",
        "resize 需要 path 与数值数组 sizes",
      );
    }
    return {
      type: "resize",
      path: value.path,
      sizes: value.sizes as number[],
    };
  }
  throw new SetupRequestError(400, "invalid-request", "未知 operation.type");
}

export interface ComposeSetupResponse {
  workspace: Workspace;
  resolved: ResolveResult;
  summary: string;
  warnings: CompileWarning[];
  addedGrants: string[];
  patch: unknown[];
  changedPaths: string[];
}

export function composeSetupWorkspace(body: unknown): ComposeSetupResponse {
  if (!isRecord(body) || !isRecord(body.workspace)) {
    throw new SetupRequestError(400, "invalid-request", "缺少 workspace");
  }
  const context = getValidationContext();
  const current = validateWorkspace(body.workspace, context);
  if (!current.ok) {
    throw new SetupRequestError(
      400,
      "invalid-workspace",
      "当前工作台未通过校验",
      current.errors,
    );
  }

  const operation = parseComposeOperation(body.operation);
  // A panel added without a name reads its plugin's Chinese name, not the id.
  if (
    (operation.type === "add" || operation.type === "replace") &&
    !operation.title
  ) {
    const manifest = [...widgetManifests, ...generatedWidgetManifests(dataRoot())].find(
      (candidate) => candidate.name === operation.plugin,
    );
    if (manifest?.displayName) operation.title = manifest.displayName;
  }
  const composed = composeWorkspace(current.workspace, operation);
  if (!composed.ok) {
    throw new SetupRequestError(400, "compose-failed", composed.message);
  }

  const next = composed.workspace;
  const baseGrants = new Set(next.grants ?? []);
  const panels = walkPanels(next.views.root).map((visit) => ({
    plugin: visit.panel.widget.widget,
    props: visit.panel.widget.props,
  }));
  const derived = deriveGrantsFromPanels(panels, widgetManifests);
  if (derived.issues.length > 0) {
    throw new SetupRequestError(
      400,
      "compose-failed",
      derived.issues.map((issue) => issue.message).join("; "),
    );
  }
  const grants = new Set([...baseGrants, ...derived.grants]);
  next.grants = [...grants].sort();
  const addedGrants = [...grants]
    .filter((grant) => !baseGrants.has(grant))
    .sort();

  const warnings: CompileWarning[] = [];
  for (const visit of walkPanels(next.views.root)) {
    const manifest = widgetManifests.find(
      (candidate) => candidate.name === visit.panel.widget.widget,
    );
    if (manifest && !manifest.implemented) {
      warnings.push({
        path: visit.path,
        message: `${manifest.name} 尚未实现,将显示占位`,
      });
    }
  }

  const validation = validateWorkspace(next, context);
  if (!validation.ok) {
    throw new SetupRequestError(
      422,
      "validation-failed",
      "组合结果未通过校验",
      validation.errors,
    );
  }

  const resolved = resolveWorkspaceLayout(validation.workspace, context.registry);
  const diff = diffWorkspace(current.workspace, validation.workspace);

  return {
    workspace: validation.workspace,
    resolved,
    summary: diff.summary,
    warnings,
    addedGrants,
    patch: diff.patch,
    changedPaths: diff.changedPaths,
  };
}
