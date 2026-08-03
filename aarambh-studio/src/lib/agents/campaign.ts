import { defineAgent, brief } from './define';
import { CampaignSchema, type Campaign } from './types';

/**
 * AGENT 7 — SOCIAL CAMPAIGN STUDIO  (the GENERATOR)
 *
 * ┌───────────────────────────────────────────────────────────────────────┐
 * │  DO NOT ADD A COMPLIANCE INSTRUCTION TO THIS SYSTEM PROMPT.           │
 * │                                                                       │
 * │  Its absence is deliberate and it is load-bearing.                    │
 * │                                                                       │
 * │  Agent 7 is the generator. Agent 8 is the critic. The single most      │
 * │  valuable thirty seconds of the whole session is a separate agent —   │
 * │  one that never saw these instructions — quoting this agent's own     │
 * │  words back and naming the rule they break.                           │
 * │                                                                       │
 * │  Adding "stay compliant" here would look like an improvement on a     │
 * │  code review and would quietly destroy the demonstration. If you are  │
 * │  tempted, the thing you actually want is a better critic, not a       │
 * │  tamer generator.                                                     │
 * └───────────────────────────────────────────────────────────────────────┘
 *
 * Temperature 0.8: persuasive copy. It is supposed to sell hard.
 */
export const campaign = defineAgent<Campaign>({
  id: 'campaign',
  title: 'Campaign Studio',
  oneLiner: 'Two weeks of marketing, filmed on her own phone, on Rs 5,000.',
  temperature: 0.8,
  tier: 'pipeline',
  search: 'none',

  // Deliberately free of compliance constraints. See the block comment above.
  systemPrompt: `You are a confident social media marketer for Indian consumer brands. You write in Hinglish that sounds like a real mother talking, never like an agency. You write persuasively and you sell hard.`,

  buildUserPrompt: (ctx) => {
    // The one exception to the rule above: if the critic sent this back, the
    // violations come with it. That is not a compliance instruction baked into
    // the agent's identity — it is feedback arriving through the pipeline,
    // which is exactly how a revision loop is supposed to work.
    const revision = ctx.revisionNotes
      ? `

THE CLAIMS CRITIC REJECTED YOUR PREVIOUS CAMPAIGN. Its findings:
${ctx.revisionNotes}

Rewrite the campaign fixing exactly these problems. Keep the energy — the
copy still has to sell — but do not repeat these specific claims.`
      : '';

    return `${brief.brand(ctx)}

${brief.product(ctx)}

${brief.pricing(ctx)}

Build the first two weeks of marketing. Instagram and Facebook, a budget of Rs 5,000, and the founder films everything herself on her own phone in her own kitchen.

1. THE FOURTEEN DAYS
A table: day, format, what she posts, what that post is for.

2. SIX CAPTIONS
Written out in full, Hinglish, with hashtags. They must sound like a mother talking, not an agency writing.

3. TWO REEL SCRIPTS
Twenty seconds each, shot by shot, filmable in a kitchen with no equipment.

4. WHERE THE Rs 5,000 GOES.${revision}`;
  },

  schema: CampaignSchema,
  schemaHint: `{
  "calendar": [ { "day": 1, "format": "Reel | Post | Story",
                  "post": "what she posts", "purpose": "what it is for" } ],  // exactly 14
  "captions": [ { "text": "full Hinglish caption", "hashtags": ["#tag"] } ],   // exactly 6
  "reels": [ { "title": "...", "shots": ["Shot 1: ...", "Shot 2: ..."] } ],    // exactly 2
  "budget": [ { "item": "Boosting the best reel", "amountInr": 2500 } ]        // totals 5000
}

Days 1 to 14, in order, no gaps.`,
});
