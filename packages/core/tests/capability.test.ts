import { describe, expect, it } from "vitest";

import {
  checkActionCapabilities,
  concretePathsInParams,
  isBuiltinCapability,
  isCapabilityGranted,
  isPathGranted,
  opMatches,
  parseCapability,
  pathMatchesScope,
  type Workspace,
} from "@openbuddy/core";

describe("parseCapability", () => {
  it("splits op and scope", () => {
    const parsed = parseCapability("fs.write:docs/**");
    expect(parsed.op).toBe("fs.write");
    expect(parsed.segments).toEqual(["fs", "write"]);
    expect(parsed.scope).toBe("docs/**");
  });

  it("has no scope when omitted", () => {
    expect(parseCapability("git.diff").scope).toBeUndefined();
  });
});

describe("opMatches", () => {
  it("supports segment wildcards", () => {
    expect(opMatches("git.*", "git.diff")).toBe(true);
    expect(opMatches("git.*", "git.commit")).toBe(true);
    expect(opMatches("fs.*", "fs.read")).toBe(true);
  });

  it("requires segment arity to match", () => {
    expect(opMatches("git.*", "git")).toBe(false);
    expect(opMatches("git", "git.diff")).toBe(false);
  });

  it("matches exact ops only", () => {
    expect(opMatches("fs.read", "fs.read")).toBe(true);
    expect(opMatches("fs.read", "fs.write")).toBe(false);
  });
});

describe("pathMatchesScope", () => {
  it("matches across segments with **", () => {
    expect(pathMatchesScope("docs/brand/a.pptx", "docs/**")).toBe(true);
    expect(pathMatchesScope("docs/", "docs/**")).toBe(true);
    expect(pathMatchesScope("media/a.mp4", "docs/**")).toBe(false);
  });

  it("matches one segment with *", () => {
    expect(pathMatchesScope("media/demo.mp4", "media/*")).toBe(true);
    expect(pathMatchesScope("media/raw/demo.mp4", "media/*")).toBe(false);
  });
});

describe("grant checks", () => {
  it("treats path-scoped grants as satisfying op-level requests", () => {
    expect(isCapabilityGranted("fs.read", ["fs.read:docs/**"])).toBe(true);
    expect(isCapabilityGranted("fs.write", ["fs.read:docs/**"])).toBe(false);
  });

  it("supports wildcard grants", () => {
    expect(isCapabilityGranted("git.commit", ["git.*"])).toBe(true);
  });

  it("checks concrete paths against scopes", () => {
    expect(isPathGranted("docs/a.pptx", "fs.write", ["fs.write:docs/**"])).toBe(
      true,
    );
    expect(isPathGranted("repos/a.ts", "fs.write", ["fs.write:docs/**"])).toBe(
      false,
    );
    expect(isPathGranted("repos/a.ts", "fs.write", ["fs.write"])).toBe(true);
  });

  it("exempts kernel built-ins", () => {
    expect(isBuiltinCapability("workspace.edit")).toBe(true);
    expect(isCapabilityGranted("workspace.edit", [])).toBe(true);
  });
});

describe("concretePathsInParams", () => {
  it("skips templated paths", () => {
    expect(
      concretePathsInParams({ path: "docs/a.pptx", to: "docs/{{week}}/" }),
    ).toEqual([{ key: "path", path: "docs/a.pptx" }]);
  });
});

describe("checkActionCapabilities", () => {
  function workspace(partial: Partial<Workspace>): Workspace {
    return {
      version: "1.0.0",
      revision: 1,
      title: "t",
      views: { root: { type: "panel", widget: { widget: "file-list" } } },
      actions: [],
      agents: [],
      ...partial,
    } as Workspace;
  }

  it("rejects an action calling an ungranted capability", () => {
    const issues = checkActionCapabilities(
      workspace({
        grants: [],
        actions: [
          {
            id: "a",
            label: "a",
            run: {
              type: "call-capability",
              capability: "fs.write",
              params: {},
            },
          },
        ],
      }),
    );
    expect(issues.some((issue) => issue.code === "missing-grant")).toBe(true);
  });

  it("rejects concrete paths outside the granted scope", () => {
    const issues = checkActionCapabilities(
      workspace({
        grants: ["fs.write:docs/**"],
        actions: [
          {
            id: "a",
            label: "a",
            run: {
              type: "call-capability",
              capability: "fs.write",
              params: { path: "repos/a.ts" },
            },
          },
        ],
      }),
    );
    expect(issues.some((issue) => issue.code === "capability-path")).toBe(true);
  });

  it("requires agent.invoke for invoke-agent actions", () => {
    const issues = checkActionCapabilities(
      workspace({
        grants: ["fs.read"],
        agents: [],
        actions: [
          {
            id: "a",
            label: "a",
            run: { type: "invoke-agent", agent: "x", task: "t" },
          },
        ],
      }),
    );
    expect(
      issues.some(
        (issue) =>
          issue.code === "missing-grant" &&
          issue.details?.capability === "agent.invoke",
      ),
    ).toBe(true);
  });

  it("checks agent tools against grants", () => {
    const issues = checkActionCapabilities(
      workspace({
        grants: ["fs.read"],
        agents: [
          {
            id: "coder",
            name: "Coder",
            model: "test",
            tools: ["fs.read", "shell.run"],
          },
        ],
      }),
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.details?.capability).toBe("shell.run");
  });
});
