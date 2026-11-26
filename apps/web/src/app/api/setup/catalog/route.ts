import { NextResponse } from "next/server";

import { setupCatalog } from "@/lib/setup-generation.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(setupCatalog(), {
    headers: { "Cache-Control": "no-store" },
  });
}
