import Anthropic from "@anthropic-ai/sdk";

import { diagnoseAiFailure, type AiFailureKind } from "@openbuddy/core";

export type AiErrorCode =
  | "ai-not-configured"
  | "ai-model-not-found"
  | "ai-rate-limited"
  | "ai-busy"
  | "ai-error"
  | "ai-refused";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    readonly status: number,
    /** 可展示给用户的下一步建议。 */
    readonly hint?: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** SDK 的错误子类 → diagnose 的输入。 */
function diagnosisInputFor(error: unknown): {
  status?: number;
  kind?: "connection" | "timeout";
} {
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return { kind: "timeout" };
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return { kind: "connection" };
  }
  if (error instanceof Anthropic.APIError && typeof error.status === "number") {
    return { status: error.status };
  }
  return {};
}

function codeFor(kind: AiFailureKind): AiErrorCode {
  switch (kind) {
    case "auth":
    case "permission":
    case "not-configured":
      return "ai-not-configured";
    case "model-not-found":
      return "ai-model-not-found";
    case "rate-limited":
      return "ai-rate-limited";
    default:
      return "ai-error";
  }
}

function httpStatusFor(
  kind: AiFailureKind,
  status: number | undefined,
): number {
  switch (kind) {
    case "auth":
    case "permission":
    case "not-configured":
      return 503;
    case "rate-limited":
      return 429;
    case "timeout":
    case "unreachable":
      return 504;
    default:
      if (status && status >= 500) return 502;
      if (status && status >= 400) return status;
      return 502;
  }
}

/** 把 SDK 错误 / 任意异常归一化成带可行动建议的 AiError。 */
export function mapAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;

  if (
    error instanceof Anthropic.APIError ||
    error instanceof Anthropic.APIConnectionError ||
    error instanceof Anthropic.APIConnectionTimeoutError
  ) {
    const input = diagnosisInputFor(error);
    const diagnosis = diagnoseAiFailure(input);
    const status =
      error instanceof Anthropic.APIError ? error.status ?? undefined : undefined;
    return new AiError(
      codeFor(diagnosis.kind),
      diagnosis.message,
      httpStatusFor(diagnosis.kind, status),
      diagnosis.hint,
    );
  }

  return new AiError(
    "ai-error",
    error instanceof Error ? error.message : String(error),
    502,
  );
}
