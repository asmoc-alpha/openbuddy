import { describe, expect, it } from "vitest";

import {
  fillTaskTemplate,
  globMatches,
  matchContextActions,
  menuSelectorForEntity,
  toolbarActions,
  type EntityRef,
} from "@openbuddy/core";

import { codingWorkspace, lightOfficeWorkspace } from "./helpers";

const pptx: EntityRef = { kind: "file", path: "docs/2026/q3.pptx" };
const docx: EntityRef = { kind: "file", path: "docs/2026/q3.docx" };

describe("menuSelectorForEntity", () => {
  it("builds file and branch selectors", () => {
    expect(menuSelectorForEntity(pptx)).toBe("file/docs/2026/q3.pptx");
    expect(menuSelectorForEntity({ kind: "branch", branch: "feat-login" })).toBe(
      "branch/feat-login",
    );
  });
});

describe("globMatches", () => {
  it("lets * cross path separators", () => {
    expect(globMatches("file/*.pptx", "file/docs/2026/q3.pptx")).toBe(true);
    expect(globMatches("file/*.pptx", "file/docs/2026/q3.docx")).toBe(false);
    expect(globMatches("*", "anything/at/all")).toBe(true);
  });
});

describe("matchContextActions", () => {
  it("lists pptx-specific actions plus the AI customizer in order", () => {
    const workspace = lightOfficeWorkspace();
    expect(matchContextActions(workspace.actions, pptx).map((a) => a.id)).toEqual(
      ["polish-deck", "speaker-notes", "tidy-folder", "export-pdf", "ai-customize-menu"],
    );
  });

  it("omits pptx-only actions for docx", () => {
    const workspace = lightOfficeWorkspace();
    expect(matchContextActions(workspace.actions, docx).map((a) => a.id)).toEqual(
      ["tidy-folder", "ai-customize-menu"],
    );
  });

  it("matches coding actions for files and branches", () => {
    const workspace = codingWorkspace();
    expect(
      matchContextActions(workspace.actions, {
        kind: "file",
        path: "repos/main/src/a.ts",
      }).map((a) => a.id),
    ).toEqual(["fix-lint", "ai-customize-menu"]);
    expect(
      matchContextActions(workspace.actions, {
        kind: "branch",
        branch: "feat-login",
      }).map((a) => a.id),
    ).toEqual(["request-review", "ai-customize-menu"]);
  });

  it("separates toolbar actions", () => {
    const workspace = codingWorkspace();
    expect(toolbarActions(workspace.actions).map((a) => a.id)).toEqual([
      "run-tests",
    ]);
  });
});

describe("fillTaskTemplate", () => {
  it("substitutes entity fields", () => {
    expect(
      fillTaskTemplate("重排 {{entity.path}},类型 {{entity.kind}}", pptx),
    ).toBe("重排 docs/2026/q3.pptx,类型 file");
  });

  it("leaves unknown placeholders intact", () => {
    expect(fillTaskTemplate("归档到 {{week}}/{{entity.path}}", pptx)).toBe(
      "归档到 {{week}}/docs/2026/q3.pptx",
    );
  });
});
