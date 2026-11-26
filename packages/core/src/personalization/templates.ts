import type { Workspace } from "../types/workspace";

export interface TemplateManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  /** Must be a workspace that passed the validation chain. */
  seed: Workspace;
}

export interface InstantiatedTemplate {
  template: { id: string; name: string; version: string };
  workspace: Workspace;
}

export function templateMajor(version: string): string {
  return version.split(".")[0] ?? "1";
}

export class TemplateRegistry {
  private readonly byId = new Map<string, TemplateManifest>();

  constructor(templates: readonly TemplateManifest[]) {
    for (const template of templates) {
      if (this.byId.has(template.id)) {
        throw new Error(`duplicate template id: ${template.id}`);
      }
      this.byId.set(template.id, template);
    }
  }

  get(id: string): TemplateManifest | undefined {
    return this.byId.get(id);
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  list(): TemplateManifest[] {
    return [...this.byId.values()];
  }
}

/**
 * Instantiates a template into a user workspace. The manifest seed is never
 * mutated; revision keeps the template's original numbering.
 */
export function instantiateTemplate(
  template: TemplateManifest,
  instanceId: string,
  createdAt: string,
): InstantiatedTemplate {
  const workspace = structuredClone(template.seed);
  workspace.id = instanceId;
  workspace.baseTemplate = `${template.id}@${templateMajor(template.version)}`;
  workspace.editedBy = "system";
  workspace.updatedAt = createdAt;

  return {
    template: {
      id: template.id,
      name: template.name,
      version: template.version,
    },
    workspace,
  };
}
