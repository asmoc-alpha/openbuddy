import type { WorkspaceEditProposal } from "../types/personalization";

/**
 * 服务端生成的提案缓存(10 分钟 TTL)。提案由服务端生成,apply 前重跑校验;
 * 客户端不能直接提交任意 patch。实例化进 cordis 服务,不再挂 globalThis。
 */

export const PROPOSAL_TTL_MS = 10 * 60 * 1000;

interface CachedProposal {
  instanceId: string;
  proposal: WorkspaceEditProposal;
  expiresAt: number;
}

export class ProposalCache {
  private readonly entries = new Map<string, CachedProposal>();

  cache(instanceId: string, proposal: WorkspaceEditProposal): void {
    this.entries.set(proposal.id, {
      instanceId,
      proposal,
      expiresAt: Date.now() + PROPOSAL_TTL_MS,
    });
  }

  get(
    proposalId: string,
  ): { instanceId: string; proposal: WorkspaceEditProposal } | null {
    const entry = this.entries.get(proposalId);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.entries.delete(proposalId);
      return null;
    }
    return { instanceId: entry.instanceId, proposal: entry.proposal };
  }

  delete(proposalId: string): void {
    this.entries.delete(proposalId);
  }

  clearInstance(instanceId: string): void {
    for (const [id, entry] of this.entries) {
      if (entry.instanceId === instanceId) this.entries.delete(id);
    }
  }
}
