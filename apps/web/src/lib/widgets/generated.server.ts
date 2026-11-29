import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  generatedWidgetManifest,
  parseGeneratedWidget,
  type GeneratedWidgetSpec,
} from "@openbuddy/core";

import { widgetManifests } from "@openbuddy/widgets/manifests";

/**
 * Agent-installed widgets, one spec per file under `<dataRoot>/widgets/`.
 * Specs are data: validation and rendering need no rebuild, and a spec that
 * no longer parses is skipped, not fatal.
 *
 * The data root comes in as a parameter so this module stays importable from
 * `templates.server.ts` without a cycle.
 */

const SPEC_SUFFIX = ".json";

export function widgetsDirectory(dataRoot: string): string {
  return path.join(dataRoot, "widgets");
}

function specFile(dataRoot: string, id: string): string {
  return path.join(widgetsDirectory(dataRoot), `${id}${SPEC_SUFFIX}`);
}

/** Changes whenever the installed set or any file changes. */
export function generatedWidgetsStamp(dataRoot: string): string {
  const directory = widgetsDirectory(dataRoot);
  if (!existsSync(directory)) return "none";
  try {
    return readdirSync(directory)
      .filter((name) => name.endsWith(SPEC_SUFFIX))
      .map((name) => {
        const stats = statSync(path.join(directory, name));
        return `${name}:${Math.round(stats.mtimeMs)}`;
      })
      .join("|");
  } catch {
    return "error";
  }
}

export function listGeneratedWidgets(
  dataRoot: string,
): GeneratedWidgetSpec[] {
  const directory = widgetsDirectory(dataRoot);
  if (!existsSync(directory)) return [];
  const specs: GeneratedWidgetSpec[] = [];
  for (const name of readdirSync(directory)) {
    if (!name.endsWith(SPEC_SUFFIX)) continue;
    try {
      const parsed = parseGeneratedWidget(
        JSON.parse(readFileSync(path.join(directory, name), "utf8")),
      );
      if (parsed.ok) specs.push(parsed.spec);
    } catch {
      // A spec a hand edited into nonsense is skipped; the rest keep working.
    }
  }
  return specs.sort((left, right) => left.id.localeCompare(right.id));
}

export function readGeneratedWidget(
  dataRoot: string,
  id: string,
): GeneratedWidgetSpec | null {
  try {
    const parsed = parseGeneratedWidget(
      JSON.parse(readFileSync(specFile(dataRoot, id), "utf8")),
    );
    return parsed.ok ? parsed.spec : null;
  } catch {
    return null;
  }
}

export type InstallResult =
  | { ok: true; spec: GeneratedWidgetSpec }
  | { ok: false; issues: string[] };

export function installGeneratedWidget(
  dataRoot: string,
  input: unknown,
): InstallResult {
  const parsed = parseGeneratedWidget(input);
  if (!parsed.ok) return { ok: false, issues: parsed.issues };
  const spec = parsed.spec;
  // The gen- prefix already keeps ids apart from the built-in vocabulary;
  // reinstalling the same id replaces its spec.
  if (widgetManifests.some((manifest) => manifest.name === spec.id)) {
    return { ok: false, issues: [`${spec.id} 与内置插件重名`] };
  }
  const directory = widgetsDirectory(dataRoot);
  mkdirSync(directory, { recursive: true });
  const target = specFile(dataRoot, spec.id);
  const temporary = `${target}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
  renameSync(temporary, target);
  return { ok: true, spec };
}

export function deleteGeneratedWidget(dataRoot: string, id: string): boolean {
  const file = specFile(dataRoot, id);
  if (!existsSync(file)) return false;
  unlinkSync(file);
  return true;
}

/** For the vocabulary: the manifests installed specs contribute. */
export function generatedWidgetManifests(
  dataRoot: string,
): ReturnType<typeof generatedWidgetManifest>[] {
  return listGeneratedWidgets(dataRoot).map((spec) =>
    generatedWidgetManifest(spec),
  );
}
