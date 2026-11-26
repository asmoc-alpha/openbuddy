import { describe, expect, it } from "vitest";

import {
  instantiateTemplate,
  TemplateRegistry,
  templateMajor,
  type TemplateManifest,
} from "@openbuddy/core";

import { lightOfficeWorkspace } from "./helpers";

function manifest(): TemplateManifest {
  const seed = lightOfficeWorkspace();
  return {
    id: "light-office",
    name: seed.title,
    version: seed.version,
    description: seed.description,
    seed,
  };
}

describe("templateMajor", () => {
  it("extracts the major version", () => {
    expect(templateMajor("1.2.0")).toBe("1");
    expect(templateMajor("12.0.0")).toBe("12");
  });
});

describe("instantiateTemplate", () => {
  it("deep-clones the seed and applies lineage", () => {
    const template = manifest();
    const { workspace, template: lineage } = instantiateTemplate(
      template,
      "my-office",
      "2026-11-18T10:00:00Z",
    );

    expect(workspace.id).toBe("my-office");
    expect(workspace.baseTemplate).toBe("light-office@1");
    expect(workspace.editedBy).toBe("system");
    expect(workspace.updatedAt).toBe("2026-11-18T10:00:00Z");
    expect(workspace.revision).toBe(template.seed.revision);
    expect(lineage).toEqual({
      id: "light-office",
      name: template.name,
      version: template.version,
    });

    workspace.title = "改了";
    expect(template.seed.title).not.toBe("改了");
  });
});

describe("TemplateRegistry", () => {
  it("registers, lists and rejects duplicates", () => {
    const template = manifest();
    const registry = new TemplateRegistry([template]);
    expect(registry.get("light-office")).toBe(template);
    expect(registry.has("nope")).toBe(false);
    expect(registry.list()).toHaveLength(1);

    expect(() => new TemplateRegistry([template, template])).toThrow(
      /duplicate template id/,
    );
  });
});
