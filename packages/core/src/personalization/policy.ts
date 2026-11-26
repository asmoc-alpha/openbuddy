import type { Operation } from "fast-json-patch";

import type {
  EditPolicyResult,
  EditSource,
} from "../types/personalization";
import type { Workspace } from "../types/workspace";
import { createIssue } from "../validation/issues";

export const MAX_PATCH_OPERATIONS = 200;
export const MAX_PATCH_BYTES = 100 * 1024;

/** Fields the editing pipeline owns; proposals must not touch them. */
const PROTECTED_PATHS = [
  "/grants",
  "/revision",
  "/updatedAt",
  "/editedBy",
  "/id",
  "/baseTemplate",
  "/version",
  "/$schema",
] as const;

/** AI must not rewrite whole collections: it would silently drop provenance. */
const AI_FORBIDDEN_COLLECTION_ROOTS = [
  "/actions",
  "/agents",
  "/dispatch",
  "/workflows",
  "/knowledge",
  "/views",
  "/views/root",
] as const;

const ELEMENT_APPROVAL_PATH = /^\/agents\/\d+\/limits(\/approval)?$/;
const ELEMENT_ROOT_PATH =
  /^\/(actions|agents|dispatch|workflows|knowledge)\/\d+$/;

function isElementProtected(path: string): boolean {
  if (path === "" || path === "/") return true;
  return PROTECTED_PATHS.some(
    (protectedPath) =>
      path === protectedPath || path.startsWith(`${protectedPath}/`),
  );
}

function isCollectionReplace(
  op: Operation,
  allowStructuralLayout: boolean,
): boolean {
  if (op.op !== "replace") return false;
  const roots = allowStructuralLayout
    ? AI_FORBIDDEN_COLLECTION_ROOTS.filter(
        (root) => root !== "/views" && root !== "/views/root",
      )
    : AI_FORBIDDEN_COLLECTION_ROOTS;
  return roots.some((root) => op.path === root) || ELEMENT_ROOT_PATH.test(op.path);
}

function agentApprovalOf(agent: Workspace["agents"][number]): string {
  return agent.limits?.approval ?? "ask";
}

/**
 * AI may not loosen approval on new or existing agents. We compare current vs
 * candidate so untouched pre-existing `auto` agents (deck-writer, reviewer…)
 * do not block unrelated edits.
 */
function findApprovalEscalations(
  current: Workspace | undefined,
  candidate: Workspace | undefined,
) {
  if (!candidate || !current) return [];
  const currentById = new Map(current.agents.map((agent) => [agent.id, agent]));
  const offences: string[] = [];
  for (const agent of candidate.agents) {
    const previous = currentById.get(agent.id);
    if (agentApprovalOf(agent) !== "auto") continue;
    if (!previous || agentApprovalOf(previous) !== "auto") {
      offences.push(agent.id);
    }
  }
  return offences;
}

export interface EditPolicyOptions {
  current?: Workspace;
  candidate?: Workspace;
  /** System/template initialization may touch protected paths. */
  allowProtected?: boolean;
  /** Allow AI to restructure /views/root; grants and approvals stay protected. */
  allowStructuralLayout?: boolean;
}

export function checkEditPolicy(
  patch: Operation[],
  source: EditSource,
  options: EditPolicyOptions = {},
): EditPolicyResult {
  const errors: ReturnType<typeof createIssue>[] = [];

  if (!Array.isArray(patch) || patch.length === 0) {
    errors.push(
      createIssue("policy-violation", "/", "patch 必须是非空操作数组", "error"),
    );
    return { ok: false, errors };
  }

  if (patch.length > MAX_PATCH_OPERATIONS) {
    errors.push(
      createIssue(
        "policy-violation",
        "/",
        `单次编辑最多 ${MAX_PATCH_OPERATIONS} 个操作,当前 ${patch.length} 个`,
        "error",
        { max: MAX_PATCH_OPERATIONS, actual: patch.length },
      ),
    );
  }

  const serializedSize = JSON.stringify(patch).length;
  if (serializedSize > MAX_PATCH_BYTES) {
    errors.push(
      createIssue(
        "policy-violation",
        "/",
        `patch 超过 ${MAX_PATCH_BYTES} 字节上限`,
        "error",
        { maxBytes: MAX_PATCH_BYTES, actualBytes: serializedSize },
      ),
    );
  }

  const protectedChecks = source !== "system" && !options.allowProtected;
  const isAi = source === "ai";

  patch.forEach((operation, index) => {
    const path = operation.path;

    if (typeof path !== "string" || (path !== "" && !path.startsWith("/"))) {
      errors.push(
        createIssue(
          "policy-violation",
          `/${index}/path`,
          `非法 JSON Pointer: ${String(path)}`,
          "error",
        ),
      );
      return;
    }

    if (protectedChecks && isElementProtected(path)) {
      errors.push(
        createIssue(
          "policy-violation",
          path,
          `路径 ${path} 受保护,不能通过个性化编辑修改`,
          "error",
          { operation: operation.op, path },
        ),
      );
    }

    if (!isAi) return;

    if (operation.op === "move" || operation.op === "copy") {
      errors.push(
        createIssue(
          "policy-violation",
          path,
          "AI 编辑不允许 move/copy 操作",
          "error",
        ),
      );
    }

    if (
      isCollectionReplace(
        operation,
        options.allowStructuralLayout ?? false,
      )
    ) {
      errors.push(
        createIssue(
          "policy-violation",
          path,
          `AI 编辑不允许整集合替换 ${path};请改用逐项或追加操作`,
          "error",
        ),
      );
    }

    if (ELEMENT_APPROVAL_PATH.test(path)) {
      errors.push(
        createIssue(
          "policy-violation",
          path,
          "AI 编辑不允许修改 Agent 的审批档位",
          "error",
        ),
      );
    }
  });

  if (isAi) {
    const escalatingAgents = findApprovalEscalations(
      options.current,
      options.candidate,
    );
    for (const agentId of escalatingAgents) {
      errors.push(
        createIssue(
          "policy-violation",
          "/agents",
          `AI 不能把 Agent "${agentId}" 的审批档位设为 auto`,
          "error",
          { agent: agentId },
        ),
      );
    }
  }

  return { ok: errors.length === 0, errors };
}
