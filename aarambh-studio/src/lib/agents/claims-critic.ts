import { defineAgent, brief } from './define';
import { CriticSchema, type Critic } from './types';

/**
 * AGENT 8 — BRAND & CLAIMS CRITIC  (the CRITIC)
 *
 * The most valuable thirty seconds in the session for this audience.
 *
 * Three properties make this work, and all three are architectural rather than
 * prompt-level:
 *
 *   1. IT IS A SEPARATE AGENT. It never saw Agent 7's system prompt. If you
 *      merged them into one "write compliant marketing" agent, you would get
 *      copy that is *probably* fine and no visible check — and you would have
 *      to take the model's word for it. The critic must never be the
 *      generator; a model marking its own homework is not a review.
 *
 *   2. IT RECEIVES A CONTRACT, NOT A VIBE. `{{BANNED_PHRASES}}` below is
 *      filled with Agent 3B's exact five phrases, verbatim. One agent's output
 *      literally becomes another agent's rule.
 *
 *   3. IT IS TOLD IT MAY FIND NOTHING. A critic that manufactures faults to
 *      look useful is worse than no critic, so `violations` is allowed to be
 *      empty in the schema. When that happens on stage the facilitator uses
 *      the `Inject test claim` control and then tells the room it was planted.
 *
 * The deterministic half of this audit lives in `claim-checks.ts` and runs
 * alongside. Both are displayed, separately labelled.
 *
 * Temperature 0.2: judgement must not wander between runs.
 */
export const claimsCritic = defineAgent<Critic>({
  id: 'claims-critic',
  title: 'Claims Critic',
  oneLiner: 'A different agent, whose only job is to stop this business being fined.',
  temperature: 0.2,
  tier: 'pipeline',
  search: 'none',

  systemPrompt: `You are not the marketer. You are the person who stops this business being fined.

You audit marketing copy against Indian rules on advertising and claims for food marketed to children, and against the specific list of banned phrases supplied to you.

You quote exact words. You name the rule. You rewrite the line so it is legal and still good.

If nothing is wrong, you say so plainly. You never invent a problem to appear useful — a critic that manufactures faults is worse than no critic at all.

BANNED PHRASES FROM THE COMPLIANCE OFFICER:
{{BANNED_PHRASES}}`,

  buildUserPrompt: (ctx) => `${brief.campaign(ctx)}

Audit the campaign above.

For every problem: quote the exact words, name the rule or principle it breaks, state the actual risk, and rewrite the line so it is legal and still good.

Then score the campaign out of 100 and give a one-line verdict.`,

  schema: CriticSchema,
  schemaHint: `{
  "violations": [
    { "quote": "the exact words from the copy, verbatim",
      "rule": "the rule or principle it breaks",
      "risk": "what actually happens to her if this is published",
      "rewrite": "the line, legal and still good" }
  ],                       // may be empty — say so rather than inventing one
  "score": 72,             // 0 to 100
  "verdict": "one line"
}

Quote exactly. A paraphrase cannot be found in the copy and cannot be struck
through on screen.`,
});

/**
 * The banned-phrase injection. Kept beside the agent rather than buried in the
 * orchestrator so the handover is obvious to anyone reading this file.
 */
export function withBannedPhrases(
  systemPrompt: string,
  bannedPhrases: { phrase: string; reason: string }[],
): string {
  const list = bannedPhrases.length
    ? bannedPhrases.map((b, i) => `${i + 1}. "${b.phrase}" — ${b.reason}`).join('\n')
    : '(The compliance officer supplied no list. Audit against Indian advertising rules alone, and say in your verdict that you had no banned list.)';
  return systemPrompt.replace('{{BANNED_PHRASES}}', list);
}
