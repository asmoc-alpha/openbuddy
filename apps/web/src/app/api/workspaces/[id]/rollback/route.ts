import { jsonError, jsonOk, jsonServiceError } from "@/lib/api-errors";
import {
  parseRevision,
  readJsonObject,
  validInstanceId,
} from "@/lib/request-validation";
import { getWorkspaceService } from "@/lib/workspace-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!validInstanceId(id)) {
    return jsonError("not-found", "工作台不存在");
  }

  const service = getWorkspaceService(id);
  if (!service) {
    return jsonError("not-found", "工作台不存在");
  }

  const body = await readJsonObject(request);
  if (!body.ok) return jsonError("invalid-request", body.message);

  const parsed = parseRevision(body.value);
  if (!parsed.ok) return jsonError("invalid-request", parsed.message);

  const result = service.rollback(parsed.value);
  if (!result.ok) return jsonServiceError(result);
  return jsonOk({ snapshot: result.value });
}
