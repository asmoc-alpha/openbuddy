import { NextResponse } from "next/server";

import { readJsonObject } from "@/lib/request-validation";
import { setupErrorResponse } from "@/lib/setup-api-response";
import { generateSetupWorkspace } from "@/lib/setup-generation.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: body.message } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await generateSetupWorkspace(body.value);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return setupErrorResponse(error);
  }
}
