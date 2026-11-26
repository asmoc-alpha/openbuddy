import { resolveWorkspaceLayout } from "../layout/resolve";
import type { ResolveResult } from "../types/resolved";
import type { ValidationIssue } from "../types/validation";
import type {
  PlanAgent,
  PlanIssue,
  PlanNode,
  PlanPanelNode,
  PlanSplitNode,
  PlanTabsNode,
  WorkspacePlan,
} from "../types/plan";
import {
  createWidgetRegistry,
  type WidgetManifest,
} from "../types/registry";
import type {
  Action,
  Agent,
  LayoutNode,
  PanelNode,
  Settings,
  SplitNode,
  TabsNode,
  Workspace,
} from "../types/workspace";
import { validateWidgetProps } from "../validation/ajv";
import {
  BUILTIN_CAPABILITIES,
  isCapabilityGranted,
} from "../validation/capability";
import { validateWorkspace } from "../validation/validate-workspace";
import { deriveGrantsFromPanels } from "./grants";
import { assertPlanLimits } from "./plan-schema";

export interface CompilePlanOptions {
  base?: Workspace;
  manifests: readonly WidgetManifest[];
  schema: object;
  allowStubs?: boolean;
  defaultAgentModel?: string;
  defaultModelFallback?: string;
  now?: string;
  draftId?: string;
  /** Agent ids supplied by the harness/connectors; the model must not recreate them. */
  reservedAgentIds?: readonly string[];
}

export interface CompileWarning {
  path: string;
  message: string;
}

export interface CompileSuccess {
  ok: true;
  workspace: Workspace;
  resolved: ResolveResult;
  warnings: CompileWarning[];
  /** Grants not present in the base workspace; must be confirmed in config mode. */
  addedGrants: string[];
  summary: string;
}

export interface CompileFailure {
  ok: false;
  message: string;
  issues: PlanIssue[];
}

export type CompileResult = CompileSuccess | CompileFailure;

interface BuildContext {
  plan: WorkspacePlan;
  nodes: Map<string, PlanNode>;
  manifests: Map<string, WidgetManifest>;
  allowStubs: boolean;
  issues: PlanIssue[];
  warnings: CompileWarning[];
}

const TASK_ACTION_IDS = new Set([
  "assign-task",
  "cancel-task",
  "ai-customize-menu",
]);

function manifestFor(
  context: BuildContext,
  plugin: string,
): WidgetManifest | undefined {
  return context.manifests.get(plugin);
}

function validateProps(
  context: BuildContext,
  panel: PlanPanelNode,
  manifest: WidgetManifest,
  path: string,
): Record<string, unknown> | null {
  const props = panel.props ?? {};
  const result = validateWidgetProps(manifest, props);
  if (!result.valid) {
    for (const error of result.errors) {
      context.issues.push({
        path: `${path}.props${error.instancePath}`,
        message: `${error.message ?? "invalid"}`,
      });
    }
    return null;
  }
  return props;
}

function buildPanel(
  context: BuildContext,
  node: PlanPanelNode,
  path: string,
): PanelNode | null {
  const manifest = manifestFor(context, node.plugin);
  if (!manifest) {
    context.issues.push({
      path: `${path}.plugin`,
      message: `插件 ${node.plugin} 不在目录中`,
    });
    return null;
  }

  if (!manifest.implemented && !context.allowStubs) {
    context.issues.push({
      path: `${path}.plugin`,
      message: `插件 ${node.plugin} 尚未实现;需要显式允许占位插件`,
    });
    return null;
  }
  if (!manifest.implemented) {
    context.warnings.push({
      path: `${path}.plugin`,
      message: `${node.plugin} 尚未实现,将显示占位`,
    });
  }

  const props = validateProps(context, node, manifest, path);
  if (props === null) return null;

  return {
    type: "panel",
    id: node.id,
    title: node.title,
    widget: { widget: node.plugin, props },
  };
}

function buildLayout(
  context: BuildContext,
  id: string,
  path: string,
  depth: number,
  stack: Set<string>,
): LayoutNode | null {
  const node = context.nodes.get(id);
  if (!node) {
    context.issues.push({ path, message: `节点 ${id} 不存在` });
    return null;
  }
  if (depth > 4) {
    context.issues.push({ path, message: `布局深度超过 4` });
    return null;
  }
  if (stack.has(id)) {
    context.issues.push({ path, message: `布局存在环: ${id}` });
    return null;
  }

  if (node.type === "panel") {
    return buildPanel(context, node, path);
  }

  const nextStack = new Set(stack);
  nextStack.add(id);

  if (node.type === "split") {
    const children: LayoutNode[] = [];
    for (const [index, childId] of node.children.entries()) {
      const child = buildLayout(
        context,
        childId,
        `${path}.children[${index}]`,
        depth + 1,
        nextStack,
      );
      if (child) children.push(child);
    }
    if (children.length !== node.children.length) return null;
    if (children.length < 2 || children.length > 3) {
      context.issues.push({
        path: `${path}.children`,
        message: "split 需要 2–3 个子节点",
      });
      return null;
    }
    return {
      type: "split",
      direction: node.direction,
      ...(node.sizes && node.sizes.length === children.length
        ? { sizes: node.sizes }
        : {}),
      children,
    } satisfies SplitNode;
  }

  // tabs: only panel children
  const panels: PanelNode[] = [];
  for (const [index, childId] of node.children.entries()) {
    const childNode = context.nodes.get(childId);
    if (!childNode || childNode.type !== "panel") {
      context.issues.push({
        path: `${path}.children[${index}]`,
        message: `tabs 的子节点 ${childId} 必须是 panel`,
      });
      continue;
    }
    const panel = buildPanel(context, childNode, `${path}.children[${index}]`);
    if (panel) panels.push(panel);
  }
  if (panels.length !== node.children.length || panels.length === 0) {
    return null;
  }
  const active =
    node.active && panels.some((panel) => panel.id === node.active)
      ? node.active
      : panels[0]!.id;
  return { type: "tabs", active, children: panels } satisfies TabsNode;
}

function buildAction(
  id: string,
  label: string,
  capability: string,
  options: { menus: string[]; confirm?: boolean; params?: Record<string, unknown> },
): Action {
  return {
    id,
    label,
    menus: options.menus,
    ...(options.confirm ? { confirm: true } : {}),
    run: {
      type: "call-capability",
      capability,
      params: options.params ?? {},
    },
  };
}

function standardActions(hasTaskSurface: boolean): Action[] {
  const actions: Action[] = [];
  if (hasTaskSurface) {
    actions.push(
      buildAction("assign-task", "分配给…", "task.assign", {
        menus: ["context:task/*"],
        params: { mode: "pick-agent" },
      }),
      buildAction("cancel-task", "取消任务", "task.cancel", {
        menus: ["context:task/*"],
        confirm: true,
      }),
    );
  }
  actions.push(
    buildAction("ai-customize-menu", "让 AI 定制这个菜单…", "workspace.edit", {
      menus: ["context:*"],
      params: { target: "contextMenu", mode: "ai-dialog" },
    }),
  );
  return actions;
}

function openBuddyAgent(
  options: CompilePlanOptions,
  grants: Set<string>,
  baseAgent?: Agent,
): Agent {
  if (baseAgent) return structuredClone(baseAgent);
  const tools = ["workspace.edit"];
  if (
    [...grants].some((grant) =>
      isCapabilityGranted("fs.read", [grant], BUILTIN_CAPABILITIES),
    )
  ) {
    tools.push("fs.read");
  }
  return {
    id: "openbuddy",
    name: "OpenBuddy",
    model: {
      primary: options.defaultAgentModel ?? "claude-sonnet-5",
      fallback: options.defaultModelFallback ?? "glm-5",
    },
    systemPrompt:
      "你是 OpenBuddy,负责配置工作台、分派任务和解释运行结果。遵循授权范围,不替用户做权限决定。",
    tools,
    limits: { approval: "ask", maxCostPerTask: 2 },
  };
}

function compileAgents(
  context: BuildContext,
  options: CompilePlanOptions,
  grants: Set<string>,
  baseAgents: Agent[],
): Agent[] {
  const baseOpenBuddy = baseAgents.find((agent) => agent.id === "openbuddy");
  const planned: PlanAgent[] = [];
  const reserved = new Set(options.reservedAgentIds ?? ["openbuddy"]);

  for (const agent of context.plan.agents) {
    if (agent.id === "openbuddy") {
      context.warnings.push({
        path: `agents`,
        message: "模型提供的 openbuddy Agent 已被忽略",
      });
      continue;
    }
    if (reserved.has(agent.id)) {
      context.warnings.push({
        path: `agents`,
        message: `Agent ${agent.id} 由外部连接提供,已忽略模型声明`,
      });
      continue;
    }
    planned.push(agent);
  }

  const plannedIds = new Set(planned.map((agent) => agent.id));
  const preserved = baseAgents.filter(
    (agent) => agent.id !== "openbuddy" && !plannedIds.has(agent.id),
  );

  const plannedAgents = planned.map((agent, index): Agent => {
    const previous = baseAgents.find((candidate) => candidate.id === agent.id);
    const tools = agent.tools.filter((tool) =>
      isCapabilityGranted(tool, [...grants], BUILTIN_CAPABILITIES),
    );
    const dropped = agent.tools.length - tools.length;
    if (dropped > 0) {
      context.warnings.push({
        path: `agents[${index}].tools`,
        message: `${dropped} 个工具未被 grants 覆盖,已移除`,
      });
    }
    return {
      id: agent.id,
      name: agent.name,
      model: previous?.model ?? options.defaultAgentModel ?? "claude-sonnet-5",
      systemPrompt: `你是${agent.name}。${agent.purpose} 遵循工作台授权,只做被分派的任务。`,
      tools,
      ...(previous?.knowledge ? { knowledge: previous.knowledge } : {}),
      limits: { approval: "ask", maxCostPerTask: 1 },
      ...(previous?.provenance ? { provenance: previous.provenance } : {}),
    };
  });

  return [
    openBuddyAgent(options, grants, baseOpenBuddy),
    ...preserved,
    ...plannedAgents,
  ];
}

function mergeActions(
  baseActions: Action[],
  hasTaskSurface: boolean,
): Action[] {
  const generated = standardActions(hasTaskSurface);
  const generatedIds = new Set(generated.map((action) => action.id));
  const preserved = baseActions.filter(
    (action) =>
      !generatedIds.has(action.id) &&
      !TASK_ACTION_IDS.has(action.id),
  );
  return [...preserved, ...generated];
}

export function compileWorkspacePlan(
  plan: WorkspacePlan,
  options: CompilePlanOptions,
): CompileResult {
  const limits = assertPlanLimits(plan);
  if (!limits.ok) {
    return { ok: false, message: "plan 结构不合法", issues: limits.issues };
  }

  const issueList: PlanIssue[] = [];
  const warnings: CompileWarning[] = [];
  const nodes = new Map<string, PlanNode>();

  for (const [index, node] of plan.layout.nodes.entries()) {
    if (nodes.has(node.id)) {
      issueList.push({
        path: `layout.nodes[${index}].id`,
        message: `重复节点 id: ${node.id}`,
      });
    }
    nodes.set(node.id, node);
  }

  const manifests = new Map(
    options.manifests.map((manifest) => [manifest.name, manifest]),
  );
  const context: BuildContext = {
    plan,
    nodes,
    manifests,
    allowStubs: options.allowStubs ?? false,
    issues: issueList,
    warnings,
  };

  const root = buildLayout(
    context,
    plan.layout.rootId,
    "layout",
    1,
    new Set(),
  );

  const panels = plan.layout.nodes.filter(
    (node): node is PlanPanelNode => node.type === "panel",
  );
  const hasTaskSurface = panels.some(
    (panel) =>
      panel.plugin === "run-viewer" ||
      (panel.plugin === "task-board" &&
        (panel.props as { mode?: unknown } | undefined)?.mode === "tasks"),
  );

  const grantResult = deriveGrantsFromPanels(
    panels.map((panel) => ({ plugin: panel.plugin, props: panel.props })),
    options.manifests,
  );
  issueList.push(...grantResult.issues);

  if (!root || issueList.length > 0) {
    return {
      ok: false,
      message: "草稿没有通过结构校验",
      issues: issueList,
    };
  }

  const base = options.base;
  const baseGrants = new Set(base?.grants ?? []);
  const grants = new Set([...baseGrants, ...grantResult.grants]);
  const addedGrants = [...grants]
    .filter((grant) => !baseGrants.has(grant))
    .sort();
  const grantsList = [...grants].sort();

  const baseAgents = base?.agents ?? [];
  const agents = compileAgents(context, options, grants, baseAgents);
  const actions = mergeActions(base?.actions ?? [], hasTaskSurface);

  const settings: Settings = { ...(base?.settings ?? {}) };
  if (plan.theme?.accentColor) {
    settings.accentColor = plan.theme.accentColor.toLowerCase();
  }
  if (plan.theme?.density) {
    settings.density = plan.theme.density;
  }

  const now = options.now ?? new Date().toISOString();
  const workspace: Workspace = base
    ? {
        ...structuredClone(base),
        title: plan.title.trim(),
        ...(plan.description !== undefined
          ? { description: plan.description.trim() }
          : {}),
        settings,
        grants: grantsList,
        views: { root },
        actions,
        agents,
        dispatch: base.dispatch ?? [],
        workflows: base.workflows ?? [],
        knowledge: base.knowledge ?? [],
        editedBy: "ai",
        updatedAt: now,
      }
    : {
        $schema: "https://schemas.aiworkbench.dev/workspace-1.json",
        ...(options.draftId ? { id: options.draftId } : {}),
        version: "1.0.0",
        revision: 1,
        title: plan.title.trim(),
        ...(plan.description ? { description: plan.description.trim() } : {}),
        editedBy: "ai",
        updatedAt: now,
        settings,
        grants: grantsList,
        knowledge: [],
        views: { root },
        actions,
        agents,
        dispatch: [
          {
            id: "route-unmatched",
            match: { taskType: "*" },
            assign: { agents: [], mode: "single" },
          },
        ],
        workflows: [],
      };

  const registry = createWidgetRegistry(options.manifests);
  const validation = validateWorkspace(workspace, {
    schema: options.schema,
    registry,
  });
  if (!validation.ok) {
    return {
      ok: false,
      message: "编译结果未通过校验链",
      issues: validation.errors.map(issueToPlanIssue),
    };
  }

  const resolved = resolveWorkspaceLayout(validation.workspace, registry);
  const stubCount = warnings.filter((warning) =>
    warning.message.includes("尚未实现"),
  ).length;
  const summary = `已组合 ${panels.length} 个面板、${agents.length} 个 Agent${
    stubCount > 0 ? `,其中 ${stubCount} 个插件尚未实现` : ""
  }。`;

  return {
    ok: true,
    workspace: validation.workspace,
    resolved,
    warnings,
    addedGrants,
    summary,
  };
}

function issueToPlanIssue(issue: ValidationIssue): PlanIssue {
  return { path: issue.path, message: issue.message };
}

export type { PlanAgent, PlanPanelNode, PlanSplitNode, PlanTabsNode };
