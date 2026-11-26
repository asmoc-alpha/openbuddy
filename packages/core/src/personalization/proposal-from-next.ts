import jsonPatch, { type Operation } from "fast-json-patch";

import type {
  EditSource,
  PersonalizationErrorCode,
  ProposalResult,
  WorkspaceEditProposal,
} from "../types/personalization";
import type { ValidationContext, ValidationIssue } from "../types/validation";
import type { EditorKind, Workspace } from "../types/workspace";
import { validateWorkspace } from "../validation/validate-workspace";

import { changedPathsOf, summarizePatch } from "./patch-summary";
import { checkEditPolicy } from "./policy";
import { stampProvenance } from "./stamp-provenance";

const EDITOR_KIND: Record<EditSource, EditorKind> = {
  ai: "ai",
  manual: "user",
  system: "system",
};

export interface BuildProposalInput {
  current: Workspace;
  next: Workspace;
  source: EditSource;
  /** The user's own words (AI) or a manual description. */
  intent: string;
  context: ValidationContext;
  summary?: string;
  instanceId?: string;
  proposalId?: string;
  now?: string;
  /** Allow structural layout replacement while keeping grants/approval protected. */
  structural?: boolean;
}

export function failure(
  code: PersonalizationErrorCode,
  message: string,
  issues: ValidationIssue[] = [],
): ProposalResult {
  return { ok: false, code, message, issues };
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function deterministicProposalId(
  baseRevision: number,
  source: EditSource,
  intent: string,
  patch: readonly Operation[],
): string {
  return `p-${baseRevision}-${hashString(
    JSON.stringify({ source, intent, patch }),
  )}`;
}

/**
 * The single proposal pipeline: stamp provenance, diff, enforce policy, run
 * the full validation chain, and only then return a proposal.
 */
export function buildProposalFromNext(
  input: BuildProposalInput,
): ProposalResult {
  const now = input.now ?? new Date().toISOString();
  const provenance = {
    by: EDITOR_KIND[input.source],
    at: now,
    intent: input.intent,
  };

  const stamped = stampProvenance(input.current, input.next, provenance);

  let patch: Operation[];
  try {
    patch = jsonPatch.compare(input.current, stamped);
  } catch (error) {
    return failure(
      "patch-invalid",
      `无法计算 patch:${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (patch.length === 0) {
    return failure("empty-edit", "改动与当前工作台一致,没有可应用的内容");
  }

  const policy = checkEditPolicy(patch, input.source, {
    current: input.current,
    candidate: stamped,
    allowStructuralLayout: input.structural ?? false,
  });
  if (!policy.ok) {
    return failure(
      "policy-violation",
      "编辑触碰了受保护的路径或超出规模上限",
      policy.errors,
    );
  }

  const validation = validateWorkspace(stamped, input.context);
  if (!validation.ok) {
    return failure(
      "validation-failed",
      "编辑结果未通过校验链",
      validation.errors,
    );
  }

  const proposal: WorkspaceEditProposal = {
    id:
      input.proposalId ??
      deterministicProposalId(
        input.current.revision,
        input.source,
        input.intent,
        patch,
      ),
    instanceId: input.instanceId ?? "local",
    baseRevision: input.current.revision,
    source: input.source,
    intent: input.intent,
    summary: input.summary ?? summarizePatch(patch),
    patch,
    changedPaths: changedPathsOf(patch),
    warnings: validation.warnings,
    createdAt: now,
    ...(input.structural ? { structural: true } : {}),
  };

  return { ok: true, proposal };
}

export type ProposalCheckResult =
  | { ok: true; candidate: Workspace; warnings: ValidationIssue[] }
  | {
      ok: false;
      code: PersonalizationErrorCode;
      message: string;
      issues: ValidationIssue[];
    };

/**
 * Re-run policy and the validation chain immediately before applying a cached
 * proposal. Never trust a proposal because it was validated earlier.
 */
export function checkProposalAgainstCurrent(
  current: Workspace,
  proposal: WorkspaceEditProposal,
  context: ValidationContext,
): ProposalCheckResult {
  let candidate: Workspace;
  try {
    const clone = structuredClone(current);
    candidate = jsonPatch.applyPatch(
      clone,
      proposal.patch,
      true,
      false,
    ).newDocument as Workspace;
  } catch (error) {
    return {
      ok: false,
      code: "patch-invalid",
      message: `proposal 无法应用:${error instanceof Error ? error.message : String(error)}`,
      issues: [],
    };
  }

  const policy = checkEditPolicy(proposal.patch, proposal.source, {
    current,
    candidate,
    allowStructuralLayout: proposal.structural ?? false,
  });
  if (!policy.ok) {
    return {
      ok: false,
      code: "policy-violation",
      message: "proposal 违反了编辑策略",
      issues: policy.errors,
    };
  }

  const validation = validateWorkspace(candidate, context);
  if (!validation.ok) {
    return {
      ok: false,
      code: "validation-failed",
      message: "proposal 未通过校验链",
      issues: validation.errors,
    };
  }

  return { ok: true, candidate, warnings: validation.warnings };
}
