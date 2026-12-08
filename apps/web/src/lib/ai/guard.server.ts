import { AiError } from "./errors.server";
import { getRuntime } from "../runtime.server";

/**
 * AI 生成的并发单槽(一次只有一个生成在跑)。槽的状态由容器持有,
 * 这里保持原有的函数签名,调用方(setup/面板生成)不受影响。
 */
export function tryAcquireAiSlot(): void {
  const ai = getRuntime().ai;
  if (ai.busy) {
    throw new AiError("ai-busy", "上一次生成还在进行中,请稍候", 429);
  }
  ai.busy = true;
}

export function releaseAiSlot(): void {
  getRuntime().ai.releaseAiSlot();
}
