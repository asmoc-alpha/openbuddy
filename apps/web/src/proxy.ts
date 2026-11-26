import { NextResponse, type NextRequest } from "next/server";

import {
  guardRequest,
  parseAllowedHosts,
} from "@/lib/request-guard";

// Read once: the allowlist comes from the environment the server started with.
const ALLOWED_HOSTS = parseAllowedHosts(process.env.OPENBUDDY_ALLOWED_HOSTS);

/**
 * Runs before every route. Reading is allowed to anyone who can reach the
 * server; writing is allowed only from the app's own pages; and a Host that
 * is not on the allowlist gets nothing at all.
 */
export default function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  const verdict = guardRequest({
    method: request.method,
    host,
    requestOrigin: `${request.nextUrl.protocol}//${host ?? ""}`,
    origin: request.headers.get("origin"),
    fetchSite: request.headers.get("sec-fetch-site"),
    allowedHosts: ALLOWED_HOSTS,
  });
  if (verdict.ok) return NextResponse.next();
  return NextResponse.json(
    { error: { code: verdict.code, message: verdict.message } },
    { status: verdict.status },
  );
}
