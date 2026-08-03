import { defineAgent, brief } from './define';
import { ProductConceptsSchema, type ProductConcepts } from './types';

/**
 * AGENT 3A — PRODUCT CONCEPTS  ▣ GATE 1
 *
 * Produces three divergent concepts, then the orchestrator halts.
 *
 * Temperature 0.8 — the highest in the system outside the brand agent — and it
 * is doing real work here. Three near-identical options make a worthless vote,
 * and a worthless vote is worse than no vote: the room can tell when it has
 * been asked to rubber-stamp something. The prompt reinforces the temperature
 * by naming the three archetypes it wants (safe / traditional / bold), because
 * temperature alone does not reliably buy you divergence.
 *
 * Note what this agent does NOT do: it does not wait for the vote, does not
 * know a vote is coming, and has no idea which concept wins. Its job ends when
 * it emits three valid concepts. Gates belong to the orchestrator.
 */
export const productConcepts = defineAgent<ProductConcepts>({
  id: 'product-concepts',
  title: 'Product Concepts',
  oneLiner: 'Three drinks we could actually make in a small batch this month.',
  temperature: 0.8,
  tier: 'pipeline',
  search: 'none',
  gate: 'select_one',

  systemPrompt: `You are a product developer for small-batch food and drink businesses in India. You only propose things that can actually be made this month, with ingredients buyable in an Indian market. You mark every nutritional figure as an estimate, because you have not tested anything in a lab.`,

  buildUserPrompt: (ctx) => `${brief.market(ctx)}

${brief.parents(ctx)}

Give me three product concepts we could genuinely make in a small batch this month. For each:

- WORKING NAME
- WHAT IS IN IT: four to six ingredients, all buyable in an Indian market
- HOW IT IS SWEETENED, and why that choice over the others
- SUGAR PER 200 ML SERVE: your best estimate in grams, marked as an estimate
- WHY A CHILD DRINKS IT TWICE
- WHY A MOTHER BUYS IT AGAIN

Make the three genuinely different from each other, not three versions of one idea: one familiar and safe, one built on a traditional Indian drink, one properly bold.

Under 300 words total.`,

  schema: ProductConceptsSchema,
  schemaHint: `{
  "concepts": [
    { "workingName": "...",
      "ingredients": ["...", "...", "...", "..."],   // 4 to 6
      "sweetener": "e.g. date paste",
      "sweetenerRationale": "why this over the others",
      "estimatedSugarPer200ml": 7.5,                  // grams, an estimate
      "whyChildDrinksTwice": "...",
      "whyMotherRebuys": "..." }
  ]                                                   // exactly 3
}`,
});
