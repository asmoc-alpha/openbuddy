import { jsonError, jsonOk } from "@/lib/api-errors";
import { readJsonObject } from "@/lib/request-validation";
import { dataRoot } from "@/lib/templates.server";
import { appendMemoryNote, listMemoryNotes } from "@/lib/buddy/memory.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET() {
  return jsonOk({ notes: listMemoryNotes(dataRoot()) });
}

/** 人工补充一条记忆(控制台或脚本);与 Agent 的 memory_write 同一校验。 */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body.ok) return jsonError("invalid-request", body.message);
  const result = appendMemoryNote(dataRoot(), body.value, { origin: "chat" });
  if (!result.ok) {
    return jsonError("invalid-request", result.issues.join("; "));
  }
  return jsonOk({ note: result.note }, 201);
}
