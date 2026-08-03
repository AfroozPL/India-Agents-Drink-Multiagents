import { marketAnalyst } from './market-analyst';
import { parentInsight } from './parent-insight';
import { productConcepts } from './product-concepts';
import { compliance } from './compliance';
import { pricing } from './pricing';
import { brandIdentity } from './brand-identity';
import { packDesign } from './pack-design';
import { retailProspector } from './retail-prospector';
import { campaign } from './campaign';
import { claimsCritic } from './claims-critic';
import { communityReply } from './community-reply';
import { assembler } from './assembler';

export {
  marketAnalyst, parentInsight, productConcepts, compliance, pricing,
  brandIdentity, packDesign, retailProspector, campaign, claimsCritic,
  communityReply, assembler,
};

/**
 * THE PIPELINE, AS DATA
 *
 * The order of the run is a list, not control flow. That matters more than it
 * looks: the orchestrator walks this array, so the sequence, the gates, and the
 * production-line strip in the UI are all derived from one source. There is no
 * way for the chips across the top of the screen to disagree with what actually
 * runs, because they are the same array.
 *
 * The numbering (01, 02, 03A...) is the audience's, not the code's. Agents 3A
 * and 3B are two separate agents that the room experiences as one segment.
 */
export const PIPELINE = [
  { step: '01', agent: marketAnalyst },
  { step: '02', agent: parentInsight },
  { step: '03A', agent: productConcepts },   // ▣ Gate 1
  { step: '03B', agent: compliance },
  { step: '04', agent: pricing },
  { step: '05A', agent: brandIdentity },     // ▣ Gate 2
  { step: '05B', agent: packDesign },
  { step: '06', agent: retailProspector },
  { step: '07', agent: campaign },
  { step: '08', agent: claimsCritic },       // may send 07 back once
  { step: '09', agent: communityReply },     // ▣ Gate 3
  { step: '10', agent: assembler },
] as const;

export type PipelineStepId = (typeof PIPELINE)[number]['agent']['id'];

export function agentById(id: string) {
  return PIPELINE.find((p) => p.agent.id === id)?.agent;
}

export function stepNumberFor(id: string) {
  return PIPELINE.find((p) => p.agent.id === id)?.step ?? '??';
}
