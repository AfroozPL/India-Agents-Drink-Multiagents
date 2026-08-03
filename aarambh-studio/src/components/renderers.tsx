'use client';

import { Computed, Proposed, SectionLabel, Svg, Warn, Good } from './bits';
import { formatInr, type Economics } from '@/lib/economics';
import type { CodeCheckReport } from '@/lib/claim-checks';
import type {
  MarketAnalysis, ParentInsight, ProductConcepts, Compliance, Pricing,
  BrandIdentity, PackDesign, Retail, Campaign, Critic, CommunityReply,
} from '@/lib/agents/types';

/**
 * SCREEN 3 — THE AGENT STAGE
 *
 * Structured output rendered as designed layout: the competitor table as a
 * table, the personas as two cards, the margin ladder as four labelled rungs,
 * the calendar as fourteen rows.
 *
 * Never as raw JSON. JSON on a projector tells thirty non-technical people
 * that this is a developer tool they are being shown rather than a system they
 * are using — and the entire session depends on the opposite impression.
 */

export function AgentOutput({
  agentId,
  output,
  computed,
}: {
  agentId: string;
  output: unknown;
  computed: unknown;
}) {
  if (!output) return null;
  switch (agentId) {
    case 'market-analyst': return <MarketView d={output as MarketAnalysis} />;
    case 'parent-insight': return <ParentsView d={output as ParentInsight} />;
    case 'product-concepts': return <ConceptsView d={output as ProductConcepts} />;
    case 'compliance': return <ComplianceView d={output as Compliance} />;
    case 'pricing': return <PricingView d={output as Pricing} econ={computed as Economics | null} />;
    case 'brand-identity': return <BrandView d={output as BrandIdentity} />;
    case 'pack-design': return <PackView d={output as PackDesign} />;
    case 'retail-prospector': return <RetailView d={output as Retail} computed={computed as RetailComputed | null} />;
    case 'campaign': return <CampaignView d={output as Campaign} />;
    case 'claims-critic': return <CriticView d={output as Critic} checks={computed as CodeCheckReport | null} />;
    case 'community-reply': return <RepliesView d={output as CommunityReply} computed={computed as ReplyComputed | null} />;
    default: return null;
  }
}

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`card p-6 ${className}`}>{children}</div>
);

// --- Agent 1 ---------------------------------------------------------------

function MarketView({ d }: { d: MarketAnalysis }) {
  return (
    <div>
      <SectionLabel>The market in one line</SectionLabel>
      <p className="text-xl text-white">{d.marketLine}</p>

      <SectionLabel>What parents are moving towards</SectionLabel>
      <div className="grid gap-3">
        {d.shifts.map((s, i) => (
          <Card key={i}>
            <div className="text-lg text-white font-semibold">{s.shift}</div>
            <div className="text-[#9DB8CA] mt-1.5">{s.evidence}</div>
          </Card>
        ))}
      </div>

      <SectionLabel>Who we are up against</SectionLabel>
      <div className="card overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-navy">
              {['Brand', 'Product', 'Pack', 'MRP', 'Sugar /100ml', 'Biggest weakness'].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-chip uppercase tracking-wider text-gold font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.competitors.map((c, i) => (
              <tr key={i} className="border-t border-edge">
                <td className="px-4 py-3 text-white font-semibold">{c.brand}</td>
                <td className="px-4 py-3">{c.product}</td>
                <td className="px-4 py-3">{c.packSize}</td>
                <td className="px-4 py-3">{c.mrpInr !== null ? formatInr(c.mrpInr) : <span className="text-[#4E6C80]">not found</span>}</td>
                <td className="px-4 py-3">{c.sugarPer100ml !== null ? `${c.sugarPer100ml} g` : <span className="text-[#4E6C80]">not found</span>}</td>
                <td className="px-4 py-3 text-[#9DB8CA]">{c.weakness}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionLabel>The gap</SectionLabel>
      <p className="text-2xl text-gold-lift max-w-[40ch]">{d.gap}</p>

      {/* Read this aloud. A system that tells you what it is unsure about is
          worth ten that sound confident. */}
      <SectionLabel>What it could not verify</SectionLabel>
      {d.unverified.length === 0 ? (
        <Good>It says every figure above came from a source it found.</Good>
      ) : (
        <Warn>
          <ul className="list-disc pl-6 space-y-2">
            {d.unverified.map((u, i) => <li key={i}>{u}</li>)}
          </ul>
        </Warn>
      )}

      {d.sources.length > 0 && (
        <p className="mt-6 text-base text-[#4E6C80]">Sources: {d.sources.join(' · ')}</p>
      )}
    </div>
  );
}

// --- Agent 2 ---------------------------------------------------------------

function ParentsView({ d }: { d: ParentInsight }) {
  return (
    <div>
      <SectionLabel>Two mothers</SectionLabel>
      <div className="grid md:grid-cols-2 gap-4">
        {d.mothers.map((m, i) => (
          <Card key={i}>
            <div className="text-2xl text-white">{m.name}</div>
            <dl className="mt-4 space-y-3">
              {[['Who she is', m.who], ['Her child', m.child], ['What she buys today', m.buysToday], ['What she is quietly afraid of', m.fear]].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">{k}</dt>
                  <dd className="text-[#DCE8F0] mt-1">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>

      <SectionLabel>What she actually says out loud</SectionLabel>
      <div className="grid gap-3">
        {d.objections.map((o, i) => (
          <Card key={i}>
            <div className="text-xl text-gold-lift">“{o.says}”</div>
            <div className="text-[#9DB8CA] mt-2 pl-5 border-l-2 border-edge">{o.honestAnswer}</div>
          </Card>
        ))}
      </div>

      <SectionLabel>Where the decision genuinely happens</SectionLabel>
      <p className="text-xl text-white max-w-[52ch]">{d.buyingMoment}</p>
    </div>
  );
}

// --- Agent 3A --------------------------------------------------------------

function ConceptsView({ d }: { d: ProductConcepts }) {
  return (
    <div className="grid md:grid-cols-3 gap-4">
      {d.concepts.map((c, i) => (
        <Card key={i}>
          <div className="text-chip font-bold text-gold-deep">CONCEPT {i + 1}</div>
          <div className="text-2xl text-white mt-1">{c.workingName}</div>
          <div className="mt-4 text-[#9DB8CA]">{c.ingredients.join(', ')}</div>
          <div className="mt-4 pt-4 border-t border-edge">
            <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">Sweetened with</div>
            <div className="text-lg text-gold-lift">{c.sweetener}</div>
            <div className="text-[#9DB8CA] mt-1">{c.sweetenerRationale}</div>
          </div>
          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <span className="text-2xl font-display font-bold text-white">{c.estimatedSugarPer200ml} g</span>
            <Proposed>estimate, not lab-tested</Proposed>
          </div>
          <div className="mt-4 space-y-2 text-[#DCE8F0]">
            <p><strong className="text-white">Child:</strong> {c.whyChildDrinksTwice}</p>
            <p><strong className="text-white">Mother:</strong> {c.whyMotherRebuys}</p>
          </div>
        </Card>
      ))}
    </div>
  );
}

// --- Agent 3B --------------------------------------------------------------

function ComplianceView({ d }: { d: Compliance }) {
  return (
    <div>
      <SectionLabel>Before she sells one bottle</SectionLabel>
      <Card>
        <div className="text-2xl text-white">{d.licence.tier}</div>
        <div className="text-[#9DB8CA] mt-1">{d.licence.appliesWhen}</div>
        <ul className="mt-4 space-y-1.5 list-disc pl-6">
          {d.licence.documents.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
        {d.licence.mustVerify && (
          <div className="mt-4">
            <Warn><strong>It says this threshold must be confirmed against the current regulation before she relies on it.</strong></Warn>
          </div>
        )}
      </Card>

      <SectionLabel>What must be on the label</SectionLabel>
      <div className="card p-6 grid md:grid-cols-2 gap-x-8 gap-y-2">
        {d.labelChecklist.map((x, i) => (
          <div key={i} className="flex gap-3 items-start">
            <span className="mt-1.5 w-4 h-4 border-2 border-gold rounded flex-none" />
            <span>{x}</span>
          </div>
        ))}
      </div>

      <SectionLabel>What we are allowed to say</SectionLabel>
      <div className="grid gap-3">
        {d.allowedClaims.map((c, i) => (
          <Card key={i}>
            <div className="text-xl text-ok">“{c.claim}”</div>
            <div className="text-[#9DB8CA] mt-1.5">only if {c.condition}</div>
          </Card>
        ))}
      </div>

      {/* Read these aloud and say they come back later. In twenty minutes a
          different agent uses this exact list to catch our own marketer. */}
      <SectionLabel>What we must never say</SectionLabel>
      <div className="grid gap-3">
        {d.bannedPhrases.map((b, i) => (
          <div key={i} className="bg-alarm-bg border border-[#5C2A1B] rounded-xl px-5 py-4">
            <div className="text-xl text-alarm line-through decoration-2">“{b.phrase}”</div>
            <div className="text-[#E0AF9E] mt-1.5">{b.reason}</div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-lg text-gold-lift">
        These five phrases are handed to the claims critic later, word for word.
      </p>

      <SectionLabel>Check this with a human</SectionLabel>
      <Warn>
        <ul className="list-disc pl-6 space-y-2">
          {d.verifyWithProfessional.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      </Warn>
    </div>
  );
}

// --- Agent 4 ---------------------------------------------------------------

function PricingView({ d, econ }: { d: Pricing; econ: Economics | null }) {
  return (
    <div>
      <SectionLabel>What one bottle costs</SectionLabel>
      <div className="flex items-center gap-3 mb-3"><Proposed /></div>
      <div className="card p-6 grid sm:grid-cols-5 gap-4">
        {[
          ['Ingredients', d.unitCostInr.ingredients],
          ['Bottle & cap', d.unitCostInr.bottleAndCap],
          ['Label', d.unitCostInr.label],
          ['Co-packing', d.unitCostInr.copacking],
        ].map(([k, v]) => (
          <div key={k as string}>
            <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">{k}</div>
            <div className="text-2xl text-white font-display font-bold mt-1">{formatInr(v as number)}</div>
          </div>
        ))}
        <div>
          <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">Wastage</div>
          <div className="text-2xl text-white font-display font-bold mt-1">{d.unitCostInr.wastagePercent}%</div>
        </div>
      </div>

      {econ && (
        <>
          <SectionLabel>The margin ladder</SectionLabel>
          <div className="flex items-center gap-3 mb-3">
            <Computed />
            <span className="text-[#7794A8]">not written by the AI — calculated in ordinary arithmetic</span>
          </div>
          <div className="card p-6 space-y-3">
            {econ.ladder.map((r, i) => (
              <div key={i} className="flex items-center gap-4">
                <div
                  className="rounded-lg bg-gradient-to-r from-navy to-[#16303F] border border-edge-lit h-14 flex items-center px-5"
                  style={{ width: `${28 + i * 24}%`, minWidth: 220 }}
                >
                  <span className="text-white text-lg">{r.label}</span>
                </div>
                <span className="text-2xl font-display font-bold text-gold-lift">{formatInr(r.amountInr)}</span>
                <span className="text-base text-[#4E6C80]">{r.note}</span>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-4 mt-4">
            <Card>
              <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">She keeps, per bottle</div>
              <div className="text-3xl font-display font-bold text-white mt-1">{formatInr(econ.grossMarginPerUnitInr)}</div>
              <div className="mt-2"><Computed /></div>
            </Card>
            <Card>
              <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">Break-even</div>
              <div className="text-3xl font-display font-bold text-gold-lift mt-1">
                {econ.breakEvenUnitsPerMonth.toLocaleString('en-IN')}
              </div>
              <div className="text-[#9DB8CA]">bottles a month</div>
              <div className="mt-2"><Computed /></div>
            </Card>
            <Card>
              <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold">Rs 4 lakh back in</div>
              <div className="text-3xl font-display font-bold text-white mt-1">
                {econ.monthsToRecoverCapital ? `${econ.monthsToRecoverCapital} months` : 'not within 10 years'}
              </div>
              <div className="text-[#9DB8CA]">at {econ.assumedMonthlyUnits.toLocaleString('en-IN')} bottles a month</div>
              <div className="mt-2"><Computed /></div>
            </Card>
          </div>

          {econ.notes.length > 0 && (
            <div className="mt-4 text-base text-[#7794A8] space-y-1">
              {econ.notes.map((n, i) => <p key={i}>· {n}</p>)}
            </div>
          )}
        </>
      )}

      <SectionLabel>The one number to watch</SectionLabel>
      <p className="text-2xl text-gold-lift max-w-[46ch]">{d.criticalNumber}</p>

      <SectionLabel>Stated as assumptions</SectionLabel>
      <div className="flex items-center gap-3 mb-3"><Proposed /></div>
      <ul className="list-disc pl-6 space-y-2 text-[#9DB8CA]">
        {d.assumptions.map((a, i) => <li key={i}>{a}</li>)}
      </ul>
    </div>
  );
}

// --- Agent 5A --------------------------------------------------------------

function BrandView({ d }: { d: BrandIdentity }) {
  return (
    <div className="grid md:grid-cols-2 gap-5">
      {d.directions.map((dir, i) => (
        <Card key={i}>
          <div className="text-chip font-bold text-gold-deep">DIRECTION {i + 1}</div>
          <Svg markup={dir.logoSvg} className="w-40 h-40 my-5 [&>svg]:w-full [&>svg]:h-full" />
          <div className="text-3xl text-white">{dir.name}</div>
          <div className="text-xl text-gold-lift mt-2">{dir.promise}</div>
          <div className="mt-4 space-y-1.5">
            <p className="text-[#DCE8F0]">“{dir.taglineEn}”</p>
            <p className="text-[#DCE8F0]">“{dir.taglineHinglish}”</p>
          </div>
          <p className="text-[#9DB8CA] mt-4">{dir.voice}</p>
          <div className="flex gap-2 mt-5">
            {dir.colours.map((c) => (
              <div key={c} className="flex-1">
                <div className="h-14 rounded-lg border border-edge" style={{ background: c }} />
                <div className="text-[13px] font-mono text-[#4E6C80] mt-1.5">{c}</div>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function PackView({ d }: { d: PackDesign }) {
  return (
    <div className="flex flex-wrap gap-8 items-start">
      <div className="bg-white rounded-2xl p-5">
        <Svg markup={d.labelSvg} className="w-[300px] [&>svg]:w-full [&>svg]:h-auto" />
      </div>
      <div className="flex-1 min-w-[280px]">
        <SectionLabel>Design notes</SectionLabel>
        <p className="text-xl text-[#DCE8F0]">{d.designNotes}</p>
      </div>
    </div>
  );
}

// --- Agent 6 ---------------------------------------------------------------

interface RetailComputed {
  whatsappWords: number;
  whatsappWithinLimit: boolean;
  placesVerified: number;
  placesDropped: number;
}

function RetailView({ d, computed }: { d: Retail; computed: RetailComputed | null }) {
  return (
    <div>
      <SectionLabel>Real places in this city</SectionLabel>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {d.places.map((p, i) => (
          <Card key={i} className="!p-4">
            <div className="text-lg text-white">{p.name}</div>
            <div className="text-[#9DB8CA]">{p.locality}</div>
            <div className="text-chip uppercase tracking-[0.12em] text-[#4E6C80] font-semibold mt-2">{p.type}</div>
          </Card>
        ))}
      </div>

      {/* Read this number aloud. Fewer real shops beats a longer list of
          plausible ones, and saying so is the cheapest possible demonstration
          of calibrated uncertainty. */}
      <div className="mt-4">
        <Warn>
          <strong className="text-lg">
            It dropped {d.droppedCount} place{d.droppedCount === 1 ? '' : 's'} it could not verify.
          </strong>
          <span className="block mt-1">
            {d.places.length} verified, {d.droppedCount} left out rather than invented.
          </span>
        </Warn>
      </div>

      <SectionLabel>The first three doors</SectionLabel>
      <div className="grid md:grid-cols-3 gap-3">
        {d.firstThree.map((f, i) => (
          <Card key={i}>
            <div className="text-3xl font-display font-bold text-gold">{i + 1}</div>
            <div className="text-xl text-white mt-1">{f.name}</div>
            <div className="text-[#9DB8CA] mt-2">{f.why}</div>
          </Card>
        ))}
      </div>

      <SectionLabel>The rule we must respect</SectionLabel>
      <p className="text-xl text-[#DCE8F0] max-w-[58ch]">{d.schoolRule}</p>

      <SectionLabel>The WhatsApp message</SectionLabel>
      <div className="bg-[#0B1F16] border border-[#2C5C48] rounded-2xl rounded-bl-sm px-6 py-5 max-w-[52ch] text-xl text-[#E4F2EA]">
        {d.whatsappMessage}
      </div>
      {computed && (
        <div className="flex items-center gap-3 mt-3">
          <Computed>{computed.whatsappWords} words</Computed>
          <span className={computed.whatsappWithinLimit ? 'text-ok' : 'text-alarm'}>
            {computed.whatsappWithinLimit ? 'within the 60-word limit' : 'over the 60-word limit'}
          </span>
        </div>
      )}

      <SectionLabel>The doorstep script</SectionLabel>
      <p className="text-xl text-[#DCE8F0] max-w-[58ch] whitespace-pre-line">{d.doorstepScript}</p>
    </div>
  );
}

// --- Agent 7 ---------------------------------------------------------------

function CampaignView({ d }: { d: Campaign }) {
  return (
    <div>
      <SectionLabel>The fourteen days</SectionLabel>
      <div className="card overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-navy">
              {['Day', 'Format', 'What she posts', 'What it is for'].map((h) => (
                <th key={h} className="text-left px-4 py-2.5 text-chip uppercase tracking-wider text-gold font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.calendar.map((c) => (
              <tr key={c.day} className="border-t border-edge">
                <td className="px-4 py-2.5 font-display font-bold text-gold-lift">{c.day}</td>
                <td className="px-4 py-2.5 text-white">{c.format}</td>
                <td className="px-4 py-2.5">{c.post}</td>
                <td className="px-4 py-2.5 text-[#9DB8CA]">{c.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pause here on the day. Ten seconds of silence while they read, then:
          "anything in there worry you?" */}
      <SectionLabel>Six captions</SectionLabel>
      <div className="grid md:grid-cols-2 gap-3">
        {d.captions.map((c, i) => (
          <Card key={i}>
            <p className="text-xl text-white">{c.text}</p>
            <p className="text-gold-lift mt-3">{c.hashtags.join(' ')}</p>
          </Card>
        ))}
      </div>

      <SectionLabel>Two reels</SectionLabel>
      <div className="grid md:grid-cols-2 gap-3">
        {d.reels.map((r, i) => (
          <Card key={i}>
            <div className="text-xl text-white">{r.title}</div>
            <ol className="mt-3 space-y-2">
              {r.shots.map((s, j) => (
                <li key={j} className="flex gap-3">
                  <span className="text-gold font-mono text-base flex-none">{String(j + 1).padStart(2, '0')}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>

      <SectionLabel>Where the Rs 5,000 goes</SectionLabel>
      <div className="card p-6 space-y-2">
        {d.budget.map((b, i) => (
          <div key={i} className="flex justify-between border-b border-edge last:border-0 pb-2 last:pb-0">
            <span>{b.item}</span>
            <span className="font-display font-bold text-white">{formatInr(b.amountInr)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Agent 8: the critic screen -------------------------------------------

/**
 * SCREEN 5 — THE CRITIC
 *
 * Its own treatment, because this is the most important thirty seconds in the
 * session. The offending caption, the struck phrase, the rule it breaks, the
 * rewrite beneath it — and the code checks shown *beside* the model's
 * judgement, distinctly labelled, because the whole point is that these are
 * two different kinds of work.
 */
function CriticView({ d, checks }: { d: Critic; checks: CodeCheckReport | null }) {
  const scoreColour = d.score >= 75 ? 'text-ok' : d.score >= 50 ? 'text-gold-lift' : 'text-alarm';
  return (
    <div>
      <div className="flex items-baseline gap-6 flex-wrap">
        <div className={`text-5xl font-display font-bold ${scoreColour}`}>{d.score}<span className="text-2xl text-[#4E6C80]">/100</span></div>
        <div className="text-2xl text-white max-w-[40ch]">{d.verdict}</div>
      </div>

      <SectionLabel>Judged by the model</SectionLabel>
      {d.violations.length === 0 ? (
        <Good>
          <strong className="text-lg">The critic found nothing.</strong>
          <span className="block mt-1">
            It is instructed never to invent a fault, so this is a legitimate outcome.
            Use <em>Inject test claim</em> below — and tell the room you supplied it.
          </span>
        </Good>
      ) : (
        <div className="grid gap-4">
          {d.violations.map((v, i) => (
            <div key={i} className="bg-alarm-bg border border-[#5C2A1B] rounded-xl p-6">
              <div className="text-2xl text-alarm line-through decoration-2">“{v.quote}”</div>
              <div className="mt-4 grid sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-chip uppercase tracking-[0.12em] text-[#E0AF9E] font-semibold">The rule</div>
                  <div className="text-[#F0C3B2] mt-1">{v.rule}</div>
                </div>
                <div>
                  <div className="text-chip uppercase tracking-[0.12em] text-[#E0AF9E] font-semibold">The risk</div>
                  <div className="text-[#F0C3B2] mt-1">{v.risk}</div>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-[#5C2A1B]">
                <div className="text-chip uppercase tracking-[0.12em] text-ok font-semibold">Legal, and still good</div>
                <div className="text-xl text-[#9FD9BE] mt-1.5">“{v.rewrite}”</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {checks && (
        <>
          <SectionLabel>Checked by code</SectionLabel>
          <div className="flex items-center gap-3 mb-3">
            <Computed />
            <span className="text-[#7794A8]">
              {checks.captionsChecked} captions and {checks.reelShotsChecked} reel shots against{' '}
              {checks.bannedPhrasesChecked} banned phrases — matching a phrase is not a judgement call
            </span>
          </div>
          {checks.hits.length === 0 ? (
            <Good>No banned phrase and no high-risk vocabulary found.</Good>
          ) : (
            <div className="card divide-y divide-edge">
              {checks.hits.map((h, i) => (
                <div key={i} className="px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span
                    className={`tag ${
                      h.severity === 'high'
                        ? 'bg-alarm-bg text-alarm border border-[#5C2A1B]'
                        : h.severity === 'medium'
                          ? 'bg-[#1E1809] text-gold-lift border border-[#5A4718]'
                          : 'bg-[#132B3B] text-[#7794A8] border border-edge'
                    }`}
                  >
                    {h.kind.replace('-', ' ')}
                  </span>
                  <span className="font-mono text-white">“{h.matched}”</span>
                  <span className="text-[#7794A8]">{h.where}</span>
                  <span className="text-[#9DB8CA] w-full sm:w-auto sm:flex-1">{h.detail}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// --- Agent 9 ---------------------------------------------------------------

interface ReplyComputed {
  approvedByHuman: boolean;
  editedBy: string;
  escalationIndex: number;
}

function RepliesView({ d, computed }: { d: CommunityReply; computed: ReplyComputed | null }) {
  return (
    <div className="grid gap-4">
      {d.replies.map((r, i) => {
        const isEscalation = i === d.mustNotHandlePublicly;
        return (
          <Card key={i} className={isEscalation ? '!border-alarm' : ''}>
            <div className="text-xl text-gold-lift">“{r.comment}”</div>
            <div className="mt-4 pl-5 border-l-2 border-edge">
              <p className="text-xl text-white">{r.reply}</p>
            </div>
            <p className="mt-3 text-[#7794A8] italic">{r.rationale}</p>
            {r.escalate && (
              <div className="mt-4">
                <Warn>
                  <strong className="text-lg">This one must not be handled in public alone.</strong>
                  {r.escalationAction && <span className="block mt-1">{r.escalationAction}</span>}
                </Warn>
              </div>
            )}
            {isEscalation && computed?.approvedByHuman && (
              <div className="mt-4">
                <Good>
                  <strong className="text-lg">Approved by a human</strong>
                  <span className="block mt-1">Edited by {computed.editedBy}. Nothing reached a customer without a person touching it.</span>
                </Good>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
