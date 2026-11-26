import type { ErrorObject } from "ajv/dist/2020.js";

import type { IssueSeverity, ValidationIssue } from "../types/validation";

export function createIssue(
  code: string,
  path: string,
  message: string,
  severity: IssueSeverity = "error",
  details?: Record<string, unknown>,
): ValidationIssue {
  return details
    ? { code, path, message, severity, details }
    : { code, path, message, severity };
}

export function schemaIssue(error: ErrorObject): ValidationIssue {
  const path = error.instancePath.length > 0 ? error.instancePath : "/";
  const params = error.params as Record<string, unknown>;
  const detail = Object.keys(params).length > 0 ? ` ${JSON.stringify(params)}` : "";
  return createIssue(
    `schema.${error.keyword}`,
    path,
    `${error.message ?? "invalid"}${detail}`,
  );
}

export function formatIssue(issue: ValidationIssue): string {
  return `[${issue.severity}] ${issue.code} ${issue.path}: ${issue.message}`;
}
