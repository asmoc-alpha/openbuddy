import { jsonError, jsonOk, jsonServiceError } from "@/lib/api-errors";
import { readJsonObject, validInstanceId } from "@/lib/request-validation";
import {
  discardWorkspace,
  getWorkspaceService,
  markWorkspaceHome,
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
  const value = body.value as { title?: unknown; home?: unknown };

  // Two unrelated edits share this route: a new name (a revision) and the
  // home mark (bookkeeping). Exactly one at a time.
  if (typeof value.home === "boolean" && typeof value.title === "string") {
    return jsonError("invalid-request", "请求体要带 title 或 home,且只带其中一个");
  }
  if (typeof value.home === "boolean") {
    const marked = markWorkspaceHome(id, value.home);
    return marked.ok ? jsonOk(marked.value) : jsonServiceError(marked);
  }

  if (typeof value.title === "string") {
    const result = renameWorkspace(id, value.title.trim());
    return result.ok
      ? jsonOk({ snapshot: result.value })
      : jsonServiceError(result);
  }

  return jsonError("invalid-request", "请求体要带 title 或 home,且只带其中一个");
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
