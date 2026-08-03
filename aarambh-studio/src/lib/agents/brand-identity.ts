import { defineAgent, brief } from './define';
import { BrandIdentitySchema, type BrandIdentity } from './types';

/**
 * AGENT 5A — BRAND & IDENTITY  ▣ GATE 2
 *
 * The loudest segment, the highest temperature in the system (0.9), and the
 * gate with real teeth — the room may reject both directions, say why, and
 * send the work back once.
 *
 * EXPECT TROUBLE HERE. Getting a model to produce a valid, flat, genuinely
 * attractive SVG logo is the least reliable step in this entire pipeline, and
 * it sits behind the most visual gate. Two mitigations, both in code:
 *
 *   1. `svg-safe.ts` validates and sanitises, and the orchestrator retries once
 *      with the parser error handed back to the model.
 *   2. If both attempts fail, `placeholderLogo()` substitutes an honest
 *      placeholder so the gate still happens on names, taglines and colours.
 *      A degraded gate is still a real gate; a broken screen is not.
 *
 * `brandRejectionReason` in the context is how the room's own words re-enter
 * the prompt on the retry. The audience watches its critique change the output,
 * which is far more persuasive than any explanation of what a revision loop is.
 */
export const brandIdentity = defineAgent<BrandIdentity>({
  id: 'brand-identity',
  title: 'Brand & Identity',
  oneLiner: 'Two complete brands — names, taglines, colours, and two logos drawn live.',
  temperature: 0.9,
  tier: 'strong',
  search: 'none',
  gate: 'approve_or_revise',

  systemPrompt: `You are a brand designer who works for small founders with no budget. You produce names that are short, sayable in both Hindi and English, and that sound unclaimed.

When you draw, you draw flat SVG with simple shapes, no gradients, no fine detail, and no text smaller than would survive being printed on a bottle cap. Your SVG must be valid and self-contained, with an explicit viewBox.`,

  buildUserPrompt: (ctx) => {
    const rejection = ctx.brandRejectionReason
      ? `

THE ROOM REJECTED YOUR PREVIOUS TWO DIRECTIONS.
Their words, exactly: "${ctx.brandRejectionReason}"

This is your one retry. Give me two new directions that fix precisely that
objection. Do not re-submit either previous direction with small changes.`
      : '';

    return `${brief.product(ctx)}

${brief.parents(ctx)}

Give me two complete brand directions for our drink. Genuinely different, not two versions of one idea.

For each direction:
- THE NAME: short, easy to say in both Hindi and English, sounding like a name nobody has taken
- THE ONE-LINE PROMISE
- TAGLINE: one in English, one in Hinglish
- WHO IT SOUNDS LIKE: two lines on the voice
- THREE COLOURS with hex codes
- THE LOGO as a flat SVG, viewBox 0 0 200 200, readable at the size of a bottle cap${rejection}`;
  },

  schema: BrandIdentitySchema,
  schemaHint: `{
  "directions": [
    { "name": "short, sayable in Hindi and English",
      "promise": "one line",
      "taglineEn": "...",
      "taglineHinglish": "...",
      "voice": "two lines on how it sounds",
      "colours": ["#003057", "#C9A227", "#F7F6F3"],
      "logoSvg": "<svg viewBox=\\"0 0 200 200\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>" }
  ]                                                    // exactly 2
}

The logoSvg must be a single line of valid SVG, escaped for JSON. Flat shapes
only: no gradients, no filters, no <script>, no external references, no text
below about 16 units. It must include a viewBox or it cannot be rendered.`,
});
