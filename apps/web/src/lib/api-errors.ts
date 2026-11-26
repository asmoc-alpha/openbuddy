import { NextResponse } from "next/server";

import type { ValidationIssue } from "@openbuddy/core";

import type { WorkspaceServiceErrorCode } from "./workspace-service.server";

const STATUS_BY_CODE: Record<WorkspaceServiceErrorCode, number> = {
  "intent-unmatched": 422,
  "missing-argument": 422,
  "invalid-settings": 422,
  "empty-edit": 422,
  "patch-invalid": 422,
  "validation-failed": 422,
  "policy-violation": 403,
  "stale-base": 409,
  "proposal-not-found": 404,
  "rollback-not-found": 404,
  "not-found": 404,
  "invalid-request": 400,
  "corrupt-state": 500,
};

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function jsonOk<T extends Record<string, unknown>>(
  payload: T,
  status = 200,
): NextResponse {
  return NextResponse.json(payload, { status, headers: NO_STORE });
}

export function jsonServiceError(result: {
  code: WorkspaceServiceErrorCode;
  message: string;
  issues?: ValidationIssue[];
  currentRevision?: number;
}): NextResponse {
  return jsonError(
    result.code,
    result.message,
    result.issues ?? [],
    result.currentRevision !== undefined
      ? { currentRevision: result.currentRevision }
      : {},
  );
}

export function jsonError(
  code: WorkspaceServiceErrorCode,
  message: string,
  issues: ValidationIssue[] = [],
  extra: Record<string, unknown> = {},
): NextResponse {
  const status = STATUS_BY_CODE[code] ?? 500;
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(issues.length > 0 ? { issues } : {}),
        ...extra,
      },
    },
    { status, headers: NO_STORE },
  );
}
