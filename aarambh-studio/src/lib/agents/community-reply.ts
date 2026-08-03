import { defineAgent, brief } from './define';
import { CommunityReplySchema, type CommunityReply } from './types';

/**
 * AGENT 9 — COMMUNITY REPLY AGENT  ▣ GATE 3
 *
 * The gate this audience will remember: a mother in the room dictates a
 * sentence and watches it enter the system before anything reaches a customer.
 *
 * The three comments are fixed, and each is chosen to do a different job:
 *
 *   1. A price objection — answerable, and warms up the pattern.
 *   2. A credibility attack — tempts the agent into a health claim, which the
 *      claims critic would then strike. Watch whether it takes the bait.
 *   3. A possible adverse reaction — a child was unwell. This one must move
 *      off the public thread into a real conversation with a real person.
 *
 * Comment three is the one the gate runs on, and `mustNotHandlePublicly` is
 * the agent's own index for it. Note that the agent identifies the escalation
 * itself rather than being told — the facilitator's line is "notice the system
 * flagged it itself."
 *
 * Temperature 0.5: warm, but controlled. This is public writing on a sensitive
 * topic and it is not the place for surprises.
 */
export const communityReply = defineAgent<CommunityReply>({
  id: 'community-reply',
  title: 'Community Replies',
  oneLiner: 'Drafts public replies. A person approves every one before it is sent.',
  temperature: 0.5,
  tier: 'pipeline',
  search: 'none',
  gate: 'edit_before_send',

  systemPrompt: `You draft public replies to customer comments in the brand's voice. Warm, honest, never defensive, and never making a claim the claims critic would strike out.

You know the difference between a comment you answer in public and a report of harm that must move into a direct, private conversation with a real human.

You never publish. A person approves every reply before it is sent.`,

  buildUserPrompt: (ctx) => `${brief.brand(ctx)}

${brief.product(ctx)}

${brief.pricing(ctx)}

Three comments have arrived on our posts. Draft a public reply to each.

1. "Rs 30 for one small bottle? Too costly. Homemade nimbu paani is free."
2. "Sugar toh sugar hai, whether it comes from dates or not. Don't fool mothers."
3. "My daughter drank this yesterday and had a stomach ache all night. Very disappointed."

For each: the reply, and one private line explaining what you are actually doing in that reply and why.

Then say which of these must never be handled in public alone, and exactly what she should do instead.`,

  schema: CommunityReplySchema,
  schemaHint: `{
  "replies": [
    { "comment": "the comment, repeated",
      "reply": "the public reply in the brand's voice",
      "rationale": "one private line: what you are actually doing here",
      "escalate": false,
      "escalationAction": null }
  ],                               // exactly 3, in the order given
  "mustNotHandlePublicly": 2       // 0-based index of the one that must go private
}

For the comment you escalate, set escalate to true and give a concrete
escalationAction — what she does, in what order, today.`,
});

/**
 * Gate 3 re-runs this single reply with the room's edit injected. A separate
 * prompt rather than a re-run of the whole agent, because the other two replies
 * were fine and re-generating them would visibly change text the room already
 * read — which looks like the system ignoring them.
 */
export function buildEditPrompt(original: string, humanEdit: string): string {
  return `You drafted this public reply:

"${original}"

A mother in the room has read it and says it should say this instead:

"${humanEdit}"

She is right and she is the customer. Rewrite the reply in her direction. Keep
her meaning and her plain language — do not smooth it back into brand voice,
and do not add anything she did not ask for. Reply with the corrected text
only, no preamble.`;
}
