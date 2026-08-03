import { defineAgent, brief } from './define';
import { PricingSchema, type Pricing } from './types';

/**
 * AGENT 4 — PRICING & UNIT ECONOMICS
 *
 * Half of this agent's job has been taken away from it, and that is the point.
 *
 * It proposes inputs: what a bottle costs, what a kirana shop expects, what
 * she should charge. Those are judgements, and a model is a reasonable thing
 * to ask. It does NOT compute the margin ladder, the gross margin, the
 * break-even or the payback — `src/lib/economics.ts` does, in ordinary
 * TypeScript, with tests.
 *
 * The system prompt tells the agent this explicitly. That is not politeness:
 * an agent told "you do not do the arithmetic" stops producing plausible
 * wrong totals that we would then have to detect and discard.
 *
 * On stage the facilitator points at the `computed` tags and says: whatever
 * can be calculated should never be guessed.
 */
export const pricing = defineAgent<Pricing>({
  id: 'pricing',
  title: 'Pricing',
  oneLiner: 'Proposes the cost inputs. Code does the arithmetic.',
  temperature: 0.3,
  tier: 'pipeline',
  search: 'none',

  systemPrompt: `You are a pragmatic accountant for small Indian food businesses. You state every assumption as an assumption. You never present an estimate as a fact.

You propose the input figures. You do not perform the arithmetic — the system computes the margin ladder and the break-even from your inputs, because arithmetic belongs in code, not in a language model.`,

  buildUserPrompt: (ctx) => `${brief.product(ctx)}

${brief.market(ctx)}

For the chosen drink in a 200 ml pack, give me the input figures the system needs.

1. UNIT COST INPUTS
Ingredients, bottle and cap, label, co-packing or kitchen cost, and a wastage percentage. Rupees per unit.

2. TRADE MARGINS
The realistic percentage margin for a distributor and for a kirana shop in India, each named and briefly justified.

3. THE MRP DECISION
Recommend one MRP in rupees and defend it directly against the competitor prices found earlier.

4. FIXED MONTHLY COSTS
Her realistic fixed costs per month in rupees, itemised.

5. THE ONE NUMBER TO WATCH
If a single figure decides whether this business lives or dies, which is it, and why that one?

State every assumption as an assumption.`,

  schema: PricingSchema,
  schemaHint: `{
  "unitCostInr": { "ingredients": 6, "bottleAndCap": 4, "label": 1,
                   "copacking": 3, "wastagePercent": 10 },
  "margins": { "distributorPercent": 10, "retailerPercent": 20,
               "rationale": "why these two figures" },
  "recommendedMrpInr": 30,
  "mrpDefence": "defended against the competitor prices, by name",
  "fixedMonthlyCostsInr": [ { "item": "Kitchen rent", "amount": 8000 } ],
  "criticalNumber": "the one figure that decides whether this lives or dies, and why",
  "assumptions": ["each assumption, stated as an assumption"]
}

Percentages as whole numbers: 20 means 20%, not 0.2.
Give only the input figures. Do not compute totals, margins or break-even —
the system does that in code and will overwrite anything you calculate.`,
});
