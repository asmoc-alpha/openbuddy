import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

import { diagnoseAiFailure, type AiFailureKind } from "@openbuddy/core";

import {
  AI_TEST_TIMEOUT_MS,
  createAnthropicClient,
} from "@/lib/ai/client.server";
import { getAiSettings } from "@/lib/ai/config.server";
import type { AiConnectionTest } from "@/lib/ai/connection-test";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" } as const;

function failure(
  kind: AiFailureKind,
  message: string,
  hint: string,
  model: string,
): AiConnectionTest {
  return { ok: false, model, kind, message, hint };
}

/**
 * 用当前生效配置发一次最小请求,判断"能不能通"。
 * 诊断结果本身就回答,所以总是 200。
 */
export async function POST() {
  const settings = getAiSettings();
  if (!settings.configured) {
    return NextResponse.json(
      failure(
        "not-configured",
        "还没有可用的 API Key",
        "在下面填写 API Key 后点「保存并测试」",
        settings.model,
      ),
      { headers: NO_STORE },
    );
  }

  // 自检不重试:要暴露真实原因(401/403/404),不能被重试掩盖。
  const client = createAnthropicClient(settings, AI_TEST_TIMEOUT_MS, 0);
  const startedAt = Date.now();

  try {
    await client.messages.create({
      model: settings.model,
      max_tokens: 16,
      messages: [{ role: "user", content: "ping" }],
    });
    const result: AiConnectionTest = {
      ok: true,
      model: settings.model,
      latencyMs: Date.now() - startedAt,
    };
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    const diagnosis = diagnoseAiFailure(
      error instanceof Anthropic.APIConnectionTimeoutError
        ? { kind: "timeout" }
        : error instanceof Anthropic.APIConnectionError
          ? { kind: "connection" }
          : {
              status:
                error instanceof Anthropic.APIError &&
                typeof error.status === "number"
                  ? error.status
                  : undefined,
              model: settings.model,
            },
    );
    return NextResponse.json(
      failure(
        diagnosis.kind,
        diagnosis.message,
        diagnosis.hint,
        settings.model,
      ),
      { headers: NO_STORE },
    );
  }
}
