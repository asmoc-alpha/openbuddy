import Anthropic from "@anthropic-ai/sdk";

import type { ResolvedAiSettings } from "@openbuddy/core";

import { getAiSettings } from "./config.server";
import { getRuntime } from "../runtime.server";
import { AiError } from "./errors.server";

export const AI_MAX_TOKENS = 16_000;
export const AI_TIMEOUT_MS = 120_000;
/** 自检只要"能通",不需要等满 2 分钟。 */
export const AI_TEST_TIMEOUT_MS = 20_000;

interface CachedClient {
  fingerprint: string;
  client: Anthropic;
}



/** 按一份解析好的配置构造 client(自检与正式调用共用)。 */
export function createAnthropicClient(
  settings: ResolvedAiSettings,
  timeout: number,
  maxRetries = 1,
): Anthropic {
  return new Anthropic({
    timeout,
    maxRetries,
    ...(settings.apiKey ? { apiKey: settings.apiKey } : {}),
    ...(!settings.apiKey && settings.authToken
      ? { authToken: settings.authToken }
      : {}),
    ...(settings.baseUrl ? { baseURL: settings.baseUrl } : {}),
  });
}

/**
 * 模型与凭据每次从配置解析(配置文件 > 环境变量 > 默认),
 * client 按凭据指纹缓存:设置页保存后下一次调用即生效。
 */
export function isAiConfigured(): boolean {
  return getAiSettings().configured;
}

export function getAnthropicClient(): Anthropic {
  const settings = getAiSettings();
  if (!settings.configured) {
    throw new AiError(
      "ai-not-configured",
      "尚未配置模型 API Key,请到 /settings 配置",
      503,
    );
  }

  const fingerprint = JSON.stringify([
    settings.apiKey,
    settings.authToken,
    settings.baseUrl,
  ]);
  const cached = getRuntime().ai.getClient(fingerprint);
  if (cached) return cached;

  const client = createAnthropicClient(settings, AI_TIMEOUT_MS);
  getRuntime().ai.takeClient(client, fingerprint);
  return client;
}

/** 设置变更后丢弃缓存的 client。 */
export function invalidateAiClient(): void {
  getRuntime().ai.invalidate();
}
