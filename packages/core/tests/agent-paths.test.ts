import { describe, expect, it } from "vitest";

import {
  checkAllowedRoot,
  checkWorkingDirectory,
  containsDataDirectory,
  isWithin,
  normalizePath,
} from "@openbuddy/core";
import { parseAgentSettings } from "@openbuddy/core";

const rules = {
  home: "/Users/mo",
  dataDirectory: "/Users/mo/Documents/code/openbuddy/.openbuddy",
};
const roots = ["/Users/mo/Documents/code", "/srv/site"];

describe("normalizePath", () => {
  it("expands ~, drops the trailing slash and collapses dots", () => {
    expect(normalizePath("~/projects/x/", rules.home)).toBe(
      "/Users/mo/projects/x",
    );
    expect(normalizePath("/a/./b/../c", rules.home)).toBe("/a/c");
    expect(normalizePath("~", rules.home)).toBe("/Users/mo");
    expect(normalizePath("/", rules.home)).toBe("/");
    expect(normalizePath("/a//b", rules.home)).toBe("/a/b");
  });

  it("pads what is not an absolute path", () => {
    expect(normalizePath("projects/x", rules.home)).toBeNull();
    expect(normalizePath("", rules.home)).toBeNull();
    expect(normalizePath("   ", rules.home)).toBeNull();
  });
});

describe("isWithin", () => {
  it("is true for the directory itself and what lies under it, and for nothing that merely shares a prefix", () => {
    expect(isWithin("/a/b", "/a/b")).toBe(true);
    expect(isWithin("/a/b/c/d", "/a/b")).toBe(true);
    expect(isWithin("/a/bc", "/a/b")).toBe(false);
    expect(isWithin("/a", "/a/b")).toBe(false);
    expect(isWithin("/anything", "/")).toBe(true);
  });
});

describe("checkAllowedRoot", () => {
  it("accepts a specific directory, even one that has OpenBuddy's data inside it", () => {
    expect(checkAllowedRoot("/Users/mo/Documents/code", rules)).toEqual({
      ok: true,
      path: "/Users/mo/Documents/code",
    });
    expect(
      containsDataDirectory("/Users/mo/Documents/code", rules),
    ).toBe(true);
  });

  it("refuses the disk, the home directory and anything above it", () => {
    for (const broad of ["/", "/Users", "/Users/mo", "~"]) {
      expect(checkAllowedRoot(broad, rules)).toMatchObject({
        ok: false,
        code: "too-broad",
      });
    }
  });

  it("refuses OpenBuddy's own data, and anything inside it", () => {
    for (const own of [
      "/Users/mo/Documents/code/openbuddy/.openbuddy",
      "/Users/mo/Documents/code/openbuddy/.openbuddy/workspaces/x",
    ]) {
      expect(checkAllowedRoot(own, rules)).toMatchObject({
        ok: false,
        code: "protected",
      });
    }
  });

  it("refuses what is not an absolute path", () => {
    expect(checkAllowedRoot("code", rules)).toMatchObject({
      ok: false,
      code: "not-absolute",
    });
  });
});

describe("checkWorkingDirectory", () => {
  it("accepts a root and a directory under one", () => {
    expect(checkWorkingDirectory("/Users/mo/Documents/code", rules, roots)).toEqual({
      ok: true,
      path: "/Users/mo/Documents/code",
    });
    expect(
      checkWorkingDirectory("~/Documents/code/openbuddy/apps/web", rules, roots),
    ).toEqual({ ok: true, path: "/Users/mo/Documents/code/openbuddy/apps/web" });
  });

  it("refuses a directory no root covers, even next to one", () => {
    expect(
      checkWorkingDirectory("/Users/mo/Documents/other", rules, roots),
    ).toMatchObject({ ok: false, code: "not-allowed" });
    expect(
      checkWorkingDirectory("/srv/site-uploads", rules, roots),
    ).toMatchObject({ ok: false, code: "not-allowed" });
  });

  it("refuses the disk, home and OpenBuddy's data even when a root covers them", () => {
    const generous = ["/Users/mo", "/srv"];
    expect(checkWorkingDirectory("/Users/mo", rules, generous)).toMatchObject({
      ok: false,
      code: "too-broad",
    });
    expect(
      checkWorkingDirectory(
        "/Users/mo/Documents/code/openbuddy/.openbuddy/workspaces",
        rules,
        generous,
      ),
    ).toMatchObject({ ok: false, code: "protected" });
  });

  it("does not climb out of a root with ..", () => {
    expect(
      checkWorkingDirectory("/Users/mo/Documents/code/../other", rules, roots),
    ).toMatchObject({ ok: false, code: "not-allowed" });
  });

  it("is honest about the directory that was checked", () => {
    // A symlink is resolved before this runs; what comes back is what was checked.
    const result = checkWorkingDirectory("/srv/site///a/", rules, roots);
    expect(result).toEqual({ ok: true, path: "/srv/site/a" });
  });
});

describe("parseAgentSettings", () => {
  it("starts from nothing", () => {
    expect(parseAgentSettings(undefined)).toEqual({ settings: {}, issues: [] });
  });

  it("reads what is well formed and drops what is not, saying so", () => {
    const { settings, issues } = parseAgentSettings({
      allowedDirectories: ["/a", " ", 7, "/b"],
      workspaces: {
        ws: { workingDirectory: "/a/x" },
        broken: { nope: true },
      },
    });
    expect(settings.allowedDirectories).toEqual(["/a", "/b"]);
    expect(settings.workspaces).toEqual({ ws: { workingDirectory: "/a/x" } });
    expect(issues).toHaveLength(2);
  });

  it("reports a file that is not an object instead of failing", () => {
    expect(parseAgentSettings([1, 2]).issues).toEqual([
      "Agent 设置文件必须是 JSON 对象",
    ]);
  });
});
