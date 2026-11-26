import { z } from "zod";

import {
  PLAN_LIMITS,
  type PlanIssue,
  type PlanNode,
  type PlanLimitResult,
  type WorkspacePlan,
} from "../types/plan";

const idSchema = z
  .string()
  .min(1)
  .max(48)
  .regex(/^[a-z][a-z0-9-]*$/, "id 必须是小写 kebab-case");

const panelNodeSchema = z
  .object({
    id: idSchema,
    parentId: idSchema.optional(),
    type: z.literal("panel"),
    title: z.string().min(1).max(40),
    plugin: z.string().min(1).max(64),
    props: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const splitNodeSchema = z
  .object({
    id: idSchema,
    parentId: idSchema.optional(),
    type: z.literal("split"),
    direction: z.enum(["row", "column"]),
    sizes: z.array(z.number().min(0).max(100)).optional(),
    children: z
      .array(z.string().min(1))
      .min(2)
      .max(PLAN_LIMITS.maxSplitChildren),
  })
  .strict();

const tabsNodeSchema = z
  .object({
    id: idSchema,
    parentId: idSchema.optional(),
    type: z.literal("tabs"),
    active: z.string().min(1).optional(),
    children: z
      .array(z.string().min(1))
      .min(1)
      .max(PLAN_LIMITS.maxTabsChildren),
  })
  .strict();

export const planNodeSchema = z.discriminatedUnion("type", [
  panelNodeSchema,
  splitNodeSchema,
  tabsNodeSchema,
]);

export const planAgentSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1).max(40),
    purpose: z.string().min(1).max(PLAN_LIMITS.maxAgentPurpose),
    tools: z.array(z.string().min(1).max(64)).max(PLAN_LIMITS.maxAgentTools),
  })
  .strict();

export const workspacePlanSchema = z
  .object({
    title: z.string().min(1).max(PLAN_LIMITS.maxTitle),
    description: z.string().max(PLAN_LIMITS.maxDescription).optional(),
    layout: z
      .object({
        rootId: z.string().min(1),
        nodes: z
          .array(planNodeSchema)
          .min(1)
          .max(PLAN_LIMITS.maxNodes),
      })
      .strict(),
    agents: z.array(planAgentSchema).max(PLAN_LIMITS.maxAgents),
    theme: z
      .object({
        accentColor: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/, "主题色必须是 #rrggbb")
          .optional(),
        density: z.enum(["compact", "comfortable"]).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type WorkspacePlanSchema = z.infer<typeof workspacePlanSchema>;

export type ParsePlanResult =
  | { ok: true; plan: WorkspacePlan }
  | { ok: false; issues: PlanIssue[] };

export function parseWorkspacePlan(raw: unknown): ParsePlanResult {
  const parsed = workspacePlanSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "/",
        message: issue.message,
      })),
    };
  }

  const plan = parsed.data as WorkspacePlan;
  const limits = assertPlanLimits(plan);
  if (!limits.ok) return { ok: false, issues: limits.issues };
  return { ok: true, plan };
}

function issue(path: string, message: string): PlanIssue {
  return { path, message };
}

/**
 * Structural checks the structured-output decoder cannot express: reachability,
 * cycles, reference arity, and hard size caps. Runs after parsing.
 */
export function assertPlanLimits(plan: WorkspacePlan): PlanLimitResult {
  const issues: PlanIssue[] = [];
  const nodes = plan.layout.nodes;
  const nodeCount = nodes.length;
  const panelCount = nodes.filter((node) => node.type === "panel").length;

  if (panelCount > PLAN_LIMITS.maxPanels) {
    issues.push(
      issue("layout.nodes", `面板超过 ${PLAN_LIMITS.maxPanels} 个`),
    );
  }
  if (nodeCount > PLAN_LIMITS.maxNodes) {
    issues.push(issue("layout.nodes", `布局节点超过 ${PLAN_LIMITS.maxNodes} 个`));
  }

  const byId = new Map<string, PlanNode>();
  for (const [index, node] of nodes.entries()) {
    if (byId.has(node.id)) {
      issues.push(issue(`layout.nodes[${index}].id`, `重复节点 id: ${node.id}`));
      continue;
    }
    byId.set(node.id, node);
  }

  const root = byId.get(plan.layout.rootId);
  if (!root) {
    issues.push(issue("layout.rootId", `根节点 ${plan.layout.rootId} 不存在`));
    return { ok: false, issues };
  }

  const referenceCount = new Map<string, number>();
  for (const [index, node] of nodes.entries()) {
    if (node.type === "panel") continue;
    if (node.type === "split") {
      if (node.children.length < 2 || node.children.length > PLAN_LIMITS.maxSplitChildren) {
        issues.push(
          issue(
            `layout.nodes[${index}].children`,
            `split 需要 2–${PLAN_LIMITS.maxSplitChildren} 个子节点`,
          ),
        );
      }
      if (node.sizes && node.sizes.length !== node.children.length) {
        issues.push(
          issue(
            `layout.nodes[${index}].sizes`,
            "sizes 数量必须与 children 一致",
          ),
        );
      }
    }
    if (node.type === "tabs") {
      if (
        node.children.length < 1 ||
        node.children.length > PLAN_LIMITS.maxTabsChildren
      ) {
        issues.push(
          issue(
            `layout.nodes[${index}].children`,
            `tabs 需要 1–${PLAN_LIMITS.maxTabsChildren} 个子节点`,
          ),
        );
      }
      if (node.active && !node.children.includes(node.active)) {
        issues.push(
          issue(
            `layout.nodes[${index}].active`,
            `active ${node.active} 不在 children 中`,
          ),
        );
      }
    }

    for (const childId of node.children) {
      referenceCount.set(childId, (referenceCount.get(childId) ?? 0) + 1);
      const child = byId.get(childId);
      if (!child) {
        issues.push(
          issue(
            `layout.nodes[${index}].children`,
            `引用了不存在的节点 ${childId}`,
          ),
        );
        continue;
      }
      if (node.type === "tabs" && child.type !== "panel") {
        issues.push(
          issue(
            `layout.nodes[${index}].children`,
            `tabs 的子节点 ${childId} 必须是 panel`,
          ),
        );
      }
    }
  }

  for (const [index, node] of nodes.entries()) {
    if (node.id === plan.layout.rootId) continue;
    const count = referenceCount.get(node.id) ?? 0;
    if (count === 0) {
      issues.push(
        issue(`layout.nodes[${index}]`, `节点 ${node.id} 不可达`),
      );
    } else if (count > 1) {
      issues.push(
        issue(`layout.nodes[${index}]`, `节点 ${node.id} 被引用多次`),
      );
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  let maxDepth = 0;

  const walk = (id: string, depth: number): void => {
    maxDepth = Math.max(maxDepth, depth);
    if (visiting.has(id)) {
      issues.push(issue("layout.nodes", `布局存在环: ${id}`));
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    const node = byId.get(id);
    if (node && node.type !== "panel") {
      for (const child of node.children) {
        if (byId.has(child)) walk(child, depth + 1);
      }
    }
    visiting.delete(id);
    visited.add(id);
  };
  walk(root.id, 1);

  if (maxDepth > PLAN_LIMITS.maxDepth) {
    issues.push(
      issue(
        "layout.nodes",
        `布局深度 ${maxDepth} 超过 ${PLAN_LIMITS.maxDepth}`,
      ),
    );
  }

  const agentIds = new Set<string>();
  for (const [index, agent] of plan.agents.entries()) {
    if (agentIds.has(agent.id)) {
      issues.push(issue(`agents[${index}].id`, `重复 agent id: ${agent.id}`));
    }
    agentIds.add(agent.id);
  }

  return { ok: issues.length === 0, issues };
}
