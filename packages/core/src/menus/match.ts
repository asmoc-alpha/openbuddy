import type { EntityRef } from "../types/events";
import type { Action } from "../types/workspace";

/** e.g. `file/docs/q3.pptx`, `branch/feat-login`, `agent/reviewer`. */
export function menuSelectorForEntity(entity: EntityRef): string {
  switch (entity.kind) {
    case "file":
      return `file/${entity.path ?? ""}`;
    case "branch":
      return `branch/${entity.branch ?? ""}`;
    case "agent":
      return `agent/${entity.id ?? ""}`;
    case "rule":
      return `rule/${entity.id ?? ""}`;
    case "task":
      return `task/${entity.id ?? ""}`;
  }
}

function escapeRegexChar(char: string): string {
  return /[.*+?^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

/**
 * Menu globs intentionally let `*` cross `/`, so `file/*.pptx` matches nested
 * paths such as `file/docs/q3.pptx`.
 */
export function globMatches(pattern: string, selector: string): boolean {
  let source = "^";
  for (const char of pattern) {
    if (char === "*") {
      source += ".*";
    } else if (char === "?") {
      source += ".";
    } else {
      source += escapeRegexChar(char);
    }
  }
  source += "$";
  return new RegExp(source).test(selector);
}

export function actionMatchesContextMenu(
  action: Action,
  entity: EntityRef,
): boolean {
  const selector = menuSelectorForEntity(entity);
  return (action.menus ?? []).some((menu) => {
    if (!menu.startsWith("context:")) return false;
    return globMatches(menu.slice("context:".length), selector);
  });
}

/** Preserves action array order — the order the author/AI put them in. */
export function matchContextActions(
  actions: readonly Action[],
  entity: EntityRef,
): Action[] {
  return actions.filter((action) => actionMatchesContextMenu(action, entity));
}

export function toolbarActions(actions: readonly Action[], slot = "main"): Action[] {
  const target = `toolbar:${slot}`;
  return actions.filter((action) => (action.menus ?? []).includes(target));
}
