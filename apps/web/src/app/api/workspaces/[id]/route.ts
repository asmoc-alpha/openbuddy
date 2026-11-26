import { jsonError, jsonOk, jsonServiceError } from "@/lib/api-errors";
import { readJsonObject, validInstanceId } from "@/lib/request-validation";
import {
  discardWorkspace,
  getWorkspaceService,
  renameWorkspace,
} from "@/lib/workspace-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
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

  return jsonOk({ snapshot: service.snapshot() });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!validInstanceId(id)) {
    return jsonError("not-found", "工作台不存在");
  }
  const body = await readJsonObject(request);
  if (!body.ok) return jsonError("invalid-request", body.message);
  if (typeof body.value.title !== "string") {
    return jsonError("invalid-request", "title 必须是字符串");
  }

  const result = renameWorkspace(id, body.value.title.trim());
  return result.ok
    ? jsonOk({ snapshot: result.value })
    : jsonServiceError(result);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!validInstanceId(id) || discardWorkspace(id) === "not-found") {
    return jsonError("not-found", "工作台不存在");
  }
  return jsonOk({ id });
}
