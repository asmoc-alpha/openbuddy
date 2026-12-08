import { NextResponse } from "next/server";

import { jsonError, jsonOk } from "@/lib/api-errors";
import { readJsonObject } from "@/lib/request-validation";
import { getRuntime } from "@/lib/runtime.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** The installed agent widgets, for the picker and the config room. */
export async function GET() {
  return jsonOk({ widgets: getRuntime().generatedWidgets.list() });
}

/** Installs a spec after re-validation: the client never writes directly. */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok || !body.value.spec) {
    return jsonError("invalid-request", "缺少 spec");
  }
  const result = getRuntime().generatedWidgets.install(body.value.spec);
  if (!result.ok) {
    return NextResponse.json(
      { error: { code: "invalid-spec", message: result.issues.join("; ") } },
      { status: 422, headers: NO_STORE },
    );
  }
  return NextResponse.json(
    { widget: result.spec },
    { status: 201, headers: NO_STORE },
  );
}
