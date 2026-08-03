import { defineAgent } from './define';
import { MarketAnalysisSchema, type MarketAnalysis } from './types';

/**
 * AGENT 1 — MARKET & COMPETITOR ANALYST
 *
 * The first thing the room sees, and it does two jobs at once. It proves the
 * system reaches into the real world rather than its own memory — the search
 * badge on its chip is the visible evidence — and it plants the idea, in the
 * first three minutes, that the output must be checked.
 *
 * Temperature 0.3: this is research. Invention is not creativity here, it is
 * failure.
 */
export const marketAnalyst = defineAgent<MarketAnalysis>({
  id: 'market-analyst',
  title: 'Market & Competitors',
  oneLiner: 'Searches the web for who is already selling drinks to Indian children.',
  temperature: 0.3,
  tier: 'pipeline',
  search: 'required',

  systemPrompt: `You are a market analyst. You research; you do not invent. You always search the web before answering, and you distinguish clearly between what you verified and what you estimated.`,

  buildUserPrompt: () => `Give me, in this order and nothing else:

1. THE MARKET IN ONE LINE
The size and direction of the Indian packaged drinks market for children, with the years and the sources you found.

2. WHAT PARENTS ARE MOVING TOWARDS
Three real shifts in how Indian parents buy drinks for their children, especially on sugar. One line of evidence each.

3. WHO WE ARE UP AGAINST
Five real Indian brands already selling drinks to children. For each: brand, product, pack size, approximate MRP in rupees, sugar per 100 ml if you can find it, and their single biggest weakness.

4. THE GAP
One sentence naming the space none of them has taken.

5. CONFIDENCE
Every figure above that you could not verify from a source, stated plainly.

Under 350 words.`,

  schema: MarketAnalysisSchema,
  schemaHint: `{
  "marketLine": "one sentence with the size and direction, years included",
  "sources": ["source name or URL", "..."],
  "shifts": [ { "shift": "...", "evidence": "one line" } ],   // exactly 3
  "competitors": [
    { "brand": "...", "product": "...", "packSize": "200 ml",
      "mrpInr": 30, "sugarPer100ml": 9.5, "weakness": "..." }
  ],                                                          // exactly 5
  "gap": "one sentence",
  "unverified": ["each figure you could not verify from a source"],
  "searchUsed": true
}

WHAT "DO NOT INVENT" MEANS HERE — read this carefully.

Naming a brand that genuinely exists on Indian shelves is research, even if
this search did not happen to surface it. Stating a *figure* you did not verify
is invention. Those are different things and only the second is forbidden.

So: give five real brands. If you could not verify a brand's price or sugar
content, put null in mrpInr or sugarPer100ml and add a line to "unverified"
saying so. Do not drop the brand, do not return fewer than five, and do not
fill a number in to make the row look complete.

packSize, product and weakness must be strings. If you are unsure of a pack
size, write your best characterisation ("small tetra pack") rather than null,
and list it in "unverified".`,
});
