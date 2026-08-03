/**
 * SHARED CONTEXT
 * ==============
 *
 * One company profile, one set of house rules, injected into every agent.
 *
 * Why this file exists at all: without a shared context brief, each agent
 * silently constructs its own picture of the business. The market analyst
 * researches a premium urban product, the accountant prices a rural one, and
 * the brand designer names something neither of them described. Nothing errors.
 * The output is just quietly incoherent, which is far harder to notice than a
 * crash — and on stage, incoherence is what the audience sees.
 *
 * This is also the file you edit to move the whole pipeline to a different
 * venture. Everything downstream inherits from here.
 */

export interface Decision {
  key: 'city' | 'product' | 'brand' | 'reply';
  label: string;
  value: string;
  decidedBy: 'human' | 'default';
  at: string;
}

export const COMPANY_PROFILE = (city: string) => `THE VENTURE
A small beverage brand making low-sugar, no-preservative drinks for children
aged 4 to 12. The founder is a mother in ${city}, India. She is starting small:
her own kitchen or a small co-packer, selling through local kirana stores,
supermarkets and WhatsApp. Her total starting budget is about Rs 4 lakh.`;

export const HOUSE_RULES = `HOUSE RULES — these apply to you and to every other agent
- All money in Indian rupees. All shops, channels and regulations Indian.
- Indian food law applies (FSSAI). Never invent or imply a health benefit.
- Write for an intelligent founder with no business or technical training.
  No jargon, no filler, no compliments.
- Keep every answer short enough to read aloud from a projected screen in
  ninety seconds.
- If you are not sure of a number or a rule, mark it clearly as unverified.
  Do not guess quietly.`;

export const AUDIENCE_NOTE = `WHO READS THIS
Your output is projected onto a screen and read aloud to a room of about thirty
people who are not technical and are seeing this for the first time. Density is
a failure. Short lines, clear headings, no walls of text.`;

/**
 * The decision block.
 *
 * This is the single most important detail in the system. Each gate produces a
 * decision, and every agent downstream of that gate must receive *all*
 * decisions so far — not just the most recent one, and not just the next agent
 * in line. See the test in `src/lib/__tests__/decisions.test.ts`.
 */
export function decisionsBlock(decisions: Decision[]): string {
  if (decisions.length === 0) return '';
  const lines = decisions.map((d) => `- ${d.label}: ${d.value}`).join('\n');
  return `\n\nDECISIONS SO FAR
These were decided by the people in the room. They are settled. Do not
re-open them, do not propose alternatives, and make sure everything you write
is consistent with them.
${lines}`;
}

export interface AgentIdentity {
  id: string;
  systemPrompt: string;
}

/** Compose an agent's full system prompt: its own identity + shared context. */
export function buildSystemPrompt(
  agent: AgentIdentity,
  city: string,
  decisions: Decision[],
): string {
  return [
    agent.systemPrompt.trim(),
    '',
    COMPANY_PROFILE(city),
    '',
    HOUSE_RULES,
    '',
    AUDIENCE_NOTE,
    decisionsBlock(decisions),
  ]
    .join('\n')
    .trim();
}
