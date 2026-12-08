import { findRepoRoot } from "@openbuddy/core/node";
import type { TemplateRegistry, ValidationContext } from "@openbuddy/core";

import { getRuntime } from "./runtime.server";

/**
 * 模板与校验上下文的入口:全部委托给容器(core 的 templates/validation
 * 服务持有状态与戳缓存)。本文件只保留路径解析与函数签名,Web 层的
 * 调用方(15 处)不需要改动。
 */

export function getValidationContext(): ValidationContext {
  return getRuntime().validation.getContext();
}

export function getTemplateRegistry(): TemplateRegistry {
  return getRuntime().templates.getTemplateRegistry();
}

export function dataRoot(): string {
  return (
    process.env.OPENBUDDY_DATA_DIR ??
    `${findRepoRoot()}/.openbuddy`
  );
}

export function instanceDirectory(instanceId: string): string {
  return `${dataRoot()}/workspaces/${instanceId}`;
}
