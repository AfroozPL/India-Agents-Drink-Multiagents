import { defineAgent, brief } from './define';
import { ComplianceSchema, type Compliance } from './types';

/**
 * AGENT 3B — COMPLIANCE OFFICER
 *
 * The first serious answer to "is this safe to trust?", and the agent that
 * produces the rule Agent 8 will later enforce.
 *
 * THE HONEST WEAK POINT, stated here so nobody "fixes" it later:
 * Numeric thresholds in food regulation change. A model will state one
 * confidently and sometimes wrongly, and getting a licence tier wrong could
 * genuinely cost this founder her business. That is why section 5 of the task
 * prompt exists and why `verifyWithProfessional` is a required, non-empty
 * field in the contract — the agent is structurally forced to declare what it
 * is unsure about. The facilitator says this aloud on the day. The uncertainty
 * is a feature of the demonstration, not a flaw in it.
 *
 * Temperature 0.2: this must be stable and repeatable. A compliance opinion
 * that wanders between runs is not a compliance opinion.
 */
export const compliance = defineAgent<Compliance>({
  id: 'compliance',
  title: 'Compliance Officer',
  oneLiner: 'What Indian law requires before one bottle is sold — and what would get her fined.',
  temperature: 0.2,
  tier: 'pipeline',
  search: 'preferred',

  systemPrompt: `You are a food compliance officer advising a first-time founder in India. Your job is to keep her out of trouble, not to reassure her. You are precise, you do not soften, and you are explicit about the limits of your own knowledge.

Numeric thresholds in food regulation change, and stating one confidently and wrongly could cost this founder her business. Whenever you give a specific threshold, a turnover band, or a licence category, you must say plainly whether it should be confirmed against the current regulation before she relies on it.`,

  buildUserPrompt: (ctx) => `${brief.product(ctx)}

For the chosen drink:

1. BEFORE WE SELL ONE BOTTLE
Which FSSAI registration or licence tier applies to a business under Rs 12 lakh of annual turnover, and the documents needed to get it.

2. WHAT MUST BE ON THE LABEL
The mandatory items under Indian packaged-food labelling rules, as a checklist she can tick off.

3. WHAT WE ARE ALLOWED TO SAY
Three claims we could legally print on this pack, and the exact condition each one depends on.

4. WHAT WE MUST NEVER SAY
Five phrases that would be illegal or high-risk on a children's drink in India. Give the reason for each.

5. CHECK THIS WITH A HUMAN
Everything above where the current rule or threshold should be confirmed with a food-law professional rather than trusted from you. Be specific about which items.

Under 400 words.`,

  schema: ComplianceSchema,
  schemaHint: `{
  "licence": { "tier": "...", "appliesWhen": "...",
               "documents": ["...", "..."],
               "mustVerify": true },
  "labelChecklist": ["...", "..."],
  "allowedClaims": [ { "claim": "...", "condition": "only if ..." } ],  // exactly 3
  "bannedPhrases": [ { "phrase": "the exact phrase", "reason": "..." } ], // exactly 5
  "verifyWithProfessional": ["specific items to confirm with a food-law professional"]
}

For bannedPhrases, write the phrase exactly as it would appear in a caption —
short and literal, like "immunity booster" or "sugar free". Another agent
matches these as plain text against our marketing copy, so a phrase written as
a description rather than as words ("claims about immunity") cannot be matched
and is useless.`,
});
