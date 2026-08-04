/**
 * THE REPLAY SCRIPT
 *
 * `orchestrator.ts`'s `execute()` is control flow: it decides, at runtime,
 * whether the next thing is a hold, a gate, or the next agent. The public
 * replay has no orchestrator — it plays back one specific, already-finished
 * run — so the same sequence is flattened here into data instead.
 *
 * This must stay in lock-step with `execute()`. Every entry is a `{ run,
 * control }` pair: reveal one agent's saved output, then either pause for the
 * facilitator (`hold`), hand a decision to the room (`gate`), or finish
 * (`done`). Cross-check against `execute()` in orchestrator.ts if the pipeline
 * itself ever changes.
 */

export type ReplayControl =
  | { kind: 'hold'; nextStep: string; nextTitle: string }
  | { kind: 'gate' }
  | { kind: 'done' };

export interface ReplayFrame {
  agentId: string;
  control: ReplayControl;
}

export const REPLAY_SCRIPT: ReplayFrame[] = [
  { agentId: 'market-analyst', control: { kind: 'hold', nextStep: '02', nextTitle: 'Parent Insight' } },
  { agentId: 'parent-insight', control: { kind: 'hold', nextStep: '03A', nextTitle: 'Product Concepts' } },
  { agentId: 'product-concepts', control: { kind: 'gate' } },
  { agentId: 'compliance', control: { kind: 'hold', nextStep: '04', nextTitle: 'Pricing' } },
  { agentId: 'pricing', control: { kind: 'hold', nextStep: '05A', nextTitle: 'Brand & Identity' } },
  { agentId: 'brand-identity', control: { kind: 'gate' } },
  { agentId: 'pack-design', control: { kind: 'hold', nextStep: '06', nextTitle: 'Retail Prospector' } },
  { agentId: 'retail-prospector', control: { kind: 'hold', nextStep: '07', nextTitle: 'Campaign Studio' } },
  { agentId: 'campaign', control: { kind: 'hold', nextStep: '08', nextTitle: 'Claims Critic' } },
  { agentId: 'claims-critic', control: { kind: 'hold', nextStep: '09', nextTitle: 'Community Replies' } },
  { agentId: 'community-reply', control: { kind: 'gate' } },
  { agentId: 'assembler', control: { kind: 'done' } },
];
