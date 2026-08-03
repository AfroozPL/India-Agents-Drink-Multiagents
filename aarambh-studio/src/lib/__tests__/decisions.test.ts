import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, decisionsBlock, type Decision } from '../company';
import { compliance } from '../agents/compliance';
import { pricing } from '../agents/pricing';
import { campaign } from '../agents/campaign';
import { assembler } from '../agents/assembler';
import { claimsCritic, withBannedPhrases } from '../agents/claims-critic';
import { PIPELINE } from '../agents';

/**
 * THE MOST IMPORTANT TEST IN THE REPOSITORY.
 *
 * A decision made at a gate must reach EVERY subsequent agent, not merely the
 * next one. If the flavour choice reaches only the compliance officer, then
 * pricing costs the wrong ingredients, the brand reflects the wrong
 * personality, and the captions name the wrong drink — and the room's sense
 * that they decided anything collapses in about four seconds.
 *
 * Nothing about that failure throws. Every agent returns valid, schema-passing
 * output. It is only wrong. That is exactly the class of bug a test has to
 * catch, because a human reviewing the output will not.
 */

const at = '2026-08-01T09:00:00.000Z';

const productDecision: Decision = {
  key: 'product',
  label: 'Product chosen by the room',
  value: 'Concept 2 — "Khajoor Cooler", sweetened with date paste',
  decidedBy: 'human',
  at,
};

const brandDecision: Decision = {
  key: 'brand',
  label: 'Brand direction chosen by the room',
  value: 'Direction 1 — "Nanhi Ghoont"',
  decidedBy: 'human',
  at,
};

describe('decision propagation', () => {
  it('injects a decision into two agents downstream of the gate, not just one', () => {
    const decisions = [productDecision];

    const next = buildSystemPrompt(
      { id: compliance.id, systemPrompt: compliance.systemPrompt },
      'Pune',
      decisions,
    );
    const twoLater = buildSystemPrompt(
      { id: campaign.id, systemPrompt: campaign.systemPrompt },
      'Pune',
      decisions,
    );

    expect(next).toContain('Khajoor Cooler');
    expect(twoLater).toContain('Khajoor Cooler');
  });

  it('reaches every agent after the gate, all the way to the assembler', () => {
    const decisions = [productDecision];
    const downstream = ['compliance', 'pricing', 'brand-identity', 'pack-design',
                        'retail-prospector', 'campaign', 'claims-critic',
                        'community-reply', 'assembler'];

    for (const id of downstream) {
      const agent = PIPELINE.find((p) => p.agent.id === id)!.agent;
      const prompt = buildSystemPrompt(
        { id: agent.id, systemPrompt: agent.systemPrompt },
        'Pune',
        decisions,
      );
      expect(prompt, `${id} never received the product decision`).toContain('Khajoor Cooler');
    }
  });

  it('accumulates decisions rather than replacing them', () => {
    const both = buildSystemPrompt(
      { id: assembler.id, systemPrompt: assembler.systemPrompt },
      'Pune',
      [productDecision, brandDecision],
    );
    // The brand gate came later; the product decision must still be there.
    expect(both).toContain('Khajoor Cooler');
    expect(both).toContain('Nanhi Ghoont');
  });

  it('marks the decisions as settled so agents do not re-open them', () => {
    const block = decisionsBlock([productDecision]);
    expect(block).toMatch(/They are settled/);
    expect(block).toMatch(/Do not\s+re-open them/);
  });

  it('emits nothing when no gate has been passed yet', () => {
    expect(decisionsBlock([])).toBe('');
    const first = buildSystemPrompt(
      { id: pricing.id, systemPrompt: pricing.systemPrompt },
      'Pune',
      [],
    );
    expect(first).not.toContain('DECISIONS SO FAR');
  });

  it('puts the city into every agent, since the city is decision zero', () => {
    for (const { agent } of PIPELINE) {
      const prompt = buildSystemPrompt(
        { id: agent.id, systemPrompt: agent.systemPrompt },
        'Nagpur',
        [],
      );
      expect(prompt, `${agent.id} does not know what city it is in`).toContain('Nagpur');
    }
  });

  it('gives every agent the shared house rules', () => {
    for (const { agent } of PIPELINE) {
      const prompt = buildSystemPrompt(
        { id: agent.id, systemPrompt: agent.systemPrompt },
        'Pune',
        [],
      );
      expect(prompt).toContain('FSSAI');
      expect(prompt).toContain('Indian rupees');
    }
  });
});

describe('the contract between agent 3B and agent 8', () => {
  it('passes the compliance officer\'s banned phrases verbatim into the critic', () => {
    const banned = [
      { phrase: 'immunity booster', reason: 'implies a health benefit' },
      { phrase: 'sugar free', reason: 'a defined regulatory term' },
    ];
    const system = withBannedPhrases(claimsCritic.systemPrompt, banned);

    expect(system).toContain('immunity booster');
    expect(system).toContain('sugar free');
    expect(system).not.toContain('{{BANNED_PHRASES}}');
  });

  it('tells the critic plainly when it has no list, rather than leaving a token', () => {
    const system = withBannedPhrases(claimsCritic.systemPrompt, []);
    expect(system).not.toContain('{{BANNED_PHRASES}}');
    expect(system).toMatch(/no banned list/i);
  });
});

describe('agent 7 stays a generator', () => {
  /**
   * A regression test against a well-meaning future edit. If someone adds
   * "stay compliant" to the campaign agent's system prompt, the critic has
   * nothing real to catch and the best moment in the session quietly dies —
   * with no error, no failing build, and no way to notice until you are on
   * stage. So the absence is asserted.
   */
  it('has no compliance instruction in its system prompt, on purpose', () => {
    const s = campaign.systemPrompt.toLowerCase();
    expect(s).not.toMatch(/compliant|compliance|fssai|legal|do not claim|avoid claim/);
  });

  it('and the critic does have one, because that is where it belongs', () => {
    expect(claimsCritic.systemPrompt.toLowerCase()).toMatch(/rules on advertising/);
  });
});

describe('pipeline shape', () => {
  it('runs twelve agents in the order the room experiences them', () => {
    expect(PIPELINE.map((p) => p.step)).toEqual([
      '01', '02', '03A', '03B', '04', '05A', '05B', '06', '07', '08', '09', '10',
    ]);
  });

  it('declares exactly three gates, of three different kinds', () => {
    const gates = PIPELINE.filter((p) => p.agent.gate);
    expect(gates).toHaveLength(3);
    expect(gates.map((g) => g.agent.gate)).toEqual([
      'select_one', 'approve_or_revise', 'edit_before_send',
    ]);
  });

  it('requires search on exactly the two agents that touch the real world', () => {
    const required = PIPELINE.filter((p) => p.agent.search === 'required').map((p) => p.agent.id);
    expect(required).toEqual(['market-analyst', 'retail-prospector']);
  });

  it('keeps the temperature map the specs describe', () => {
    const temps = Object.fromEntries(PIPELINE.map((p) => [p.agent.id, p.agent.temperature]));
    expect(temps).toEqual({
      'market-analyst': 0.3,
      'parent-insight': 0.7,
      'product-concepts': 0.8,
      compliance: 0.2,
      pricing: 0.3,
      'brand-identity': 0.9,
      'pack-design': 0.7,
      'retail-prospector': 0.3,
      campaign: 0.8,
      'claims-critic': 0.2,
      'community-reply': 0.5,
      assembler: 0.4,
    });
  });

  it('uses the stronger model only where SVG or HTML is generated', () => {
    const strong = PIPELINE.filter((p) => p.agent.tier === 'strong').map((p) => p.agent.id);
    expect(strong).toEqual(['brand-identity', 'pack-design', 'assembler']);
  });
});
