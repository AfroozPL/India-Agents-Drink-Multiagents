import { defineAgent, brief } from './define';
import { RetailSchema, type Retail } from './types';

/**
 * AGENT 6 — LOCAL RETAIL PROSPECTOR & OUTREACH
 *
 * The credibility segment. When it names a locality somebody in the room has
 * driven through, the abstraction collapses and the demo stops being a demo.
 *
 * The design decision that matters here is `droppedCount`. The schema caps
 * `places` at twelve but sets no minimum, and the agent is told to leave out
 * anything it cannot verify and report how many it dropped. A shorter honest
 * list is worth more than a longer plausible one — and reading the dropped
 * count aloud is the cheapest possible demonstration of calibrated uncertainty.
 *
 * An agent that returns six real shops and says "I dropped six" is behaving
 * correctly. Do not "fix" that by relaxing the instruction.
 */
export const retailProspector = defineAgent<Retail>({
  id: 'retail-prospector',
  title: 'Retail Prospector',
  oneLiner: 'Finds real shops, in this city, that she can walk into on Monday.',
  temperature: 0.3,
  tier: 'pipeline',
  search: 'required',

  systemPrompt: `You find real places that actually exist. You never invent a shop name, a locality, or an address. If you cannot verify a place, you leave it out and say how many you dropped — a shorter honest list is worth more than a longer plausible one.`,

  buildUserPrompt: (ctx) => `${brief.brand(ctx)}

${brief.product(ctx)}

1. TWELVE REAL PLACES IN ${ctx.city.toUpperCase()}
Name, locality, and type. Spread them across five kinds: independent kirana stores, supermarket branches, chemists, paediatric or dental clinics, and shops or tuition-centre cafés near schools. Real names and real localities only. If you cannot verify a place, leave it out and tell me how many you dropped.

2. THE FIRST THREE DOORS
Which three she should walk into first, and why those three before the others.

3. THE RULE WE MUST RESPECT
Anything in Indian rules about selling food and drink near school premises that limits where we can sell.

4. THE WHATSAPP MESSAGE
To a kirana shop owner. Under 60 words, Hinglish, respectful, with one clear ask.

5. THE DOORSTEP SCRIPT
Thirty seconds, for the founder walking in with samples in her hand. Written to be spoken, not read.`,

  schema: RetailSchema,
  schemaHint: `{
  "places": [ { "name": "real shop name", "locality": "real locality",
                "type": "kirana | supermarket | chemist | clinic | near-school" } ],
              // up to 12 — FEWER IS BETTER THAN INVENTED
  "droppedCount": 3,        // how many you could not verify and left out
  "firstThree": [ { "name": "...", "why": "why this one before the others" } ], // exactly 3
  "schoolRule": "the Indian rule on selling near school premises",
  "whatsappMessage": "under 60 words, Hinglish, one clear ask",
  "doorstepScript": "thirty seconds, written to be spoken",
  "searchUsed": true
}

Every name in firstThree must also appear in places.`,
});
