import { NextResponse } from "next/server";

import { readJsonObject } from "@/lib/request-validation";
import { buddyChat } from "@/lib/buddy/buddy.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// 一轮对话可能带工具循环,几十秒是正常的。
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok || typeof body.value.message !== "string") {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "缺少 message" } },
      { status: 400, headers: NO_STORE },
    );
  }
  const message = body.value.message.trim();
  if (!message || message.length > 2000) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "消息要在 1 到 2000 字之间" } },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await buddyChat(message);
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "buddy-busy",
          message: error instanceof Error ? error.message : String(error),
        },
      },
      { status: 429, headers: NO_STORE },
    );
  }
}
