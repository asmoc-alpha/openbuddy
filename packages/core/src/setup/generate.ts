import type {
  PlanIssue,
  WorkspacePlan,
} from "../types/plan";
import type { WidgetManifest } from "../types/registry";
import type { Workspace } from "../types/workspace";

import {
  compileWorkspacePlan,
  type CompileSuccess,
} from "./compile-plan";
import { parseWorkspacePlan } from "./plan-schema";
import {
  buildGenerationPrompt,
  buildRepairPrompt,
} from "./prompt";

export interface PlanModelInput {
  system: string;
  user: string;
}

export interface PlanUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface PlanModelResult {
  /** Raw structured output; validated by the generation pipeline. */
  plan: unknown;
  usage?: PlanUsage;
}

export interface PlanModel {
  generate(input: PlanModelInput): Promise<PlanModelResult>;
}

export interface GenerateWorkspaceOptions {
  description: string;
  currentWorkspace?: Workspace;
  manifests: readonly WidgetManifest[];
  schema: object;
  model: PlanModel;
  allowStubs?: boolean;
  defaultAgentModel?: string;
  defaultModelFallback?: string;
  now?: string;
  /** Agent ids supplied by the harness/connectors. */
  reservedAgentIds?: readonly string[];
  /** Number of repair attempts after the first generation. */
  maxRepairs?: number;
}

export type GenerateWorkspaceResult =
  | {
      ok: true;
      plan: WorkspacePlan;
      compile: CompileSuccess;
      attempts: number;
      usage?: PlanUsage;
    }
  | {
      ok: false;
      code: "plan-invalid";
      message: string;
      issues: PlanIssue[];
      attempts: number;
      usage?: PlanUsage;
    };

function addUsage(
  current: PlanUsage | undefined,
  next: PlanUsage | undefined,
): PlanUsage | undefined {
  if (!next) return current;
  if (!current) return { ...next };
  return {
    inputTokens: current.inputTokens + next.inputTokens,
    outputTokens: current.outputTokens + next.outputTokens,
  };
}

/**
 * Model-agnostic generation loop: prompt → plan → compile → (repair up to N).
 * The model implementation is injected so tests never call a live API.
 */
export async function generateWorkspacePlan(
  options: GenerateWorkspaceOptions,
): Promise<GenerateWorkspaceResult> {
  const prompt = buildGenerationPrompt({
    description: options.description,
    currentWorkspace: options.currentWorkspace,
    manifests: options.manifests,
  });

  const maxAttempts = Math.max(1, (options.maxRepairs ?? 2) + 1);
  let user = prompt.user;
  let issues: PlanIssue[] = [];
  let usage: PlanUsage | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = await options.model.generate({
      system: prompt.system,
      user,
    });
    usage = addUsage(usage, result.usage);

    const parsed = parseWorkspacePlan(result.plan);
    if (!parsed.ok) {
      issues = parsed.issues;
      user = buildRepairPrompt(prompt.user, result.plan, issues);
      continue;
    }

    const compiled = compileWorkspacePlan(parsed.plan, {
      base: options.currentWorkspace,
      manifests: options.manifests,
      schema: options.schema,
      allowStubs: options.allowStubs,
      defaultAgentModel: options.defaultAgentModel,
      defaultModelFallback: options.defaultModelFallback,
      now: options.now,
      reservedAgentIds: options.reservedAgentIds,
    });

    if (compiled.ok) {
      return {
        ok: true,
        plan: parsed.plan,
        compile: compiled,
        attempts: attempt,
        ...(usage ? { usage } : {}),
      };
    }

    issues = compiled.issues;
    user = buildRepairPrompt(prompt.user, result.plan, issues);
  }

  return {
    ok: false,
    code: "plan-invalid",
    message: "模型生成的 plan 未通过校验",
    issues,
    attempts: maxAttempts,
    ...(usage ? { usage } : {}),
  };
}
