import { NextResponse } from "next/server";

import { readJsonObject } from "@/lib/request-validation";
import { previewSetupDraft } from "@/lib/setup.server";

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

  const result = previewSetupDraft(body.value.draft);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          code: "invalid-draft",
          message: result.message,
          issues: result.errors,
        },
      },
      { status: 422, headers: NO_STORE },
    );
  }

  return NextResponse.json(result.value, { headers: NO_STORE });
}
