import type {
  ValidationContext,
  ValidationIssue,
  ValidationResult,
} from "../types/validation";
import type { Workspace } from "../types/workspace";

import { getWorkspaceValidator } from "./ajv";
import { checkActionCapabilities } from "./capability";
import { checkIntegrity } from "./integrity";
import { schemaIssue } from "./issues";
import { checkReferences } from "./references";
import { checkWidgets } from "./widgets";

/**
 * The validation chain from docs/02-architecture.md:
 *   ① workspace schema
 *   ② capability whitelist
 *   ③ widget two-layer validation
 *   ④ reference integrity
 * Plus kernel integrity rules that JSON Schema cannot express.
 *
 * Collects all issues; never fails fast. Returns a typed Workspace only when
 * there are zero errors.
 */
export function validateWorkspace(
  raw: unknown,
  context: ValidationContext,
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const validate = getWorkspaceValidator(context.schema);
  if (!validate(raw)) {
    for (const error of validate.errors ?? []) {
      errors.push(schemaIssue(error));
    }
    return { ok: false, errors, warnings };
  }

  const workspace = raw as Workspace;
  const builtins =
    context.builtinCapabilities ?? undefined;

  errors.push(...checkIntegrity(workspace));
  errors.push(...checkActionCapabilities(workspace, { builtinCapabilities: builtins }));
  errors.push(...checkWidgets(workspace, context.registry, builtins));
  errors.push(...checkReferences(workspace));

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }
  return { ok: true, workspace, errors, warnings };
}
