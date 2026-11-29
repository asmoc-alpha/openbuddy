import { NextResponse } from "next/server";

import { jsonError } from "@/lib/api-errors";
import { dataRoot } from "@/lib/templates.server";
import { deleteGeneratedWidget } from "@/lib/widgets/generated.server";
import { GENERATED_WIDGET_ID } from "@openbuddy/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!GENERATED_WIDGET_ID.test(id)) {
    return jsonError("invalid-request", "id 不合法");
  }
  if (!deleteGeneratedWidget(dataRoot(), id)) {
    return jsonError("not-found", "没有这个组件");
  }
  return NextResponse.json({ id }, { headers: NO_STORE });
}
