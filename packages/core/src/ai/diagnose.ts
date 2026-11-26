/**
 * 模型调用失败的分类与可行动建议。
 *
 * 生成工作台失败时,用户最需要知道的不是 "HTTP 403",而是
 * "Key 无效 / 模型名不存在 / 网关不通 / 等一会儿再试" —— 以及该去哪里改。
 * 这里是纯函数,便于 vitest 覆盖;服务端(kind/status → 文案)与
 * 设置页自检共用同一套话术。
 */

export type AiFailureKind =
  | "not-configured"
  | "auth"
  | "permission"
  | "model-not-found"
  | "rate-limited"
  | "unreachable"
  | "timeout"
  | "server"
  | "unknown";

export interface AiFailureDiagnosis {
  kind: AiFailureKind;
  /** 一句话说清发生了什么。 */
  message: string;
  /** 下一步该做什么(可含操作位置)。 */
  hint: string;
  /** 原样重试是否有意义。 */
  retryable: boolean;
}

export interface AiFailureInput {
  /** HTTP 状态码(如果有响应)。 */
  status?: number | null;
  /** 没有状态码时说明是连接失败还是超时。 */
  kind?: "connection" | "timeout";
  /** 请求里用的模型名,用于 404 的提示。 */
  model?: string;
}

const SETTINGS_HINT = "到 /settings 检查模型配置";

export function diagnoseAiFailure(input: AiFailureInput): AiFailureDiagnosis {
  const { status, model } = input;

  if (!status && input.kind === "timeout") {
    return {
      kind: "timeout",
      message: "模型响应超时",
      hint: "再试一次;如果经常超时,换一个更快的模型或检查 Base URL 网关",
      retryable: true,
    };
  }

  if (!status && input.kind === "connection") {
    return {
      kind: "unreachable",
      message: "连不上模型服务",
      hint: "检查网络与 Base URL 是否正确(自建网关是否已启动)",
      retryable: true,
    };
  }

  switch (status) {
    case 401:
      return {
        kind: "auth",
        message: "API Key 无效或已过期",
        hint: `确认 Key 没有多余空格、没有被吊销;${SETTINGS_HINT}`,
        retryable: false,
      };
    case 403:
      return {
        kind: "permission",
        message: "API Key 无权访问该模型",
        hint: `确认 Key 属于 Base URL 对应的账号,且该模型已开通;${SETTINGS_HINT}`,
        retryable: false,
      };
    case 404:
      return {
        kind: "model-not-found",
        message: model ? `模型 ${model} 不存在` : "模型不存在",
        hint: `检查模型名是否正确(常见为 claude-opus-5);${SETTINGS_HINT}`,
        retryable: false,
      };
    case 429:
      return {
        kind: "rate-limited",
        message: "模型限流",
        hint: "稍等一会儿再试,或换一个额度更充足的 Key",
        retryable: true,
      };
    case 408:
      return {
        kind: "timeout",
        message: "模型响应超时",
        hint: "再试一次",
        retryable: true,
      };
    default:
      break;
  }

  if (typeof status === "number" && status >= 500) {
    return {
      kind: "server",
      message: `模型服务暂时不可用(HTTP ${status})`,
      hint: "稍后重试;持续失败请检查 Base URL 对应的网关状态",
      retryable: true,
    };
  }

  return {
    kind: "unknown",
    message:
      typeof status === "number"
        ? `模型调用失败(HTTP ${status})`
        : "模型调用失败",
    hint: SETTINGS_HINT,
    retryable: false,
  };
}

/** 需要用户先去改配置、而不是重试的失败。 */
export function isAiConfigFailure(kind: AiFailureKind): boolean {
  return (
    kind === "not-configured" ||
    kind === "auth" ||
    kind === "permission" ||
    kind === "model-not-found" ||
    kind === "unreachable"
  );
}
