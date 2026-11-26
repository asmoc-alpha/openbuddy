import type { ValidationIssue } from "../types/validation";
import type { Workspace } from "../types/workspace";

import { createIssue } from "./issues";

/** Reference integrity across actions, agents, dispatch, workflows, knowledge. */
export function checkReferences(workspace: Workspace): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const actionIds = new Set(workspace.actions.map((action) => action.id));
  const agentIds = new Set(workspace.agents.map((agent) => agent.id));
  const knowledgeIds = new Set(
    (workspace.knowledge ?? []).map((knowledge) => knowledge.id),
  );

  workspace.actions.forEach((action, index) => {
    const run = action.run;
    if (run.type === "invoke-agent" && !agentIds.has(run.agent)) {
      issues.push(
        createIssue(
          "dangling-reference",
          `/actions/${index}/run/agent`,
          `action "${action.id}" 引用了不存在的 agent "${run.agent}"`,
          "error",
          { refKind: "agent", ref: run.agent },
        ),
      );
    }
    if (run.type === "chain") {
      run.steps.forEach((step, stepIndex) => {
        if (!actionIds.has(step)) {
          issues.push(
            createIssue(
              "dangling-reference",
              `/actions/${index}/run/steps/${stepIndex}`,
              `action "${action.id}" 的 chain 步骤 "${step}" 不存在`,
              "error",
              { refKind: "action", ref: step },
            ),
          );
        }
      });
    }
  });

  (workspace.dispatch ?? []).forEach((rule, index) => {
    rule.assign.agents.forEach((agentId, agentIndex) => {
      if (!agentIds.has(agentId)) {
        issues.push(
          createIssue(
            "dangling-reference",
            `/dispatch/${index}/assign/agents/${agentIndex}`,
            `dispatch "${rule.id}" 引用了不存在的 agent "${agentId}"`,
            "error",
            { refKind: "agent", ref: agentId },
          ),
        );
      }
    });
    if (rule.assign.onComplete && !actionIds.has(rule.assign.onComplete)) {
      issues.push(
        createIssue(
          "dangling-reference",
          `/dispatch/${index}/assign/onComplete`,
          `dispatch "${rule.id}" 的 onComplete 动作 "${rule.assign.onComplete}" 不存在`,
          "error",
          { refKind: "action", ref: rule.assign.onComplete },
        ),
      );
    }
  });

  (workspace.workflows ?? []).forEach((workflow, index) => {
    workflow.steps.forEach((step, stepIndex) => {
      if (!actionIds.has(step)) {
        issues.push(
          createIssue(
            "dangling-reference",
            `/workflows/${index}/steps/${stepIndex}`,
            `workflow "${workflow.id}" 的步骤 "${step}" 不存在`,
            "error",
            { refKind: "action", ref: step },
          ),
        );
      }
    });
  });

  workspace.agents.forEach((agent, agentIndex) => {
    (agent.knowledge ?? []).forEach((knowledgeId, knowledgeIndex) => {
      if (!knowledgeIds.has(knowledgeId)) {
        issues.push(
          createIssue(
            "dangling-reference",
            `/agents/${agentIndex}/knowledge/${knowledgeIndex}`,
            `agent "${agent.id}" 引用了不存在的知识库 "${knowledgeId}"`,
            "error",
            { refKind: "knowledge", ref: knowledgeId },
          ),
        );
      }
    });
  });

  return issues;
}
