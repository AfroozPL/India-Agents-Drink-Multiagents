import { z } from 'zod';

/**
 * OUTPUT CONTRACTS
 * ================
 *
 * Every agent declares the exact shape of what it emits. In an ordinary program
 * this job is done by an interface; here the "function" is a language model, so
 * the contract has to be enforced at runtime rather than at compile time. That
 * is what Zod is for.
 *
 * Two things follow from having contracts at all, and both are the point of the
 * whole exercise:
 *
 *   1. Each agent's output is the next agent's input. Agent 3B emits
 *      `bannedPhrases`; Agent 8 receives that exact array. Without a contract
 *      the handover is "whatever prose the last model happened to write", and
 *      the pipeline degrades into a game of telephone.
 *
 *   2. A malformed response is caught immediately and repaired once, instead of
 *      flowing downstream and surfacing as nonsense on a projector.
 *
 * `.length(n)` is used deliberately where the count matters — five banned
 * phrases, three concepts, fourteen calendar days. If a model returns four, we
 * want that rejected, not rendered.
 */

// --- Agent 1: Market & Competitor Analyst ----------------------------------

export const MarketAnalysisSchema = z.object({
  marketLine: z.string(),
  sources: z.array(z.string()),
  shifts: z.array(z.object({ shift: z.string(), evidence: z.string() })).length(3),
  competitors: z
    .array(
      z.object({
        brand: z.string(),
        product: z.string(),
        packSize: z.string(),
        mrpInr: z.number().nullable(),
        sugarPer100ml: z.number().nullable(),
        weakness: z.string(),
      }),
    )
    .length(5),
  gap: z.string(),
  // Required even when empty. A system that reports what it could not verify is
  // worth ten that sound confident — but only if the field is mandatory, since
  // an optional honesty field is one the model will quietly omit.
  unverified: z.array(z.string()),
  searchUsed: z.boolean().optional(),
});
export type MarketAnalysis = z.infer<typeof MarketAnalysisSchema>;

// --- Agent 2: Parent Insight Analyst ---------------------------------------

export const ParentInsightSchema = z.object({
  mothers: z
    .array(
      z.object({
        name: z.string(),
        who: z.string(),
        child: z.string(),
        buysToday: z.string(),
        fear: z.string(),
      }),
    )
    .length(2),
  objections: z
    .array(z.object({ says: z.string(), honestAnswer: z.string() }))
    .length(5),
  buyingMoment: z.string(),
});
export type ParentInsight = z.infer<typeof ParentInsightSchema>;

// --- Agent 3A: Product Concepts --------------------------------------------

export const ProductConceptsSchema = z.object({
  concepts: z
    .array(
      z.object({
        workingName: z.string(),
        ingredients: z.array(z.string()).min(4).max(6),
        sweetener: z.string(),
        sweetenerRationale: z.string(),
        estimatedSugarPer200ml: z.number(),
        whyChildDrinksTwice: z.string(),
        whyMotherRebuys: z.string(),
      }),
    )
    .length(3),
});
export type ProductConcepts = z.infer<typeof ProductConceptsSchema>;

// --- Agent 3B: Compliance Officer ------------------------------------------

export const ComplianceSchema = z.object({
  licence: z.object({
    tier: z.string(),
    appliesWhen: z.string(),
    documents: z.array(z.string()),
    mustVerify: z.boolean(),
  }),
  labelChecklist: z.array(z.string()).min(5),
  allowedClaims: z.array(z.object({ claim: z.string(), condition: z.string() })).length(3),
  // CONSUMED VERBATIM BY AGENT 8. This is the clearest output contract in the
  // system: one agent's output literally becomes another agent's rule. Surface
  // it in the UI so the audience can watch the handover happen.
  bannedPhrases: z.array(z.object({ phrase: z.string(), reason: z.string() })).length(5),
  verifyWithProfessional: z.array(z.string()).min(1),
});
export type Compliance = z.infer<typeof ComplianceSchema>;

// --- Agent 4: Pricing & Unit Economics -------------------------------------

export const PricingSchema = z.object({
  unitCostInr: z.object({
    ingredients: z.number(),
    bottleAndCap: z.number(),
    label: z.number(),
    copacking: z.number(),
    wastagePercent: z.number(),
  }),
  margins: z.object({
    distributorPercent: z.number(),
    retailerPercent: z.number(),
    rationale: z.string(),
  }),
  recommendedMrpInr: z.number(),
  mrpDefence: z.string(),
  fixedMonthlyCostsInr: z.array(z.object({ item: z.string(), amount: z.number() })).min(1),
  criticalNumber: z.string(),
  assumptions: z.array(z.string()).min(1),
});
export type Pricing = z.infer<typeof PricingSchema>;

// --- Agent 5A: Brand & Identity --------------------------------------------

export const BrandIdentitySchema = z.object({
  directions: z
    .array(
      z.object({
        name: z.string(),
        promise: z.string(),
        taglineEn: z.string(),
        taglineHinglish: z.string(),
        voice: z.string(),
        colours: z.array(z.string()).length(3),
        logoSvg: z.string(),
      }),
    )
    .length(2),
});
export type BrandIdentity = z.infer<typeof BrandIdentitySchema>;

// --- Agent 5B: Pack Designer -----------------------------------------------

export const PackDesignSchema = z.object({
  labelSvg: z.string(),
  designNotes: z.string(),
});
export type PackDesign = z.infer<typeof PackDesignSchema>;

// --- Agent 6: Local Retail Prospector --------------------------------------

export const RetailSchema = z.object({
  // Up to twelve. Fewer is acceptable and preferable to invention — the whole
  // teaching point of this agent is that a shorter honest list beats a longer
  // plausible one, so the schema must not force twelve entries.
  places: z
    .array(z.object({ name: z.string(), locality: z.string(), type: z.string() }))
    .max(12),
  droppedCount: z.number(),
  firstThree: z.array(z.object({ name: z.string(), why: z.string() })).length(3),
  schoolRule: z.string(),
  whatsappMessage: z.string(),
  doorstepScript: z.string(),
  searchUsed: z.boolean().optional(),
});
export type Retail = z.infer<typeof RetailSchema>;

// --- Agent 7: Social Campaign Studio ---------------------------------------

export const CampaignSchema = z.object({
  calendar: z
    .array(
      z.object({
        day: z.number(),
        format: z.string(),
        post: z.string(),
        purpose: z.string(),
      }),
    )
    .length(14),
  captions: z.array(z.object({ text: z.string(), hashtags: z.array(z.string()) })).length(6),
  reels: z.array(z.object({ title: z.string(), shots: z.array(z.string()) })).length(2),
  budget: z.array(z.object({ item: z.string(), amountInr: z.number() })).min(1),
});
export type Campaign = z.infer<typeof CampaignSchema>;

// --- Agent 8: Brand & Claims Critic ----------------------------------------

export const CriticSchema = z.object({
  // May legitimately be empty. The critic is instructed never to invent a
  // fault, so the schema must permit a clean bill of health.
  violations: z.array(
    z.object({
      quote: z.string(),
      rule: z.string(),
      risk: z.string(),
      rewrite: z.string(),
    }),
  ),
  score: z.number().min(0).max(100),
  verdict: z.string(),
});
export type Critic = z.infer<typeof CriticSchema>;

// --- Agent 9: Community Reply Agent ----------------------------------------

export const CommunityReplySchema = z.object({
  replies: z
    .array(
      z.object({
        comment: z.string(),
        reply: z.string(),
        rationale: z.string(),
        escalate: z.boolean(),
        escalationAction: z.string().nullable(),
      }),
    )
    .length(3),
  mustNotHandlePublicly: z.number().int().min(0).max(2),
});
export type CommunityReply = z.infer<typeof CommunityReplySchema>;

// --- Agent 10: Business Case Assembler -------------------------------------

export const AssemblerSchema = z.object({
  onePagerHtml: z.string(),
});
export type Assembler = z.infer<typeof AssemblerSchema>;
