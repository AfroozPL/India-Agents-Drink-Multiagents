import type { ZodType } from 'zod';
import type { Decision } from '../company';
import type {
  MarketAnalysis, ParentInsight, ProductConcepts, Compliance, Pricing,
  BrandIdentity, PackDesign, Retail, Campaign, Critic, CommunityReply,
} from './types';

/**
 * WHAT AN AGENT IS, IN THIS SYSTEM
 * ================================
 *
 * Not a class, not a loop, not a thing that decides what to do next. An agent
 * here is a small, declarative bundle:
 *
 *   an identity (system prompt) · a task (user prompt) · a contract (Zod)
 *   · a temperature · a model
 *
 * Everything else — when it runs, what it receives, what happens to its output,
 * whether the pipeline stops afterwards — belongs to the orchestrator. An agent
 * cannot see the pipeline and cannot control it. That constraint is what makes
 * the system debuggable: any agent can be run alone, from a script, with fake
 * inputs, and it will behave identically to how it behaves on stage.
 */

/** Everything an agent may look at. Read-only — an agent never mutates state. */
export interface PipelineContext {
  city: string;
  decisions: Decision[];
  market?: MarketAnalysis;
  parents?: ParentInsight;
  concepts?: ProductConcepts;
  chosenConcept?: ProductConcepts['concepts'][number];
  compliance?: Compliance;
  pricing?: Pricing;
  brand?: BrandIdentity;
  chosenBrand?: BrandIdentity['directions'][number];
  brandRejectionReason?: string;
  pack?: PackDesign;
  retail?: Retail;
  campaign?: Campaign;
  critic?: Critic;
  replies?: CommunityReply;
  /** Set when the facilitator has used the Inject test claim control. */
  plantedCaption?: boolean;
  /** Set when the critic sent the campaign back for one revision. */
  revisionNotes?: string;
}

export interface AgentDef<T> {
  id: string;
  /** Shown on the chip in the production line. Keep it short. */
  title: string;
  /** One line, read aloud. This is the agent's job in the founder's words. */
  oneLiner: string;
  temperature: number;
  /** 'pipeline' or 'strong'. Resolved to a slug in ai.ts. */
  tier: 'pipeline' | 'strong';
  search: 'required' | 'preferred' | 'none';
  systemPrompt: string;
  buildUserPrompt: (ctx: PipelineContext) => string;
  schema: ZodType<T>;
  /**
   * A hand-written example of the shape, appended to the system prompt.
   *
   * Why not generate this from the Zod schema? Because a JSON Schema dump is
   * dense, and models follow a concrete example far more reliably than they
   * follow a specification. Zod still does the enforcing — this only improves
   * the odds of a first-attempt pass, which on stage is the difference between
   * a smooth run and a visible retry.
   */
  schemaHint: string;
  /**
   * How the answer comes back.
   *
   * 'json' for everything with more than one field — the contract is doing
   * real work there, keeping several values apart and typed.
   *
   * 'html' for the assembler alone, whose contract is a single string holding
   * an entire web page. Wrapping ~5 KB of HTML in a JSON string means every
   * quote and newline must be escaped perfectly across thousands of tokens,
   * and a live run proved it is not: the model produced malformed JSON at
   * character 5155 and the run died at the final agent.
   *
   * A contract with one field buys nothing and costs a whole failure mode. So
   * that agent returns raw HTML and code extracts it.
   */
  format?: 'json' | 'html';
  /** Declares that the orchestrator must halt after this agent. */
  gate?: 'select_one' | 'approve_or_revise' | 'edit_before_send';
}

/** Small helper so each agent file reads as data rather than as code. */
export function defineAgent<T>(def: AgentDef<T>): AgentDef<T> {
  return def;
}

/** Compact context summaries, so each agent sees what it needs and no more. */
export const brief = {
  market(ctx: PipelineContext): string {
    if (!ctx.market) return '';
    return `WHAT THE MARKET ANALYST FOUND
${ctx.market.marketLine}
The gap: ${ctx.market.gap}
Competitors: ${ctx.market.competitors
      .map((c) => `${c.brand} ${c.product} (${c.packSize}, Rs ${c.mrpInr ?? '?'})`)
      .join('; ')}`;
  },

  parents(ctx: PipelineContext): string {
    if (!ctx.parents) return '';
    return `WHAT THE PARENT ANALYST FOUND
Mothers: ${ctx.parents.mothers.map((m) => `${m.name} — ${m.who}`).join('; ')}
Their objections: ${ctx.parents.objections.map((o) => `"${o.says}"`).join(' ')}
The real buying moment: ${ctx.parents.buyingMoment}`;
  },

  product(ctx: PipelineContext): string {
    const c = ctx.chosenConcept;
    if (!c) return '';
    return `THE PRODUCT THE ROOM CHOSE
${c.workingName}. Ingredients: ${c.ingredients.join(', ')}.
Sweetened with ${c.sweetener} (${c.sweetenerRationale}).
Estimated sugar per 200 ml: ${c.estimatedSugarPer200ml} g (an estimate, not lab-tested).`;
  },

  compliance(ctx: PipelineContext): string {
    if (!ctx.compliance) return '';
    return `WHAT THE COMPLIANCE OFFICER SAID
Licence: ${ctx.compliance.licence.tier}
Must appear on the label: ${ctx.compliance.labelChecklist.join('; ')}
We may say: ${ctx.compliance.allowedClaims.map((a) => `"${a.claim}" (only if ${a.condition})`).join('; ')}
We must never say: ${ctx.compliance.bannedPhrases.map((b) => `"${b.phrase}"`).join('; ')}`;
  },

  brand(ctx: PipelineContext): string {
    const b = ctx.chosenBrand;
    if (!b) return '';
    return `THE BRAND THE ROOM CHOSE
Name: ${b.name}
Promise: ${b.promise}
Taglines: "${b.taglineEn}" / "${b.taglineHinglish}"
Voice: ${b.voice}
Colours: ${b.colours.join(', ')}`;
  },

  pricing(ctx: PipelineContext): string {
    if (!ctx.pricing) return '';
    return `WHAT THE ACCOUNTANT PROPOSED
Recommended MRP: Rs ${ctx.pricing.recommendedMrpInr} for 200 ml.
${ctx.pricing.mrpDefence}`;
  },

  campaign(ctx: PipelineContext): string {
    if (!ctx.campaign) return '';
    const captions = ctx.campaign.captions
      .map((c, i) => `Caption ${i + 1}: ${c.text} ${c.hashtags.join(' ')}`)
      .join('\n');
    const reels = ctx.campaign.reels
      .map((r, i) => `Reel ${i + 1} "${r.title}": ${r.shots.join(' | ')}`)
      .join('\n');
    return `THE CAMPAIGN TO AUDIT

CAPTIONS
${captions}

REEL SCRIPTS
${reels}`;
  },
};
