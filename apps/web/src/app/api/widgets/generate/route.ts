import { NextResponse } from "next/server";

import { readJsonObject } from "@/lib/request-validation";
import { isAiConfigured } from "@/lib/ai/client.server";
import { generateWidgetSpec } from "@/lib/widgets/generate.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** One sentence in, a widget spec out — for review, not yet installed. */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok || typeof body.value.intent !== "string") {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "缺少 intent" } },
      { status: 400, headers: NO_STORE },
    );
  }
  const intent = body.value.intent.trim();
  if (!intent) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "写一句想要什么" } },
      { status: 400, headers: NO_STORE },
    );
  }
  if (intent.length > 500) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "描述最长 500 字" } },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isAiConfigured()) {
    return NextResponse.json(
      { error: { code: "not-configured", message: "先在设置里配好模型" } },
      { status: 409, headers: NO_STORE },
    );
  }

  const result = await generateWidgetSpec(intent);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          code: "generate-failed",
          message: result.error,
          ...(result.issues ? { issues: result.issues } : {}),
        },
      },
      { status: 502, headers: NO_STORE },
    );
  }
  return NextResponse.json({ spec: result.spec }, { headers: NO_STORE });
}
