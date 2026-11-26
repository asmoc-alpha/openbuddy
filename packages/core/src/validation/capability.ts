import type { ValidationIssue } from "../types/validation";
import type { Workspace } from "../types/workspace";

import { createIssue } from "./issues";

/**
 * Kernel built-ins never require a grant. Everything else an AI generated
 * action binds to must appear in workspace.grants.
 */
export const BUILTIN_CAPABILITIES = [
  "workspace.edit",
  "view.request",
  "task.create",
  "task.assign",
  "task.cancel",
  "task.approve",
  "task.persist-dispatch",
] as const;

export interface ParsedCapability {
  raw: string;
  /** Namespace + op, without scope, e.g. "fs.write". */
  op: string;
  segments: string[];
  /** Path scope after ":", e.g. "docs/**". */
  scope?: string;
}

export function parseCapability(raw: string): ParsedCapability {
  const colon = raw.indexOf(":");
  const op = colon === -1 ? raw : raw.slice(0, colon);
  const scopeRaw = colon === -1 ? undefined : raw.slice(colon + 1);
  return {
    raw,
    op,
    segments: op.split(".").filter(Boolean),
    scope: scopeRaw && scopeRaw.length > 0 ? scopeRaw : undefined,
  };
}

function escapeRegexChar(char: string): string {
  return /[.*+?^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

/** Segment-wise wildcard match: `git.*` matches `git.diff`, `*` one segment. */
export function opMatches(grantOp: string, requestOp: string): boolean {
  const grant = parseCapability(grantOp).segments;
  const request = parseCapability(requestOp).segments;
  if (grant.length !== request.length) return false;
  return grant.every((segment, index) => {
    const requestSegment = request[index];
    return segment === "*" || segment === requestSegment;
  });
}

/** Path scope match: `*` within one segment, `**` across segments. */
export function pathMatchesScope(path: string, scope: string): boolean {
  let pattern = "^";
  for (let index = 0; index < scope.length; index += 1) {
    const char = scope[index]!;
    if (char === "*") {
      if (scope[index + 1] === "*") {
        pattern += ".*";
        index += 1;
      } else {
        pattern += "[^/]*";
      }
    } else {
      pattern += escapeRegexChar(char);
    }
  }
  pattern += "$";
  return new RegExp(pattern).test(path);
}

export function isBuiltinCapability(
  capability: string,
  builtins: readonly string[] = BUILTIN_CAPABILITIES,
): boolean {
  const op = parseCapability(capability).op;
  return builtins.some((builtin) => builtin === op);
}

/** Op-level check: does any grant cover this capability, ignoring its scope? */
export function isCapabilityGranted(
  capability: string,
  grants: readonly string[] | undefined,
  builtins: readonly string[] = BUILTIN_CAPABILITIES,
): boolean {
  if (isBuiltinCapability(capability, builtins)) return true;
  const request = parseCapability(capability);
  return (grants ?? []).some((grant) =>
    opMatches(parseCapability(grant).op, request.op),
  );
}

/** Concrete-path check against the scopes of matching grants. */
export function isPathGranted(
  path: string,
  capability: string,
  grants: readonly string[] | undefined,
  builtins: readonly string[] = BUILTIN_CAPABILITIES,
): boolean {
  if (isBuiltinCapability(capability, builtins)) return true;
  const request = parseCapability(capability);
  return (grants ?? []).some((grantRaw) => {
    const grant = parseCapability(grantRaw);
    if (!opMatches(grant.op, request.op)) return false;
    if (!grant.scope) return true;
    return pathMatchesScope(path, grant.scope);
  });
}

const PATH_PARAM_KEYS = ["path", "from", "to", "target", "source"] as const;

export function concretePathsInParams(
  params: Record<string, unknown>,
): { key: string; path: string }[] {
  const paths: { key: string; path: string }[] = [];
  for (const key of PATH_PARAM_KEYS) {
    const value = params[key];
    if (
      typeof value === "string" &&
      value.length > 0 &&
      !value.includes("{{")
    ) {
      paths.push({ key, path: value });
    }
  }
  return paths;
}

export interface CapabilityCheckOptions {
  builtinCapabilities?: readonly string[];
}

export function checkActionCapabilities(
  workspace: Workspace,
  options: CapabilityCheckOptions = {},
): ValidationIssue[] {
  const builtins = options.builtinCapabilities ?? BUILTIN_CAPABILITIES;
  const issues: ValidationIssue[] = [];

  workspace.actions.forEach((action, index) => {
    const runPath = `/actions/${index}/run`;
    const run = action.run;

    if (run.type === "call-capability") {
      if (!isCapabilityGranted(run.capability, workspace.grants, builtins)) {
        issues.push(
          createIssue(
            "missing-grant",
            `${runPath}/capability`,
            `能力 ${run.capability} 未被 grants 授予`,
            "error",
            { capability: run.capability },
          ),
        );
        return;
      }

      for (const concrete of concretePathsInParams(run.params)) {
        if (
          !isPathGranted(
            concrete.path,
            run.capability,
            workspace.grants,
            builtins,
          )
        ) {
          issues.push(
            createIssue(
              "capability-path",
              `${runPath}/params/${concrete.key}`,
              `路径 ${concrete.path} 超出 ${run.capability} 的授权范围`,
              "error",
              { capability: run.capability, path: concrete.path },
            ),
          );
        }
      }
      return;
    }

    if (run.type === "invoke-agent") {
      if (!isCapabilityGranted("agent.invoke", workspace.grants, builtins)) {
        issues.push(
          createIssue(
            "missing-grant",
            `${runPath}/agent`,
            "调用 Agent 需要 agent.invoke 授权",
            "error",
            { capability: "agent.invoke" },
          ),
        );
      }
    }
  });

  workspace.agents.forEach((agent, agentIndex) => {
    (agent.tools ?? []).forEach((tool, toolIndex) => {
      if (!isCapabilityGranted(tool, workspace.grants, builtins)) {
        issues.push(
          createIssue(
            "missing-grant",
            `/agents/${agentIndex}/tools/${toolIndex}`,
            `Agent 工具 ${tool} 未被 grants 授予`,
            "error",
            { capability: tool, agent: agent.id },
          ),
        );
      }
    });
  });

  return issues;
}
