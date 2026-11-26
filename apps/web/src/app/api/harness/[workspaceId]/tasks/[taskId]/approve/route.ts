import {
  harnessError,
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { approveTask } from "@/lib/harness.server";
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
  const decision =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { decision?: unknown }).decision
      : undefined;
  if (decision !== "approve" && decision !== "request-change") {
    return invalidHarnessRequest("decision 必须是 approve 或 request-change");
  }
  const noteField =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { note?: unknown }).note
      : undefined;
  const note = typeof noteField === "string" ? noteField : "";

  const result = approveTask(workspaceId, taskId, decision, note);
  if (!result.ok) return harnessError(result.error);
  return harnessOk({ task: result.value });
}
