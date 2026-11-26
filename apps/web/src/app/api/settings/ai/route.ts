import { NextResponse } from "next/server";

import { parseAiSettingsPatch } from "@openbuddy/core";

import { invalidateAiClient } from "@/lib/ai/client.server";
import { getAiSettingsView, saveAiSettings } from "@/lib/ai/config.server";
import { readJsonObject } from "@/lib/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function badRequest(message: string) {
  return NextResponse.json(
    { error: { code: "invalid-request", message } },
    { status: 400, headers: NO_STORE },
  );
}

/** 当前实际生效的模型配置(凭据只回掩码)。 */
export async function GET() {
  try {
    return NextResponse.json(getAiSettingsView(), { headers: NO_STORE });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "settings-unavailable",
          message:
            error instanceof Error ? error.message : String(error),
        },
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

/** 部分更新配置文件;`null` 或空字符串表示清空该字段。 */
export async function PUT(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok) return badRequest(body.message);

  const patch = parseAiSettingsPatch(body.value);
  if (!patch.ok) return badRequest(patch.message);

  try {
    const view = saveAiSettings(patch.value);
    invalidateAiClient();
    return NextResponse.json(view, { headers: NO_STORE });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "settings-write-failed",
          message: `写入配置文件失败:${
            error instanceof Error ? error.message : String(error)
          }`,
        },
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
