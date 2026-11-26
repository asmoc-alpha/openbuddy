import { walkPanels } from "../layout/walk";
import type { Provenance, Workspace } from "../types/workspace";

interface Identified {
  id: string;
  provenance?: Provenance;
}

function stampAdded<T extends Identified>(
  currentItems: readonly T[],
  nextItems: T[],
  provenance: Provenance,
): void {
  const currentIds = new Set(currentItems.map((item) => item.id));
  for (const item of nextItems) {
    if (currentIds.has(item.id)) continue;
    // Server-provided provenance always wins over model-provided values.
    item.provenance = { ...provenance };
  }
}

/**
 * Stamps provenance on elements created by the edit. Existing elements are
 * never rewritten. Only AI-originated edits carry provenance in this round;
 * manual edits are attributed through the revision history instead.
 */
export function stampProvenance(
  current: Workspace,
  next: Workspace,
  provenance: Provenance,
): Workspace {
  const stamped = structuredClone(next);
  if (provenance.by !== "ai") return stamped;

  stampAdded(current.actions, stamped.actions, provenance);
  stampAdded(current.agents, stamped.agents, provenance);
  stampAdded(current.dispatch ?? [], stamped.dispatch ?? [], provenance);
  stampAdded(current.workflows ?? [], stamped.workflows ?? [], provenance);
  stampAdded(current.knowledge ?? [], stamped.knowledge ?? [], provenance);

  const currentPanelIds = new Set(
    walkPanels(current.views.root)
      .map((visit) => visit.panel.id)
      .filter((id): id is string => typeof id === "string"),
  );
  for (const visit of walkPanels(stamped.views.root)) {
    const id = visit.panel.id;
    if (!id || currentPanelIds.has(id)) continue;
    visit.panel.provenance = { ...provenance };
  }

  return stamped;
}
