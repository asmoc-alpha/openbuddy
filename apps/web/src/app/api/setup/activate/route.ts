import { NextResponse } from "next/server";

import { readJsonObject } from "@/lib/request-validation";
import { activateSetupDraft } from "@/lib/setup.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok || body.value.draft === undefined) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "缺少 draft" } },
      { status: 400, headers: NO_STORE },
    );
  }

  const workspaceId =
    typeof body.value.workspaceId === "string"
      ? body.value.workspaceId
      : undefined;
  const confirmGrants = body.value.confirmGrants === true;
  const intent = typeof body.value.intent === "string" ? body.value.intent : undefined;

  const result = activateSetupDraft({
    draft: body.value.draft,
    ...(workspaceId ? { workspaceId } : {}),
    confirmGrants,
    ...(intent ? { intent } : {}),
  });

  if (!result.ok) {
    const status =
      result.code === "grants-required"
        ? 409
        : result.code === "not-found"
          ? 404
          : 422;
    return NextResponse.json(
      {
        error: {
          code: result.code,
          message: result.message,
          ...(result.errors.length > 0 ? { issues: result.errors } : {}),
          ...(result.grants ? { grants: result.grants } : {}),
        },
      },
      { status, headers: NO_STORE },
    );
  }

  return NextResponse.json(result.value, { headers: NO_STORE });
}
