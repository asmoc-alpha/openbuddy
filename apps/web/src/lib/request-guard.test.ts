import { describe, expect, it } from "vitest";

import {
  DEFAULT_ALLOWED_HOSTS,
  guardRequest,
  hostnameOf,
  isJsonContentType,
  parseAllowedHosts,
} from "./request-guard";

const ours = {
  host: "localhost:3000",
  requestOrigin: "http://localhost:3000",
};

describe("hostnameOf", () => {
  it("takes the port off and lower-cases what is left", () => {
    expect(hostnameOf("localhost:3000")).toBe("localhost");
    expect(hostnameOf("127.0.0.1:3000")).toBe("127.0.0.1");
    expect(hostnameOf("192.168.1.204")).toBe("192.168.1.204");
    expect(hostnameOf("LOCALHOST")).toBe("localhost");
  });

  it("reads an IPv6 literal with or without its brackets", () => {
    expect(hostnameOf("[::1]:3000")).toBe("::1");
    expect(hostnameOf("[::1]")).toBe("::1");
  });

  it("gives null for nothing", () => {
    expect(hostnameOf(null)).toBeNull();
    expect(hostnameOf("")).toBeNull();
    expect(hostnameOf("   ")).toBeNull();
  });
});

describe("parseAllowedHosts", () => {
  it("always includes the loopback names", () => {
    expect(parseAllowedHosts(undefined)).toEqual([...DEFAULT_ALLOWED_HOSTS]);
  });

  it("adds what the environment names, without ports or repeats", () => {
    expect(
      parseAllowedHosts(" 192.168.1.204:3000, ,localhost,10.0.0.2 "),
    ).toEqual(["localhost", "127.0.0.1", "::1", "192.168.1.204", "10.0.0.2"]);
  });
});

describe("guardRequest", () => {
  it("lets a page and a same-origin write through", () => {
    expect(guardRequest({ method: "GET", ...ours })).toEqual({ ok: true });
    expect(
      guardRequest({ method: "POST", ...ours, origin: ours.requestOrigin }),
    ).toEqual({ ok: true });
    expect(
      guardRequest({
        method: "POST",
        ...ours,
        origin: ours.requestOrigin,
        fetchSite: "same-origin",
      }),
    ).toEqual({ ok: true });
  });

  it("lets a request with no browser headers through, as a script would send", () => {
    expect(guardRequest({ method: "POST", ...ours })).toEqual({ ok: true });
    expect(
      guardRequest({ method: "PUT", ...ours, fetchSite: "none" }),
    ).toEqual({ ok: true });
  });

  it("refuses a Host that is not on the allowlist, whatever the method", () => {
    // The shape DNS rebinding has: the attacker's own name as the Host, and
    // an Origin that matches it.
    const rebound = {
      host: "attacker.example:3000",
      requestOrigin: "http://attacker.example:3000",
      origin: "http://attacker.example:3000",
    };
    expect(guardRequest({ method: "GET", ...rebound })).toMatchObject({
      ok: false,
      code: "host-not-allowed",
    });
    expect(guardRequest({ method: "POST", ...rebound })).toMatchObject({
      ok: false,
      code: "host-not-allowed",
    });
    expect(guardRequest({ method: "GET", host: null, requestOrigin: "" })).toMatchObject({
      ok: false,
      code: "host-not-allowed",
    });
  });

  it("accepts a Host the environment added", () => {
    expect(
      guardRequest({
        method: "GET",
        host: "192.168.1.204:3000",
        requestOrigin: "http://192.168.1.204:3000",
        allowedHosts: parseAllowedHosts("192.168.1.204"),
      }),
    ).toEqual({ ok: true });
  });

  it("refuses a write another site asked for", () => {
    expect(
      guardRequest({
        method: "POST",
        ...ours,
        origin: "https://unrelated.example",
        fetchSite: "cross-site",
      }),
    ).toMatchObject({ ok: false, status: 403, code: "cross-site-write" });
  });

  it("refuses a write from another port on the same machine", () => {
    expect(
      guardRequest({
        method: "POST",
        ...ours,
        origin: "http://localhost:3001",
        fetchSite: "same-site",
      }),
    ).toMatchObject({ ok: false, code: "cross-site-write" });
  });

  it("refuses a cross-site write even when no Origin was sent", () => {
    expect(
      guardRequest({ method: "DELETE", ...ours, fetchSite: "cross-site" }),
    ).toMatchObject({ ok: false, code: "cross-site-write" });
  });

  it("does not refuse a read from another site: the browser already does", () => {
    expect(
      guardRequest({
        method: "GET",
        ...ours,
        origin: "https://unrelated.example",
        fetchSite: "cross-site",
      }),
    ).toEqual({ ok: true });
  });
});

describe("isJsonContentType", () => {
  it("accepts JSON, with or without a charset", () => {
    expect(isJsonContentType("application/json")).toBe(true);
    expect(isJsonContentType("application/json; charset=utf-8")).toBe(true);
    expect(isJsonContentType("Application/JSON")).toBe(true);
  });

  it("refuses what another site can send without a preflight", () => {
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType("text/plain;charset=UTF-8")).toBe(false);
    expect(isJsonContentType("multipart/form-data; boundary=x")).toBe(false);
    expect(isJsonContentType("application/x-www-form-urlencoded")).toBe(false);
    expect(isJsonContentType(null)).toBe(false);
  });
});
