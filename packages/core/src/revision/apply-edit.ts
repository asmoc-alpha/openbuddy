import jsonPatch from "fast-json-patch";

import type { ApplyEdit, ApplyResult } from "../types/revision";
import type { ValidationContext } from "../types/validation";
import type { Workspace } from "../types/workspace";

import { createIssue } from "../validation/issues";
import { validateWorkspace } from "../validation/validate-workspace";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Atomic edit: clone → patch → bump revision → validate → commit or reject.
 * On any failure the current workspace is left untouched.
 */
export function applyWorkspaceEdit(
  current: Workspace,
  edit: ApplyEdit,
  context: ValidationContext,
): ApplyResult {
  let candidate: unknown;

  if (edit.next) {
    candidate = structuredClone(edit.next);
  } else if (edit.patch) {
    try {
      const document = structuredClone(current);
      candidate = jsonPatch.applyPatch(document, edit.patch, true, false).newDocument;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        errors: [
          createIssue("patch-invalid", "/", `patch 应用失败: ${message}`),
        ],
        warnings: [],
      };
    }
  } else {
    return {
      ok: false,
      errors: [createIssue("empty-edit", "/", "编辑必须提供 patch 或 next")],
      warnings: [],
    };
  }

  if (!isPlainObject(candidate)) {
    return {
      ok: false,
      errors: [createIssue("invalid-document", "/", "编辑结果不是对象")],
      warnings: [],
    };
  }

  const nextWorkspace = {
    ...candidate,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
    editedBy: edit.by ?? "ai",
  } as Workspace;

  const result = validateWorkspace(nextWorkspace, context);
  if (!result.ok) {
    return { ok: false, errors: result.errors, warnings: result.warnings };
  }

  return {
    ok: true,
    workspace: result.workspace,
    revision: result.workspace.revision,
    warnings: result.warnings,
  };
}
