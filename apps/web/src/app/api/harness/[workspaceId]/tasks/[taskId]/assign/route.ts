import {
  harnessError,
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { detectClaudeCode } from "@/lib/agents/claude-code.server";
import { assignTask } from "@/lib/harness.server";
import { readJsonBody } from "@/lib/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  {
    params,
  }: { params: Promise<{ workspaceId: string; taskId: string }> },
) {
  const { workspaceId, taskId } = await params;
  if (
    !/^[a-z][a-z0-9-]*$/.test(workspaceId) ||
    !/^[a-zA-Z0-9-]+$/.test(taskId)
  ) {
    return invalidHarnessRequest("非法 workspaceId 或 taskId");
  }

  const body = await readJsonBody(request);
  if (!body.ok) return invalidHarnessRequest(body.message);
  const agentId =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { agentId?: unknown }).agentId
      : undefined;
  if (typeof agentId !== "string" || agentId.length === 0) {
    return invalidHarnessRequest("agentId 必须是非空字符串");
  }

  await detectClaudeCode();
  const result = assignTask(workspaceId, taskId, agentId);
  if (!result.ok) return harnessError(result.error);
  return harnessOk({ task: result.value });
}
