import { defineAgent, brief } from './define';
import { PackDesignSchema, type PackDesign } from './types';

/**
 * AGENT 5B — PACK DESIGNER
 *
 * Puts the chosen brand onto a bottle, with space reserved for the FSSAI
 * licence number that Agent 3B said she needs.
 *
 * This is the clearest cross-agent dependency in the pipeline and worth naming
 * aloud on the day: the compliance officer produced a checklist, the designer
 * reserved space for it, and nobody wrote code to connect those two facts —
 * the contract did it. Two agents visibly talking to each other.
 *
 * Temperature 0.7: creative, but inside a brand that is now fixed. The name,
 * the colours and the promise are settled decisions and it must not reinvent
 * them.
 */
export const packDesign = defineAgent<PackDesign>({
  id: 'pack-design',
  title: 'Pack Designer',
  oneLiner: 'Puts the chosen brand on a 200 ml label, with room for the licence number.',
  temperature: 0.7,
  tier: 'strong',
  search: 'none',

  systemPrompt: `You are a packaging designer for small Indian food and drink brands. You design flat, printable label artwork: simple shapes, strong colour blocks, large legible type, and no fine detail that would disappear at 200 ml scale.

You are working inside a brand that has already been chosen. Use its name, its colours and its promise exactly as given. Do not rename anything and do not invent a new palette.

Your SVG must be valid and self-contained, with an explicit viewBox, no gradients, no scripts and no external references.`,

  buildUserPrompt: (ctx) => `${brief.brand(ctx)}

${brief.product(ctx)}

${brief.compliance(ctx)}

The room chose the brand direction above.

Design the pack. Draw the front panel of the 200 ml label as a flat SVG artwork, viewBox 0 0 400 600: the name, the promise, the flavour, "200 ml", and a clearly marked space for the FSSAI licence number and the other mandatory items from the compliance checklist.

Make it look like something a mother would pick up off a shelf in ${ctx.city}.`,

  schema: PackDesignSchema,
  schemaHint: `{
  "labelSvg": "<svg viewBox=\\"0 0 400 600\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>",
  "designNotes": "two or three lines: what you did and why a mother's eye lands where it does"
}

Flat shapes and text only. The licence-number area must be visibly marked on
the artwork — a bordered box with a label — not merely mentioned in the notes.`,
});
