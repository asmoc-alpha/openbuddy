import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  AI_CONFIG_FILE_NAME,
  applyAiSettingsPatch,
  parseAiConfigFile,
  resolveAiSettings,
  toAiSettingsView,
  type AiConfigFile,
  type AiSettingsPatch,
  type AiSettingsView,
  type ResolvedAiSettings,
} from "@openbuddy/core";

import { dataRoot } from "../templates.server";

/** 配置文件路径:`OPENBUDDY_CONFIG` 可直接指定整份文件位置。 */
export function aiConfigPath(): string {
  const override = process.env.OPENBUDDY_CONFIG?.trim();
  if (override) return path.resolve(override);
  return path.join(dataRoot(), AI_CONFIG_FILE_NAME);
}

export interface AiConfigFileState {
  config: AiConfigFile;
  issues: string[];
  exists: boolean;
  path: string;
}

export function readAiConfigFile(): AiConfigFileState {
  const file = aiConfigPath();
  if (!existsSync(file)) {
    return { config: {}, issues: [], exists: false, path: file };
  }
  try {
    const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
    const { config, issues } = parseAiConfigFile(raw);
    return { config, issues, exists: true, path: file };
  } catch (error) {
    return {
      config: {},
      issues: [
        `配置文件不是合法 JSON:${
          error instanceof Error ? error.message : String(error)
        }`,
      ],
      exists: true,
      path: file,
    };
  }
}

/** 原子写 + 0600:这份文件里有明文 Key,只给当前用户读。 */
export function writeAiConfigFile(config: AiConfigFile): void {
  const file = aiConfigPath();
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(config, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  renameSync(temporary, file);
  try {
    chmodSync(file, 0o600);
  } catch {
    // 某些文件系统不支持 chmod,忽略即可。
  }
}

/**
 * 当前实际生效的配置:配置文件 > 环境变量 > 默认值。
 * 每次调用都重新读文件,所以在设置页保存后立刻生效,不需要重启。
 */
export function getAiSettings(): ResolvedAiSettings {
  const { config } = readAiConfigFile();
  return resolveAiSettings({ file: config, env: process.env });
}

/** 给页面 / API 用的视图(凭据只回掩码)。 */
export function getAiSettingsView(): AiSettingsView {
  const { config, issues, exists, path: file } = readAiConfigFile();
  const settings = resolveAiSettings({ file: config, env: process.env });
  return toAiSettingsView(settings, {
    configPath: file,
    exists,
    issues,
  });
}

/** 部分更新并落盘,返回保存后的视图。 */
export function saveAiSettings(patch: AiSettingsPatch): AiSettingsView {
  const { config } = readAiConfigFile();
  writeAiConfigFile(applyAiSettingsPatch(config, patch));
  return getAiSettingsView();
}
