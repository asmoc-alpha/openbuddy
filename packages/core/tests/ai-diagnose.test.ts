import { describe, expect, it } from "vitest";

import { diagnoseAiFailure, isAiConfigFailure } from "@openbuddy/core";

describe("diagnoseAiFailure", () => {
  it("explains an invalid key", () => {
    const result = diagnoseAiFailure({ status: 401 });

    expect(result.kind).toBe("auth");
    expect(result.message).toContain("API Key");
    expect(result.hint).toContain("/settings");
    expect(result.retryable).toBe(false);
  });

  it("explains a key without access to the model", () => {
    const result = diagnoseAiFailure({ status: 403 });

    expect(result.kind).toBe("permission");
    expect(result.message).toContain("无权");
    expect(result.retryable).toBe(false);
  });

  it("names the model when it does not exist", () => {
    const result = diagnoseAiFailure({ status: 404, model: "claude-nope" });

    expect(result.kind).toBe("model-not-found");
    expect(result.message).toContain("claude-nope");
    expect(result.hint).toContain("模型名");
  });

  it("falls back to a generic message when the model name is unknown", () => {
    const result = diagnoseAiFailure({ status: 404 });

    expect(result.kind).toBe("model-not-found");
    expect(result.message).toBe("模型不存在");
  });

  it("treats rate limits as retryable", () => {
    const result = diagnoseAiFailure({ status: 429 });

    expect(result.kind).toBe("rate-limited");
    expect(result.retryable).toBe(true);
  });

  it("treats 5xx as retryable server failures", () => {
    for (const status of [500, 502, 503, 529]) {
      const result = diagnoseAiFailure({ status });
      expect(result.kind).toBe("server");
      expect(result.retryable).toBe(true);
      expect(result.message).toContain(String(status));
    }
  });

  it("distinguishes timeouts from unreachable hosts", () => {
    expect(diagnoseAiFailure({ kind: "timeout" })).toMatchObject({
      kind: "timeout",
      retryable: true,
    });
    expect(diagnoseAiFailure({ kind: "connection" })).toMatchObject({
      kind: "unreachable",
      retryable: true,
    });
    expect(diagnoseAiFailure({ kind: "connection" }).hint).toContain(
      "Base URL",
    );
  });

  it("handles an unmapped status and a missing status", () => {
    expect(diagnoseAiFailure({ status: 418 })).toMatchObject({
      kind: "unknown",
      retryable: false,
    });
    expect(diagnoseAiFailure({}).kind).toBe("unknown");
  });

  it("prefers a status over a connection kind", () => {
    const result = diagnoseAiFailure({ status: 400, kind: "connection" });

    expect(result.kind).toBe("unknown");
  });
});

describe("isAiConfigFailure", () => {
  it("flags failures the user must fix in the settings", () => {
    expect(isAiConfigFailure("auth")).toBe(true);
    expect(isAiConfigFailure("permission")).toBe(true);
    expect(isAiConfigFailure("model-not-found")).toBe(true);
    expect(isAiConfigFailure("not-configured")).toBe(true);
    expect(isAiConfigFailure("unreachable")).toBe(true);
  });

  it("does not flag transient failures", () => {
    expect(isAiConfigFailure("rate-limited")).toBe(false);
    expect(isAiConfigFailure("timeout")).toBe(false);
    expect(isAiConfigFailure("server")).toBe(false);
    expect(isAiConfigFailure("unknown")).toBe(false);
  });
});
