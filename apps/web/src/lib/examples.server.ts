import { cache } from "react";

import {
  resolveWorkspaceLayout,
  validateWorkspace,
  walkPanels,
  type ResolveResult,
  type ValidationResult,
  type Workspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
} from "@openbuddy/core/node";
import { widgetRegistry } from "@openbuddy/widgets/manifests";

const repoRoot = findRepoRoot();
const schema = loadWorkspaceSchema(repoRoot);

export interface ExampleSummary {
  id: string;
  title: string;
  description?: string;
  version: string;
  revision: number;
  widgetCount: number;
  grantCount: number;
  ok: boolean;
}

export interface LoadedWorkspacePage {
  id: string;
  workspace: Workspace | null;
  validation: ValidationResult;
  resolved: ResolveResult | null;
}

export const listExamples = cache((): ExampleSummary[] => {
  return loadWorkspaceExamples(repoRoot).map((example) => {
    const result = validateWorkspace(example.raw, {
      schema,
      registry: widgetRegistry,
    });

    if (!result.ok) {
      const raw = example.raw as Partial<Workspace>;
      return {
        id: example.id,
        title: raw.title ?? example.id,
        description: raw.description,
        version: raw.version ?? "0.0.0",
        revision: raw.revision ?? 0,
        widgetCount: 0,
        grantCount: raw.grants?.length ?? 0,
        ok: false,
      };
    }

    return {
      id: example.id,
      title: result.workspace.title,
      description: result.workspace.description,
      version: result.workspace.version,
      revision: result.workspace.revision,
      widgetCount: walkPanels(result.workspace.views.root).length,
      grantCount: result.workspace.grants?.length ?? 0,
      ok: true,
    };
  });
});

export const getWorkspaceExample = cache(
  (id: string): LoadedWorkspacePage | null => {
    if (!/^[a-z0-9-]+$/.test(id)) return null;

    const example = loadWorkspaceExamples(repoRoot).find(
      (candidate) => candidate.id === id,
    );
    if (!example) return null;

    const validation = validateWorkspace(example.raw, {
      schema,
      registry: widgetRegistry,
    });

    if (!validation.ok) {
      return { id, workspace: null, validation, resolved: null };
    }

    return {
      id,
      workspace: validation.workspace,
      validation,
      resolved: resolveWorkspaceLayout(validation.workspace, widgetRegistry),
    };
  },
);
