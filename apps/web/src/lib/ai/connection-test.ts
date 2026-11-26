import type { AiFailureKind } from "@openbuddy/core";

/** 自检结果:`POST /api/settings/ai/test` 的响应,设置页直接展示。 */
export interface AiConnectionTest {
  ok: boolean;
  model: string;
  /** 失败分类,决定提示语与是否"去改配置"。 */
  kind?: AiFailureKind;
  message?: string;
  hint?: string;
  latencyMs?: number;
}
