import { statSync } from "node:fs";

import {
  TemplateRegistry,
  createWidgetRegistry,
  validateWorkspace,
  type TemplateManifest,
  type ValidationContext,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
  loadWorkspaceTemplates,
} from "@openbuddy/core/node";
import { widgetManifests } from "@openbuddy/widgets/manifests";

import {
  generatedWidgetsStamp,
  generatedWidgetManifests,
} from "./widgets/generated.server";

let registry: TemplateRegistry | null = null;
let registryStamp = "";
let context: ValidationContext | null = null;
let contextStamp = "";

/** What the sources last looked like on disk. */
function stampOf(root: string): string {
  const files = [...loadWorkspaceExamples(root), ...loadWorkspaceTemplates(root)];
  return files
    .map((source) => {
      const stats = statSync(source.file);
      return `${source.id}:${stats.mtimeMs}:${stats.size}`;
    })
    .join("|");
}

export function getValidationContext(): ValidationContext {
  // Installed agent widgets join the vocabulary as data: the stamp keeps a
  // long-lived process from serving a stale registry after an install.
  const stamp = `${stampOf(findRepoRoot())}#${generatedWidgetsStamp(dataRoot())}`;
  if (!context || stamp !== contextStamp) {
    context = {
      schema: loadWorkspaceSchema(findRepoRoot()),
      registry: createWidgetRegistry([
        ...widgetManifests,
        ...generatedWidgetManifests(dataRoot()),
      ]),
    };
    contextStamp = stamp;
  }
  return context;
}

export function getTemplateRegistry(): TemplateRegistry {
  const root = findRepoRoot();
  // A template edited while the server runs is picked up on the next request,
  // so a long-lived process does not have to be restarted for it.
  const stamp = stampOf(root);
  if (registry && stamp === registryStamp) return registry;
  const validationContext = getValidationContext();
  const manifests: TemplateManifest[] = [];

  const sources = [
    ...loadWorkspaceExamples(root),
    ...loadWorkspaceTemplates(root),
  ];
  for (const source of sources) {
    const result = validateWorkspace(source.raw, validationContext);
    if (!result.ok) continue;
    manifests.push({
      id: source.id,
      name: result.workspace.title,
      version: result.workspace.version,
      description: result.workspace.description,
      seed: result.workspace,
    });
  }

  registry = new TemplateRegistry(manifests);
  registryStamp = stamp;
  return registry;
}

export function dataRoot(): string {
  return (
    process.env.OPENBUDDY_DATA_DIR ??
    `${findRepoRoot()}/.openbuddy`
  );
}

export function instanceDirectory(instanceId: string): string {
  return `${dataRoot()}/workspaces/${instanceId}`;
}
