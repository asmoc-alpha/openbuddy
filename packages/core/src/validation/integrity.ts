import type { LayoutNode } from "../types/workspace";
import type { ValidationIssue } from "../types/validation";
import type { Workspace } from "../types/workspace";

import {
  walkPanels,
  walkRegionPanels,
  walkSplits,
} from "../layout/walk";
import { createIssue } from "./issues";

/**
 * Constraints JSON Schema cannot express: global id uniqueness, split size
 * arity, tabs active target, and chain cycles.
 */
export function checkIntegrity(workspace: Workspace): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenIds = new Map<string, string>();

  const registerId = (id: string, path: string, kind: string): void => {
    const firstPath = seenIds.get(id);
    if (firstPath) {
      issues.push(
        createIssue(
          "duplicate-id",
          path,
          `id "${id}" 与 ${firstPath} 重复`,
          "error",
          { id, kind, firstPath },
        ),
      );
      return;
    }
    seenIds.set(id, path);
  };

  workspace.actions.forEach((action, index) => {
    registerId(action.id, `/actions/${index}/id`, "action");
  });
  workspace.agents.forEach((agent, index) => {
    registerId(agent.id, `/agents/${index}/id`, "agent");
  });
  (workspace.dispatch ?? []).forEach((rule, index) => {
    registerId(rule.id, `/dispatch/${index}/id`, "dispatch");
  });
  (workspace.workflows ?? []).forEach((workflow, index) => {
    registerId(workflow.id, `/workflows/${index}/id`, "workflow");
  });
  (workspace.knowledge ?? []).forEach((knowledge, index) => {
    registerId(knowledge.id, `/knowledge/${index}/id`, "knowledge");
  });
  for (const visit of walkPanels(workspace.views.root)) {
    if (visit.panel.id) {
      registerId(visit.panel.id, `${visit.path}/id`, "panel");
    }
  }
  for (const visit of walkRegionPanels(workspace.views.regions)) {
    if (visit.panel.id) {
      registerId(visit.panel.id, `${visit.path}/id`, "surface");
    }
  }

  for (const split of walkSplits(workspace.views.root)) {
    if (split.sizeCount !== undefined && split.sizeCount !== split.childCount) {
      issues.push(
        createIssue(
          "split-sizes-arity",
          `${split.path}/sizes`,
          `sizes 数量 (${split.sizeCount}) 与 children 数量 (${split.childCount}) 不一致`,
          "error",
          { expected: split.childCount, actual: split.sizeCount },
        ),
      );
    }
  }

  const checkTabs = (node: LayoutNode, path: string): void => {
    if (node.type === "tabs") {
      if (node.active !== undefined) {
        const childIds = new Set(
          node.children
            .map((child) => child.id)
            .filter((id): id is string => id !== undefined),
        );
        if (!childIds.has(node.active)) {
          issues.push(
            createIssue(
              "tabs-active-missing",
              `${path}/active`,
              `tabs.active "${node.active}" 未指向任何子面板`,
              "error",
              { active: node.active },
            ),
          );
        }
      }
      return;
    }
    if (node.type === "split") {
      node.children.forEach((child, index) => {
        checkTabs(child, `${path}/children/${index}`);
      });
    }
  };
  checkTabs(workspace.views.root, "/views/root");

  issues.push(...checkChainCycles(workspace));
  return issues;
}

function checkChainCycles(workspace: Workspace): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const actionIndexes = new Map(
    workspace.actions.map((action, index) => [action.id, index]),
  );
  const state = new Map<string, "visiting" | "done">();

  const visit = (id: string, stack: string[]): void => {
    const action = workspace.actions[actionIndexes.get(id) ?? -1];
    if (!action || action.run.type !== "chain") return;
    if (state.get(id) === "visiting") {
      issues.push(
        createIssue(
          "chain-cycle",
          `/actions/${actionIndexes.get(id)}/run/steps`,
          `chain 存在循环: ${[...stack, id].join(" → ")}`,
          "error",
          { cycle: [...stack, id] },
        ),
      );
      return;
    }
    if (state.get(id) === "done") return;

    state.set(id, "visiting");
    for (const step of action.run.steps) {
      visit(step, [...stack, id]);
    }
    state.set(id, "done");
  };

  for (const action of workspace.actions) {
    if (!state.has(action.id)) visit(action.id, []);
  }
  return issues;
}
