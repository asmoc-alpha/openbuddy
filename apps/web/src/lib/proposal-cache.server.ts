import type { WorkspaceEditProposal } from "@openbuddy/core";

export const PROPOSAL_TTL_MS = 10 * 60 * 1000;

interface CachedProposal {
  instanceId: string;
  proposal: WorkspaceEditProposal;
  expiresAt: number;
}

interface PersonalizationGlobals {
  proposals?: Map<string, CachedProposal>;
}

const holder = globalThis as unknown as {
  __openbuddyPersonalization?: PersonalizationGlobals;
};

function cache(): Map<string, CachedProposal> {
  const globals = (holder.__openbuddyPersonalization ??= {});
  globals.proposals ??= new Map();
  return globals.proposals;
}

export function cacheProposal(
  instanceId: string,
  proposal: WorkspaceEditProposal,
): void {
  cache().set(proposal.id, {
    instanceId,
    proposal,
    expiresAt: Date.now() + PROPOSAL_TTL_MS,
  });
}

export function getProposal(
  proposalId: string,
): { instanceId: string; proposal: WorkspaceEditProposal } | null {
  const entry = cache().get(proposalId);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    cache().delete(proposalId);
    return null;
  }
  return { instanceId: entry.instanceId, proposal: entry.proposal };
}

export function deleteProposal(proposalId: string): void {
  cache().delete(proposalId);
}

export function clearInstanceProposals(instanceId: string): void {
  for (const [id, entry] of cache()) {
    if (entry.instanceId === instanceId) cache().delete(id);
  }
}
