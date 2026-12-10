import { NextResponse } from "next/server";
import { z } from "zod";

import {
  claudeCodeStatus,
  describeClaudeCode,
  detectClaudeCode,
} from "@/lib/agents/claude-code.server";
import {
  getAgentSettings,
  setAllowedDirectories,
} from "@/lib/agents/settings.server";
import { readJsonObject } from "@/lib/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** The allow-list with every directory checked, and whether the local Claude Code is usable. */
export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get("force") === "1";
  await detectClaudeCode({ force });
  const claudeCode = claudeCodeStatus();
  return NextResponse.json(
    {
      settings: getAgentSettings(),
      claudeCode,
      claudeCodeNote: describeClaudeCode(claudeCode),
    },
    { headers: NO_STORE },
  );
}

const bodySchema = z.object({ allowedDirectories: z.array(z.string()).max(50) });

/** Replaces the allow-list. One unusable directory turns the whole request down, and nothing changes. */
export async function PUT(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: body.message } },
      { status: 400, headers: NO_STORE },
    );
  }
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: "allowedDirectories 必须是最多 50 个路径的数组" } },
      { status: 400, headers: NO_STORE },
    );
  }
  const result = setAllowedDirectories(parsed.data.allowedDirectories);
  if (!result.ok) {
    return NextResponse.json(
      { error: { code: "invalid-request", message: result.message } },
      { status: 400, headers: NO_STORE },
    );
  }
  return NextResponse.json({ settings: result.value }, { headers: NO_STORE });
}
