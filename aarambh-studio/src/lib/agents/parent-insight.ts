import { defineAgent, brief } from './define';
import { ParentInsightSchema, type ParentInsight } from './types';

/**
 * AGENT 2 — PARENT INSIGHT ANALYST
 *
 * Describes the customer to a room composed entirely of that customer.
 *
 * There is no gate here — nothing is typed in — and that is deliberate. The
 * disagreement this provokes ("she would never buy that") warms the room up
 * for the three gates that follow, without spending any of the session's
 * decision budget. The facilitator's line afterwards is: "hold on to that, in
 * half an hour one of you is going to correct this system for real."
 *
 * Temperature 0.7: personas need texture. A 0.2 persona is a market segment
 * with a name attached, and the room will not recognise itself in it.
 */
export const parentInsight = defineAgent<ParentInsight>({
  id: 'parent-insight',
  title: 'Parent Insight',
  oneLiner: 'Builds the two mothers who decide whether this drink sells.',
  temperature: 0.7,
  tier: 'pipeline',
  search: 'none',

  systemPrompt: `You build customer understanding. You write about real, specific people, never about market segments. You never use marketing language. Every objection you write must be something a mother would actually say out loud.`,

  buildUserPrompt: (ctx) => `${brief.market(ctx)}

Using the market findings above, give me:

1. TWO MOTHERS
Two named personas. Four lines each: who she is, her child, what she buys today, and what she is quietly afraid of. Make them specifically Indian — her city, her work, her morning routine, the shop she uses.

2. THE FIVE OBJECTIONS
The five things a mother actually says out loud before buying a new drink for her child. In her words, not marketing words. One honest line in reply to each. One of the five must be: my child will not drink anything that is not sweet.

3. THE REAL BUYING MOMENT
When and where the decision genuinely happens — not where we would like it to happen.

Under 350 words. No marketing language anywhere.`,

  schema: ParentInsightSchema,
  schemaHint: `{
  "mothers": [
    { "name": "...", "who": "her work, her city, her morning",
      "child": "age and something specific", "buysToday": "...",
      "fear": "what she is quietly afraid of" }
  ],                                              // exactly 2
  "objections": [
    { "says": "in her own words, as she would say it out loud",
      "honestAnswer": "one honest line — not a marketing answer" }
  ],                                              // exactly 5
  "buyingMoment": "when and where the decision genuinely happens"
}`,
});
