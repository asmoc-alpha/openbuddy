import { AiError } from "./errors.server";

let busy = false;

export function tryAcquireAiSlot(): void {
  if (busy) {
    throw new AiError("ai-busy", "上一次生成还在进行中,请稍候", 429);
  }
  busy = true;
}

export function releaseAiSlot(): void {
  busy = false;
}
