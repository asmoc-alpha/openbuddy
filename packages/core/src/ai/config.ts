/**
 * AI 模型与凭据配置:纯逻辑,不碰 fs、不碰 React。
 *
 * 三个来源,逐字段合并,优先级从高到低:
 *
 *   1. 配置文件(`<dataRoot>/config.json`,本地、已 gitignore)
 *   2. 环境变量(`OPENBUDDY_MODEL` / `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_BASE_URL`)
 *   3. 默认值(`DEFAULT_AI_MODEL`)
 *
 * 文件读写在 `@openbuddy/core/node` 之外完成(见 apps/web 的 config.server.ts),
 * 这里只负责"给定文件内容与环境变量,解析出实际生效的配置"。
 */

export const DEFAULT_AI_MODEL = "claude-opus-5";

export const AI_CONFIG_FILE_NAME = "config.json";

export const AI_CONFIG_ENV_KEYS = {
  model: "OPENBUDDY_MODEL",
  apiKey: "ANTHROPIC_API_KEY",
  authToken: "ANTHROPIC_AUTH_TOKEN",
  baseUrl: "ANTHROPIC_BASE_URL",
} as const;

const MAX_MODEL_LENGTH = 128;
const MAX_SECRET_LENGTH = 512;
const MAX_BASE_URL_LENGTH = 512;

/** 配置文件里能出现的字段。缺省表示"不设置"。 */
export interface AiConfigFile {
  model?: string;
  apiKey?: string;
  authToken?: string;
  baseUrl?: string;
}

/** 部分更新:`null` 表示清空该字段。 */
export interface AiSettingsPatch {
  model?: string | null;
  apiKey?: string | null;
  authToken?: string | null;
  baseUrl?: string | null;
}

export type AiSettingsSource = "config" | "env" | "default";

export interface AiSettingsSources {
  model: AiSettingsSource;
  apiKey: AiSettingsSource;
  authToken: AiSettingsSource;
  baseUrl: AiSettingsSource;
}

export interface ResolvedAiSettings {
  model: string;
  apiKey: string | null;
  authToken: string | null;
  baseUrl: string | null;
  /** 有 apiKey 或 authToken 即可调用模型。 */
  configured: boolean;
  sources: AiSettingsSources;
}

/** 给界面 / HTTP 响应用的视图:凭据只以掩码出现。 */
export interface AiSettingsView {
  configured: boolean;
  model: string;
  apiKeyMasked: string | null;
  authTokenMasked: string | null;
  baseUrl: string | null;
  sources: AiSettingsSources;
  /** 配置文件路径。 */
  configPath: string;
  /** 配置文件是否已存在。 */
  exists: boolean;
  /** 配置文件解析过程中发现的问题(不影响 env 回退)。 */
  issues: string[];
}

export interface AiConfigParseResult {
  config: AiConfigFile;
  issues: string[];
}

export type AiSettingsPatchResult =
  | { ok: true; value: AiSettingsPatch }
  | { ok: false; message: string };

export type AiConfigEnv = Record<string, string | undefined>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeBaseUrl(value: string): string | null {
  if (value.length === 0) return null;
  if (value.length > MAX_BASE_URL_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return value.replace(/\/+$/, "");
}

function trimSecret(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_SECRET_LENGTH) return null;
  return trimmed;
}

/**
 * 容错解析配置文件内容:坏 JSON、字段类型不对、非法 URL 都只产出 issues,
 * 绝不抛错 —— 配置文件坏了也要能打开设置页把它改回来。
 */
export function parseAiConfigFile(raw: unknown): AiConfigParseResult {
  const issues: string[] = [];
  if (raw === undefined || raw === null) return { config: {}, issues };
  if (!isRecord(raw)) {
    return { config: {}, issues: ["配置文件必须是 JSON 对象"] };
  }

  const config: AiConfigFile = {};

  if (raw.model !== undefined && raw.model !== null) {
    if (typeof raw.model !== "string") {
      issues.push("model 必须是字符串,已忽略");
    } else {
      const model = raw.model.trim();
      if (model.length === 0) {
        issues.push("model 不能为空,已忽略");
      } else if (model.length > MAX_MODEL_LENGTH) {
        issues.push(`model 最长 ${MAX_MODEL_LENGTH} 字符,已忽略`);
      } else {
        config.model = model;
      }
    }
  }

  for (const key of ["apiKey", "authToken"] as const) {
    const value = raw[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string") {
      issues.push(`${key} 必须是字符串,已忽略`);
      continue;
    }
    const secret = trimSecret(value);
    if (!secret) {
      issues.push(`${key} 为空或过长,已忽略`);
      continue;
    }
    config[key] = secret;
  }

  if (raw.baseUrl !== undefined && raw.baseUrl !== null) {
    if (typeof raw.baseUrl !== "string") {
      issues.push("baseUrl 必须是字符串,已忽略");
    } else {
      const baseUrl = normalizeBaseUrl(raw.baseUrl.trim());
      if (baseUrl) {
        config.baseUrl = baseUrl;
      } else {
        issues.push("baseUrl 必须是 http(s) 地址,已忽略");
      }
    }
  }

  return { config, issues };
}

/**
 * 校验来自 HTTP 的部分更新。空字符串等价于 `null`(清空),方便前端"输入框清空即删除"。
 */
export function parseAiSettingsPatch(raw: unknown): AiSettingsPatchResult {
  if (!isRecord(raw)) {
    return { ok: false, message: "请求体必须是 JSON 对象" };
  }

  const patch: AiSettingsPatch = {};

  if ("model" in raw) {
    const value = raw.model;
    if (value === null) {
      patch.model = null;
    } else if (typeof value !== "string") {
      return { ok: false, message: "model 必须是字符串" };
    } else {
      const model = value.trim();
      if (model.length === 0) {
        return { ok: false, message: "model 不能为空" };
      }
      if (model.length > MAX_MODEL_LENGTH) {
        return { ok: false, message: `model 最长 ${MAX_MODEL_LENGTH} 字符` };
      }
      patch.model = model;
    }
  }

  for (const key of ["apiKey", "authToken"] as const) {
    if (!(key in raw)) continue;
    const value = raw[key];
    if (value === null) {
      patch[key] = null;
    } else if (typeof value !== "string") {
      return { ok: false, message: `${key} 必须是字符串` };
    } else {
      const trimmed = value.trim();
      if (trimmed.length === 0) {
        patch[key] = null;
      } else if (trimmed.length > MAX_SECRET_LENGTH) {
        return { ok: false, message: `${key} 最长 ${MAX_SECRET_LENGTH} 字符` };
      } else {
        patch[key] = trimmed;
      }
    }
  }

  if ("baseUrl" in raw) {
    const value = raw.baseUrl;
    if (value === null) {
      patch.baseUrl = null;
    } else if (typeof value !== "string") {
      return { ok: false, message: "baseUrl 必须是字符串" };
    } else {
      const trimmed = value.trim();
      if (trimmed.length === 0) {
        patch.baseUrl = null;
      } else {
        const baseUrl = normalizeBaseUrl(trimmed);
        if (!baseUrl) {
          return { ok: false, message: "baseUrl 必须是 http(s) 地址" };
        }
        patch.baseUrl = baseUrl;
      }
    }
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, message: "没有需要保存的字段" };
  }

  return { ok: true, value: patch };
}

/** 合并部分更新:`null` 删除字段,其他覆盖。 */
export function applyAiSettingsPatch(
  config: AiConfigFile,
  patch: AiSettingsPatch,
): AiConfigFile {
  const next: AiConfigFile = { ...config };
  for (const key of ["model", "apiKey", "authToken", "baseUrl"] as const) {
    if (!(key in patch)) continue;
    const value = patch[key];
    if (value === null || value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

function resolveField<T extends string>(
  fromFile: T | undefined,
  fromEnv: T | undefined,
): { value: T | null; source: AiSettingsSource } {
  if (fromFile) return { value: fromFile, source: "config" };
  if (fromEnv) return { value: fromEnv, source: "env" };
  return { value: null, source: "default" };
}

function envValue(env: AiConfigEnv, key: string): string | undefined {
  const raw = env[key];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * 逐字段合并:配置文件 > 环境变量 > 默认值。
 * `apiKey` 与 `authToken` 在 SDK 里互斥,因此有 apiKey 时忽略 authToken。
 */
export function resolveAiSettings(input: {
  file?: AiConfigFile;
  env?: AiConfigEnv;
}): ResolvedAiSettings {
  const file = input.file ?? {};
  const env = input.env ?? {};

  const model = resolveField(
    file.model?.trim() || undefined,
    envValue(env, AI_CONFIG_ENV_KEYS.model),
  );
  const apiKey = resolveField(
    file.apiKey?.trim() || undefined,
    envValue(env, AI_CONFIG_ENV_KEYS.apiKey),
  );
  const authToken = resolveField(
    file.authToken?.trim() || undefined,
    envValue(env, AI_CONFIG_ENV_KEYS.authToken),
  );

  const fileBaseUrl = file.baseUrl
    ? (normalizeBaseUrl(file.baseUrl.trim()) ?? undefined)
    : undefined;
  const rawEnvBaseUrl = envValue(env, AI_CONFIG_ENV_KEYS.baseUrl);
  const envBaseUrl = rawEnvBaseUrl
    ? (normalizeBaseUrl(rawEnvBaseUrl) ?? undefined)
    : undefined;
  const baseUrl = resolveField(fileBaseUrl, envBaseUrl);

  const activeAuthToken = apiKey.value ? null : authToken.value;

  return {
    model: model.value ?? DEFAULT_AI_MODEL,
    apiKey: apiKey.value,
    authToken: activeAuthToken,
    baseUrl: baseUrl.value,
    configured: Boolean(apiKey.value || activeAuthToken),
    sources: {
      model: model.source,
      apiKey: apiKey.source,
      // 有 apiKey 时 authToken 被忽略,来源记成 default 以免误导成"正在用"。
      authToken: apiKey.value ? "default" : authToken.source,
      baseUrl: baseUrl.source,
    },
  };
}

/** 只保留末 4 位,其余掩码。太短的一律全掩码。 */
export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.length <= 8) return "••••••";
  return `••••••${trimmed.slice(-4)}`;
}

export function toAiSettingsView(
  settings: ResolvedAiSettings,
  meta: { configPath: string; exists: boolean; issues?: string[] },
): AiSettingsView {
  return {
    configured: settings.configured,
    model: settings.model,
    apiKeyMasked: settings.apiKey ? maskSecret(settings.apiKey) : null,
    authTokenMasked: settings.authToken
      ? maskSecret(settings.authToken)
      : null,
    baseUrl: settings.baseUrl,
    sources: settings.sources,
    configPath: meta.configPath,
    exists: meta.exists,
    issues: meta.issues ?? [],
  };
}
