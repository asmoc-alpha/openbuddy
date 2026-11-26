import type { AiSettingsPatch, AiSettingsView } from "@openbuddy/core/client";

import type { AiConnectionTest } from "./ai/connection-test";

export class SettingsApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SettingsApiError";
  }
}

async function parse(response: Response): Promise<AiSettingsView> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // fall through
  }
  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)
      ?.error;
    throw new SettingsApiError(
      error?.code ?? "http-error",
      error?.message ?? `请求失败(HTTP ${response.status})`,
      response.status,
    );
  }
  return body as AiSettingsView;
}

export async function fetchAiSettings(): Promise<AiSettingsView> {
  const response = await fetch("/api/settings/ai", { cache: "no-store" });
  return parse(response);
}

export async function saveAiSettings(
  patch: AiSettingsPatch,
): Promise<AiSettingsView> {
  const response = await fetch("/api/settings/ai", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  return parse(response);
}

/** 用当前生效配置发一次最小请求,回答"能不能通"。 */
export async function testAiConnection(): Promise<AiConnectionTest> {
  const response = await fetch("/api/settings/ai/test", {
    method: "POST",
    cache: "no-store",
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // fall through
  }
  if (!response.ok) {
    const error = (body as { error?: { message?: string } } | null)?.error;
    throw new SettingsApiError(
      "test-failed",
      error?.message ?? `测试请求失败(HTTP ${response.status})`,
      response.status,
    );
  }
  return body as AiConnectionTest;
}
