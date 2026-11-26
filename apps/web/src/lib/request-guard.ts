/**
 * Who may talk to this server.
 *
 * The app holds a model key and can spend it, so it is meant to be reached
 * from this machine. Two things are refused before any route runs:
 *
 *  - a request whose Host is not one of ours. A page on another site cannot
 *    make the browser send a Host of its choosing — unless it is DNS
 *    rebinding, where its own domain name resolves to this machine and shows
 *    up as the Host. An allowlist closes that.
 *  - a write that another site asked the browser to make. Reading across
 *    sites is already blocked by the browser; writing is not.
 *
 * There is no sign-in. Anyone who can reach the port has the run of the
 * place, which is why the server listens on this machine only by default.
 */

export const DEFAULT_ALLOWED_HOSTS: readonly string[] = [
  "localhost",
  "127.0.0.1",
  "::1",
];

const SAFE_METHODS: readonly string[] = ["GET", "HEAD", "OPTIONS"];

/** A Host without its port. IPv6 brackets come off, so `[::1]` and `::1` match. */
export function hostnameOf(host: string | null | undefined): string | null {
  const value = host?.trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end === -1 ? value.slice(1) : value.slice(1, end);
  }
  return value.split(":")[0] || null;
}

/** The default allowlist plus whatever `OPENBUDDY_ALLOWED_HOSTS` names. */
export function parseAllowedHosts(raw: string | undefined | null): string[] {
  const extra = (raw ?? "")
    .split(",")
    .map((item) => hostnameOf(item))
    .filter((item): item is string => item !== null);
  return [...new Set([...DEFAULT_ALLOWED_HOSTS, ...extra])];
}

export interface GuardRequest {
  method: string;
  /** The Host header as sent, port included. */
  host: string | null;
  /** Where the request was addressed to, as `scheme://host[:port]`. */
  requestOrigin: string;
  /** The Origin header, when a browser sent one. */
  origin?: string | null;
  /** Sec-Fetch-Site, when a browser sent one. */
  fetchSite?: string | null;
  allowedHosts?: readonly string[];
}

export type GuardVerdict =
  | { ok: true }
  | {
      ok: false;
      status: 403;
      code: "host-not-allowed" | "cross-site-write";
      message: string;
    };

export function guardRequest(request: GuardRequest): GuardVerdict {
  const allowed = request.allowedHosts ?? DEFAULT_ALLOWED_HOSTS;
  const hostname = hostnameOf(request.host);
  if (!hostname || !allowed.includes(hostname)) {
    return {
      ok: false,
      status: 403,
      code: "host-not-allowed",
      message: `不接受发往 ${request.host || "(无主机名)"} 的请求`,
    };
  }

  if (SAFE_METHODS.includes(request.method.toUpperCase())) return { ok: true };

  if (request.fetchSite === "cross-site") {
    return {
      ok: false,
      status: 403,
      code: "cross-site-write",
      message: "不接受别的网站发起的写请求",
    };
  }
  // A browser names where a cross-origin write came from; the same origin is
  // the only one that matches the address the request was sent to.
  if (request.origin && request.origin !== request.requestOrigin) {
    return {
      ok: false,
      status: 403,
      code: "cross-site-write",
      message: `不接受来自 ${request.origin} 的写请求`,
    };
  }
  return { ok: true };
}

/**
 * A JSON body only under the JSON content type. `text/plain` is one of the
 * types another site can send without the browser asking first, so a route
 * that accepted it would accept a forged request.
 */
export function isJsonContentType(value: string | null | undefined): boolean {
  return /^application\/json\s*(;|$)/i.test(value ?? "");
}
