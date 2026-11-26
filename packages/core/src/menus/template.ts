import type { EntityRef } from "../types/events";

const ENTITY_KEYS = new Set<keyof EntityRef>([
  "kind",
  "path",
  "branch",
  "id",
  "name",
  "mime",
]);

/**
 * Fill `{{entity.path}}`-style placeholders. Unknown placeholders are left
 * intact so execution-time contexts can still provide them.
 */
export function fillTaskTemplate(template: string, entity: EntityRef): string {
  return template.replace(
    /\{\{\s*entity\.([a-zA-Z]+)\s*\}\}/g,
    (match, key: string) => {
      if (!ENTITY_KEYS.has(key as keyof EntityRef)) return match;
      const value = entity[key as keyof EntityRef];
      return typeof value === "string" ? value : match;
    },
  );
}

export function hasUnfilledPlaceholders(value: string): boolean {
  return /\{\{[^}]+\}\}/.test(value);
}
