import type { GateOption } from '@/lib/store/types';
import type { ProductConcepts, BrandIdentity, CommunityReply } from '@/lib/agents/types';
import { sanitiseSvg, placeholderLogo } from '@/lib/svg-safe';

/**
 * REPLAY GATE OPTIONS
 *
 * `orchestrator.ts` builds each gate's option cards inline, from that agent's
 * output, at the moment the gate opens — and once the gate closes the cards
 * themselves are never persisted (`pendingGate` is nulled on `closeGate`). A
 * saved run only keeps the agent's raw output and the decision that was made.
 *
 * The public replay has no orchestrator and no live run to ask, so these three
 * functions rebuild the same cards from the same raw output, mirroring the
 * mapping in `orchestrator.ts` exactly. Duplication of a dozen lines each,
 * deliberately: extracting a shared helper would mean the one working live
 * demo depends on a module written for the public replay, which is the wrong
 * way round.
 */

export function conceptGateOptions(concepts: ProductConcepts): GateOption[] {
  return concepts.concepts.map((c, i) => ({
    id: String(i),
    title: c.workingName,
    subtitle: `Sweetened with ${c.sweetener} · about ${c.estimatedSugarPer200ml} g sugar per 200 ml (estimate)`,
    body: [c.ingredients.join(', '), c.whyChildDrinksTwice, c.whyMotherRebuys],
  }));
}

export function brandGateOptions(brand: BrandIdentity): GateOption[] {
  return brand.directions.map((d, i) => {
    const clean = sanitiseSvg(d.logoSvg);
    const svg = clean.ok ? clean.svg : placeholderLogo(d.name, d.colours).trim();
    return {
      id: String(i),
      title: d.name,
      subtitle: d.promise,
      body: [`"${d.taglineEn}"`, `"${d.taglineHinglish}"`, d.voice],
      svg,
      colours: d.colours,
    };
  });
}

export function replyGateOption(replies: CommunityReply, idx: number): GateOption {
  const i = Math.max(0, Math.min(2, idx));
  const escalation = replies.replies[i];
  return {
    id: String(i),
    title: escalation.comment,
    subtitle: escalation.escalationAction ?? 'This one must not be handled in public alone.',
  };
}
