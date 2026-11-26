import type { Operation } from "fast-json-patch";
import { describe, expect, it } from "vitest";

import {
  checkEditPolicy,
  MAX_PATCH_OPERATIONS,
} from "@openbuddy/core";

import { lightOfficeWorkspace } from "./helpers";

function replace(path: string, value: unknown = true): Operation {
  return { op: "replace", path, value };
}

function add(path: string, value: unknown = true): Operation {
  return { op: "add", path, value };
}

describe("checkEditPolicy", () => {
  it("blocks AI from touching grants and system-owned paths", () => {
    const paths = [
      "/grants",
      "/grants/0",
      "/grants/-",
      "/revision",
      "/updatedAt",
      "/editedBy",
      "/id",
      "/baseTemplate",
      "/version",
      "/$schema",
    ];
    for (const path of paths) {
      const result = checkEditPolicy([replace(path)], "ai");
      expect(result.ok, path).toBe(false);
      expect(result.errors.some((issue) => issue.code === "policy-violation")).toBe(
        true,
      );
    }
  });

  it("blocks whole-document replacement", () => {
    expect(checkEditPolicy([replace("", {})], "ai").ok).toBe(false);
  });

  it("blocks AI move/copy operations", () => {
    expect(
      checkEditPolicy(
        [{ from: "/title", op: "move", path: "/title" }],
        "ai",
      ).ok,
    ).toBe(false);
    expect(
      checkEditPolicy(
        [{ from: "/title", op: "copy", path: "/title" }],
        "ai",
      ).ok,
    ).toBe(false);
  });

  it("blocks AI whole-collection replacement", () => {
    for (const path of ["/actions", "/agents", "/views"]) {
      const result = checkEditPolicy([replace(path, [])], "ai");
      expect(result.ok, path).toBe(false);
    }
  });

  it("allows structural layout replacement only when opted in", () => {
    const patch = [
      replace("/views/root", {
        type: "panel",
        id: "only",
        widget: { widget: "file-list", props: {} },
      }),
    ];
    expect(checkEditPolicy(patch, "ai").ok).toBe(false);
    expect(
      checkEditPolicy(patch, "ai", { allowStructuralLayout: true }).ok,
    ).toBe(true);

    const grants = [replace("/grants", ["fs.*"])];
    expect(
      checkEditPolicy(grants, "ai", { allowStructuralLayout: true }).ok,
    ).toBe(false);
  });

  it("blocks AI from editing approval limits", () => {
    const result = checkEditPolicy(
      [replace("/agents/0/limits/approval", "auto")],
      "ai",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.some((issue) => issue.path.includes("approval"))).toBe(
      true,
    );
  });

  it("blocks AI from adding an agent with approval auto", () => {
    const current = lightOfficeWorkspace();
    const candidate = lightOfficeWorkspace();
    candidate.agents.push({
      id: "sneaky",
      name: "Sneaky",
      model: "glm-4.7",
      limits: { approval: "auto" },
    });

    const result = checkEditPolicy([add("/agents/-", {})], "ai", {
      current,
      candidate,
    });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((issue) => issue.message.includes("审批档位")),
    ).toBe(true);
  });

  it("allows pre-existing auto agents when an unrelated edit is made", () => {
    const current = lightOfficeWorkspace();
    const result = checkEditPolicy([replace("/title", "改名")], "ai", {
      current,
      candidate: current,
    });
    expect(result.ok).toBe(true);
  });

  it("allows benign AI paths and settings/title edits", () => {
    const result = checkEditPolicy(
      [replace("/settings/accentColor", "#0ea5e9"), replace("/title", "新名字")],
      "ai",
    );
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("does not false-positive on path prefixes", () => {
    expect(checkEditPolicy([replace("/agentsX/foo", 1)], "ai").ok).toBe(true);
  });

  it("blocks manual grants edits unless explicitly allowed", () => {
    expect(checkEditPolicy([replace("/grants/0", "fs.*")], "manual").ok).toBe(
      false,
    );
    expect(
      checkEditPolicy([replace("/grants/0", "fs.*")], "manual", {
        allowProtected: true,
      }).ok,
    ).toBe(true);
  });

  it("skips protected paths for system edits", () => {
    expect(
      checkEditPolicy([replace("/revision", 42)], "system").ok,
    ).toBe(true);
  });

  it("enforces operation and size limits", () => {
    const tooMany: Operation[] = Array.from(
      { length: MAX_PATCH_OPERATIONS + 1 },
      (_, index) => replace(`/title`, index),
    );
    expect(checkEditPolicy(tooMany, "ai").ok).toBe(false);

    const oversized = [replace("/title", "x".repeat(110 * 1024))];
    expect(checkEditPolicy(oversized, "ai").ok).toBe(false);
  });

  it("rejects empty patches", () => {
    expect(checkEditPolicy([], "ai").ok).toBe(false);
  });
});
