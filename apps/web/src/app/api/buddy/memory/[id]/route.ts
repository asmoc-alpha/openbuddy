import { jsonError, jsonOk } from "@/lib/api-errors";
import { dataRoot } from "@/lib/templates.server";
import { deleteMemoryNote } from "@/lib/buddy/memory.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!deleteMemoryNote(dataRoot(), id)) {
    return jsonError("not-found", "没有这条记忆");
  }
  return jsonOk({ id });
}
