import { describe, expect, it } from "vitest";

import {
  DEFAULT_AI_MODEL,
  AI_CONFIG_ENV_KEYS,
  applyAiSettingsPatch,
  maskSecret,
  parseAiConfigFile,
  parseAiSettingsPatch,
  resolveAiSettings,
  toAiSettingsView,
  type AiConfigFile,
} from "@openbuddy/core";

const CONFIG_PATH = "/repo/.openbuddy/config.json";

function resolve(file?: AiConfigFile, env: Record<string, string | undefined> = {}) {
  return resolveAiSettings({ file, env });
}

describe("resolveAiSettings", () => {
  it("falls back to the default model and no credentials", () => {
    const settings = resolve();

    expect(settings.model).toBe(DEFAULT_AI_MODEL);
    expect(settings.apiKey).toBeNull();
    expect(settings.authToken).toBeNull();
    expect(settings.baseUrl).toBeNull();
    expect(settings.configured).toBe(false);
    expect(settings.sources).toEqual({
      model: "default",
      apiKey: "default",
      authToken: "default",
      baseUrl: "default",
    });
  });

  it("uses env values when the config file is empty", () => {
    const settings = resolve({}, {
      [AI_CONFIG_ENV_KEYS.model]: "claude-env",
      [AI_CONFIG_ENV_KEYS.apiKey]: "sk-env",
      [AI_CONFIG_ENV_KEYS.baseUrl]: "https://env.example.com",
    });

    expect(settings.model).toBe("claude-env");
    expect(settings.apiKey).toBe("sk-env");
    expect(settings.baseUrl).toBe("https://env.example.com");
    expect(settings.configured).toBe(true);
    expect(settings.sources).toEqual({
      model: "env",
      apiKey: "env",
      authToken: "default",
      baseUrl: "env",
    });
  });

  it("lets the config file win over env per field", () => {
    const settings = resolve(
      { model: "claude-file", apiKey: "sk-file" },
      {
        [AI_CONFIG_ENV_KEYS.model]: "claude-env",
        [AI_CONFIG_ENV_KEYS.apiKey]: "sk-env",
        [AI_CONFIG_ENV_KEYS.baseUrl]: "https://env.example.com",
      },
    );

    expect(settings.model).toBe("claude-file");
    expect(settings.apiKey).toBe("sk-file");
    // env 仍然补上文件里没有的字段
    expect(settings.baseUrl).toBe("https://env.example.com");
    expect(settings.sources.model).toBe("config");
    expect(settings.sources.apiKey).toBe("config");
    expect(settings.sources.baseUrl).toBe("env");
  });

  it("ignores authToken when an apiKey is present", () => {
    const settings = resolve(
      { apiKey: "sk-file", authToken: "token-file" },
      {},
    );

    expect(settings.apiKey).toBe("sk-file");
    expect(settings.authToken).toBeNull();
    expect(settings.sources.authToken).toBe("default");
    expect(settings.configured).toBe(true);
  });

  it("accepts an auth token as the only credential", () => {
    const settings = resolve(
      {},
      { [AI_CONFIG_ENV_KEYS.authToken]: "token-env" },
    );

    expect(settings.apiKey).toBeNull();
    expect(settings.authToken).toBe("token-env");
    expect(settings.configured).toBe(true);
  });

  it("ignores malformed env values instead of throwing", () => {
    const settings = resolve({}, {
      [AI_CONFIG_ENV_KEYS.model]: "   ",
      [AI_CONFIG_ENV_KEYS.baseUrl]: "not a url",
    });

    expect(settings.model).toBe(DEFAULT_AI_MODEL);
    expect(settings.baseUrl).toBeNull();
    expect(settings.sources.model).toBe("default");
  });

  it("trims env secrets", () => {
    const settings = resolve({}, { [AI_CONFIG_ENV_KEYS.apiKey]: "  sk-env \n" });

    expect(settings.apiKey).toBe("sk-env");
  });
});

describe("parseAiConfigFile", () => {
  it("treats a missing file as empty config", () => {
    expect(parseAiConfigFile(undefined)).toEqual({ config: {}, issues: [] });
    expect(parseAiConfigFile(null)).toEqual({ config: {}, issues: [] });
  });

  it("rejects non-object config with an issue", () => {
    expect(parseAiConfigFile([])).toEqual({
      config: {},
      issues: ["配置文件必须是 JSON 对象"],
    });
  });

  it("keeps valid fields and reports invalid ones", () => {
    const { config, issues } = parseAiConfigFile({
      model: "  claude-file  ",
      apiKey: " sk-file ",
      authToken: 42,
      baseUrl: "https://gateway.example.com/",
      extra: "ignored",
    });

    expect(config).toEqual({
      model: "claude-file",
      apiKey: "sk-file",
      baseUrl: "https://gateway.example.com",
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("authToken");
  });

  it("drops an invalid baseUrl", () => {
    const { config, issues } = parseAiConfigFile({ baseUrl: "ftp://example.com" });

    expect(config.baseUrl).toBeUndefined();
    expect(issues[0]).toContain("baseUrl");
  });

  it("drops empty secrets", () => {
    const { config, issues } = parseAiConfigFile({ apiKey: "   " });

    expect(config.apiKey).toBeUndefined();
    expect(issues).toHaveLength(1);
  });
});

describe("parseAiSettingsPatch", () => {
  it("accepts a partial patch", () => {
    const result = parseAiSettingsPatch({ model: " claude-next " });

    expect(result).toEqual({ ok: true, value: { model: "claude-next" } });
  });

  it("treats null and empty strings as clearing a field", () => {
    const result = parseAiSettingsPatch({
      model: null,
      apiKey: "",
      baseUrl: "   ",
    });

    expect(result).toEqual({
      ok: true,
      value: { model: null, apiKey: null, baseUrl: null },
    });
  });

  it("rejects an empty model", () => {
    const result = parseAiSettingsPatch({ model: "   " });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.message).toContain("model");
  });

  it("rejects a non-http baseUrl", () => {
    const result = parseAiSettingsPatch({ baseUrl: "gateway.example.com" });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.message).toContain("baseUrl");
  });

  it("rejects a non-string credential", () => {
    const result = parseAiSettingsPatch({ apiKey: 42 });

    expect(result.ok).toBe(false);
  });

  it("rejects an empty patch and non-object bodies", () => {
    expect(parseAiSettingsPatch({}).ok).toBe(false);
    expect(parseAiSettingsPatch("nope").ok).toBe(false);
    expect(parseAiSettingsPatch(null).ok).toBe(false);
  });
});

describe("applyAiSettingsPatch", () => {
  it("merges without touching untouched fields", () => {
    const next = applyAiSettingsPatch(
      { model: "claude-a", apiKey: "sk-a", baseUrl: "https://a.example.com" },
      { model: "claude-b" },
    );

    expect(next).toEqual({
      model: "claude-b",
      apiKey: "sk-a",
      baseUrl: "https://a.example.com",
    });
  });

  it("removes cleared fields", () => {
    const next = applyAiSettingsPatch(
      { model: "claude-a", apiKey: "sk-a" },
      { apiKey: null },
    );

    expect(next).toEqual({ model: "claude-a" });
    expect("apiKey" in next).toBe(false);
  });
});

describe("maskSecret", () => {
  it("keeps only the last four characters", () => {
    expect(maskSecret("sk-ant-abcdef1234")).toBe("••••••1234");
  });

  it("fully masks short secrets and empty input", () => {
    expect(maskSecret("short")).toBe("••••••");
    expect(maskSecret("")).toBe("");
  });
});

describe("toAiSettingsView", () => {
  it("never exposes the raw credential", () => {
    const settings = resolve({ model: "claude-a", apiKey: "sk-ant-abcdef1234" });
    const view = toAiSettingsView(settings, {
      configPath: CONFIG_PATH,
      exists: true,
      issues: ["model 已忽略"],
    });

    expect(view.apiKeyMasked).toBe("••••••1234");
    expect(JSON.stringify(view)).not.toContain("sk-ant-abcdef1234");
    expect(view.configured).toBe(true);
    expect(view.model).toBe("claude-a");
    expect(view.configPath).toBe(CONFIG_PATH);
    expect(view.issues).toEqual(["model 已忽略"]);
  });

  it("reports null masks when nothing is configured", () => {
    const view = toAiSettingsView(resolve(), {
      configPath: CONFIG_PATH,
      exists: false,
    });

    expect(view.apiKeyMasked).toBeNull();
    expect(view.authTokenMasked).toBeNull();
    expect(view.configured).toBe(false);
    expect(view.issues).toEqual([]);
  });
});
