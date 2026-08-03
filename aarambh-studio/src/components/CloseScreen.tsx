'use client';

import type { RunRecord } from '@/lib/store/types';
import type { Economics } from '@/lib/economics';
import { formatInr } from '@/lib/economics';
import { Svg } from './bits';
import type { BrandIdentity } from '@/lib/agents/types';

/**
 * SCREEN 7 — THE CLOSE
 *
 * One card the facilitator can leave on screen for the whole question period.
 *
 * The four numbers along the bottom are chosen carefully. Two are about the
 * business (MRP, break-even) and two are about the *system* — how many times
 * it stopped for a human, and how many claims its own critic blocked. Those
 * two are the answer to the question this audience actually came with, and
 * leaving them on a wall for ten minutes of Q&A does more than repeating them
 * would.
 */
export function CloseScreen({
  run,
  onOpenOnePager,
}: {
  run: RunRecord;
  onOpenOnePager: () => void;
}) {
  const brandStep = run.steps.find((s) => s.agentId === 'brand-identity');
  const brandOut = brandStep?.output as BrandIdentity | undefined;
  const chosen = run.decisions.find((d) => d.label.startsWith('Brand direction'));
  const dirIndex = chosen?.value.startsWith('Direction 2') ? 1 : 0;
  const brand = brandOut?.directions[dirIndex];

  const econ = run.steps.find((s) => s.agentId === 'pricing')?.computed as Economics | null;
  const shops = (run.steps.find((s) => s.agentId === 'retail-prospector')?.output as
    | { firstThree: { name: string }[] }
    | undefined)?.firstThree;

  return (
    <div>
      <div className="flex items-start gap-8 flex-wrap">
        {run.artefacts.logoSvg && (
          <div className="bg-white rounded-2xl p-5">
            <Svg markup={run.artefacts.logoSvg} className="w-40 h-40 [&>svg]:w-full [&>svg]:h-full" />
          </div>
        )}
        <div className="flex-1 min-w-[300px]">
          <h1 className="text-5xl">{brand?.name ?? 'Our brand'}</h1>
          <p className="text-2xl text-gold-lift mt-3 max-w-[34ch]">{brand?.promise}</p>
          <p className="text-xl text-[#9DB8CA] mt-2">
            {run.city} · made and named in the last forty-five minutes
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
        <Stat
          label="Price on the shelf"
          value={econ ? formatInr(econ.ladder[3].amountInr) : '—'}
          sub="200 ml"
        />
        <Stat
          label="Break-even"
          value={econ ? econ.breakEvenUnitsPerMonth.toLocaleString('en-IN') : '—'}
          sub="bottles a month · computed in code"
        />
        <Stat
          label="Decided by the people in this room"
          value={String(run.tally.gatesDecidedByHumans)}
          sub={
            run.tally.gatesDecidedByDefault
              ? `${run.tally.gatesDecidedByDefault} taken by the default`
              : 'of three gates'
          }
          gold
        />
        <Stat
          label="Claims its own critic blocked"
          value={String(run.tally.claimsBlocked)}
          sub="one agent wrote them, another caught them"
          gold
        />
      </div>

      {shops && shops.length > 0 && (
        <p className="text-xl text-[#9DB8CA] mt-8">
          First three doors: {shops.map((s) => s.name).join(' · ')}
        </p>
      )}

      <div className="mt-10 flex gap-4 flex-wrap">
        <button onClick={onOpenOnePager} className="btn btn-primary text-2xl px-10 py-5">
          The one-page plan
        </button>
        <a href="/" className="btn text-2xl px-10 py-5">Start again</a>
      </div>

      <p className="text-lg text-[#4E6C80] mt-10 max-w-[62ch]">
        Ten specialists, three human decisions, and a critic that read its own colleague&apos;s
        work. That is what we teach in Enterprise AI at Bond — not how to type into a chatbot,
        but how to build a system like this and stay responsible for it.
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  gold,
}: {
  label: string;
  value: string;
  sub: string;
  gold?: boolean;
}) {
  return (
    <div className="card p-6">
      <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">{label}</div>
      <div className={`font-display font-bold text-5xl mt-2 ${gold ? 'text-gold-lift' : 'text-white'}`}>
        {value}
      </div>
      <div className="text-[#7794A8] mt-1.5">{sub}</div>
    </div>
  );
}
