'use client';

import { useRef, useState } from 'react';
import rehearsalRunRaw from '@/data/rehearsal-run.json';
import type { RunRecord, StepRecord, PendingGate, GateOption } from '@/lib/store/types';
import type { Decision } from '@/lib/company';
import type { ProductConcepts, BrandIdentity, CommunityReply } from '@/lib/agents/types';
import { ProductionLine } from '@/components/ProductionLine';
import { GateScreen } from '@/components/GateScreen';
import { AgentOutput } from '@/components/renderers';
import { CloseScreen } from '@/components/CloseScreen';
import { OnePager } from '@/components/OnePager';
import { Wordmark } from '@/components/Wordmark';
import { conceptGateOptions, brandGateOptions, replyGateOption } from '@/lib/replay/gate-options';
import { REPLAY_SCRIPT } from '@/lib/replay/script';

/**
 * THE PUBLIC REPLAY
 *
 * `/studio/[id]` is driven by a live server: an in-memory engine, a file
 * store, and an SSE stream. None of that exists here on purpose — this route
 * is what makes the Studio safe to put a public link on. It reads one
 * completed run, bundled at build time (`src/data/rehearsal-run.json`), and
 * plays it back with local state and timers. No server call, no API key, no
 * write to disk, no cost, for any number of concurrent visitors.
 *
 * It reuses the real screens — ProductionLine, GateScreen, CloseScreen,
 * OnePager, AgentOutput — so what a visitor sees is the actual UI, not a
 * mockup of it. The one thing it cannot reproduce is the live token stream;
 * each agent's output simply appears once its "run" finishes rather than
 * typing itself out.
 */

const run = rehearsalRunRaw as unknown as RunRecord;

const REVEAL_DELAY_MS = 650;

type GateContext = { gate: PendingGate; decisionKey: Decision['key'] };

function buildGate(agentId: string): GateContext {
  const step = run.steps.find((s) => s.agentId === agentId)!;
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();

  if (agentId === 'product-concepts') {
    const options = conceptGateOptions(step.output as ProductConcepts);
    return {
      decisionKey: 'product',
      gate: {
        kind: 'select_one',
        agentId,
        question: 'Which one would you actually buy for your own child?',
        options,
        defaultChoice: '0',
        expiresAt,
        retriesUsed: 0,
        maxRetries: 0,
      },
    };
  }

  if (agentId === 'brand-identity') {
    const options: GateOption[] = brandGateOptions(step.output as BrandIdentity);
    return {
      decisionKey: 'brand',
      gate: {
        kind: 'approve_or_revise',
        agentId,
        question: 'Direction one, direction two — or neither?',
        options,
        defaultChoice: '0',
        expiresAt,
        retriesUsed: 0,
        // Zero hides "Neither — send it back": this saved run never took that
        // branch, so there is no revised content to reveal if a visitor did.
        maxRetries: 0,
      },
    };
  }

  const replies = step.output as CommunityReply;
  const idx = (step.computed as { escalationIndex?: number } | null)?.escalationIndex ?? replies.mustNotHandlePublicly;
  const option = replyGateOption(replies, idx);
  return {
    decisionKey: 'reply',
    gate: {
      kind: 'edit_before_send',
      agentId,
      question: 'You are the mother reading this. Would it satisfy you?',
      options: [option],
      draft: replies.replies[Math.max(0, Math.min(2, idx))].reply,
      defaultChoice: replies.replies[Math.max(0, Math.min(2, idx))].reply,
      expiresAt,
      retriesUsed: 0,
      maxRetries: 0,
    },
  };
}

const PENDING_STEPS: StepRecord[] = run.steps.map((s) => ({
  ...s,
  status: 'pending',
  output: null,
  computed: null,
  streamText: '',
}));

export default function Replay() {
  const [started, setStarted] = useState(false);
  const [steps, setSteps] = useState<StepRecord[]>(PENDING_STEPS);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [advance, setAdvance] = useState<{ nextStep: string; nextTitle: string } | null>(null);
  const [gate, setGate] = useState<GateContext | null>(null);
  const [decisionsRevealed, setDecisionsRevealed] = useState<Decision[]>([]);
  const [visitorCityGuess, setVisitorCityGuess] = useState('');
  const [done, setDone] = useState(false);
  const [showOnePager, setShowOnePager] = useState(false);
  const cursor = useRef(0);

  function playFrame() {
    const frame = REPLAY_SCRIPT[cursor.current];
    if (!frame) return;
    cursor.current += 1;

    setActiveId(frame.agentId);
    setSteps((prev) => prev.map((s) => (s.agentId === frame.agentId ? { ...s, status: 'running' } : s)));

    window.setTimeout(() => {
      const full = run.steps.find((s) => s.agentId === frame.agentId)!;
      setSteps((prev) => prev.map((s) => (s.agentId === frame.agentId ? full : s)));

      if (frame.control.kind === 'hold') {
        setAdvance({ nextStep: frame.control.nextStep, nextTitle: frame.control.nextTitle });
      } else if (frame.control.kind === 'gate') {
        setGate(buildGate(frame.agentId));
      } else {
        setDone(true);
      }
    }, REVEAL_DELAY_MS);
  }

  function start(cityGuess: string) {
    // Not one of the three gates — the real start screen asks for a city
    // before the pipeline runs at all, not as a room decision mid-session.
    // Framed the same way here: shown as the first chip, revealed immediately
    // rather than built up to, because nothing "ran" to produce it.
    const cityDecision = run.decisions.find((d) => d.key === 'city');
    setDecisionsRevealed(
      cityDecision
        ? [cityDecision]
        : [{
            key: 'city',
            label: 'City this session started in',
            value: run.city,
            decidedBy: 'default',
            at: new Date().toISOString(),
          }],
    );
    setVisitorCityGuess(cityGuess.trim());
    setStarted(true);
    playFrame();
  }

  function doAdvance() {
    setAdvance(null);
    playFrame();
  }

  function submitGate() {
    if (gate) {
      const decision = run.decisions.find((d) => d.key === gate.decisionKey);
      if (decision) setDecisionsRevealed((ds) => [...ds, decision]);
    }
    setGate(null);
    playFrame();
  }

  if (!started) return <Intro onStart={start} />;

  const cityMismatch =
    visitorCityGuess && visitorCityGuess.toLowerCase() !== run.city.toLowerCase();

  const current = steps.find((s) => s.agentId === activeId) ?? null;

  return (
    <main className="min-h-screen flex flex-col">
      <ProductionLine steps={steps} activeId={activeId} gated={Boolean(gate)} />

      <div className="fixed bottom-3 left-3 z-40 text-[11px] text-[#22384a] font-mono select-none">
        recorded run · not live
      </div>

      <div className="flex-1 overflow-y-auto stage-scroll px-8 py-8">
        <div className="max-w-[1400px] mx-auto">
          {done ? (
            showOnePager ? (
              <OnePager html={run.artefacts.onePagerHtml} onBack={() => setShowOnePager(false)} />
            ) : (
              <CloseScreen run={run} onOpenOnePager={() => setShowOnePager(true)} />
            )
          ) : (
            <>
              {decisionsRevealed.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mb-8">
                  {decisionsRevealed.map((d, i) => (
                    <span key={i} className="tag bg-[#132B3B] text-gold-lift border border-[#4A3B10]">
                      {d.label}: {d.value}
                    </span>
                  ))}
                  {cityMismatch && (
                    <span className="text-base text-[#4E6C80]">
                      you said {visitorCityGuess} — close, but this run happened in {run.city}
                    </span>
                  )}
                </div>
              )}
              {current && <Stage step={current} />}
            </>
          )}
        </div>
      </div>

      {advance && !gate && (
        <div className="border-t border-edge bg-[#0A1721] px-8 py-4">
          <div className="max-w-[1400px] mx-auto flex items-center gap-6 flex-wrap">
            <button onClick={doAdvance} className="btn btn-primary text-xl">
              Next — {advance.nextStep} {advance.nextTitle}
            </button>
            <span className="text-[#3E5A6C] ml-auto">
              A recorded run — nothing here calls a live model or costs anything.
            </span>
          </div>
        </div>
      )}

      {gate && <GateScreen gate={gate.gate} onSubmit={submitGate} />}
    </main>
  );
}

function Stage({ step }: { step: StepRecord }) {
  if (step.status !== 'done') {
    return (
      <div>
        <div className="flex items-baseline gap-5 flex-wrap">
          <span className="font-display font-bold text-3xl text-edge-lit">{step.step}</span>
          <h1 className="text-3xl">{step.title}</h1>
        </div>
        <p className="text-xl text-[#9DB8CA] mt-3 max-w-[62ch]">{step.oneLiner}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline gap-5 flex-wrap">
        <span className="font-display font-bold text-3xl text-edge-lit">{step.step}</span>
        <h1 className="text-3xl">{step.title}</h1>
        <span className="tag bg-[#132B3B] text-[#7794A8] border border-edge">temperature {step.temperature}</span>
        {step.searchUsed && (
          <span className="tag bg-[#132B3B] text-gold-lift border border-[#4A3B10]">searched the web</span>
        )}
      </div>
      <p className="text-xl text-[#9DB8CA] mt-3 max-w-[62ch]">{step.oneLiner}</p>
      <div className="mt-9">
        <AgentOutput agentId={step.agentId} output={step.output} computed={step.computed} />
      </div>
    </div>
  );
}

function Intro({ onStart }: { onStart: (cityGuess: string) => void }) {
  const [city, setCity] = useState('');

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-8 py-12">
      <div className="w-full max-w-3xl">
        <div className="flex items-center gap-4 mb-14">
          <Wordmark size={52} />
          <div>
            <div className="font-serif text-2xl text-gold leading-none">Aarambh Studio</div>
            <div className="text-chip uppercase tracking-[0.16em] text-[#4E6C80] font-semibold mt-1.5">
              Enterprise AI · Bond Business School — recorded run
            </div>
          </div>
        </div>

        <h1 className="text-4xl md:text-5xl max-w-[18ch] leading-[1.05]">
          Twelve agents start a business. Watch it happen.
        </h1>
        <p className="text-xl text-[#9DB8CA] mt-7 max-w-[54ch]">
          This is one real, complete session, recorded and replayed exactly as it happened —
          a low-sugar drink for children, from an idea to a printable business plan, with three
          moments where the room decided what happened next.
        </p>
        <p className="text-lg text-[#4E6C80] mt-4 max-w-[54ch]">
          Nothing on this page calls a live model. No API key, no cost, and it never runs out —
          click through it as many times as you like.
        </p>

        <form
          className="mt-14"
          onSubmit={(e) => {
            e.preventDefault();
            onStart(city);
          }}
        >
          <label htmlFor="city" className="block text-lg text-[#9DB8CA] mb-4">
            Before it starts — which Indian city would you have picked?
          </label>
          <div className="flex flex-wrap gap-4">
            <input
              id="city"
              autoFocus
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Mumbai, Bengaluru, Pune…"
              className="flex-1 min-w-[280px] bg-[#0A1721] border-2 border-edge-lit rounded-xl px-6 py-5 text-2xl text-white placeholder:text-[#3E5A6C] focus:border-gold outline-none"
            />
            <button type="submit" className="btn btn-primary text-2xl px-12 py-5">
              Watch it run →
            </button>
          </div>
          <p className="text-base text-[#4E6C80] mt-4">
            This run already happened — the room picked its own city before agent 01 spoke.
            Type a guess to compare, or leave it blank and just watch.
          </p>
        </form>

        <p className="text-base text-[#4E6C80] mt-8">
          Want the version that runs live, on your own OpenRouter key?{' '}
          <a
            href="https://github.com/AfroozPL/India-Agents-Drink-Multiagents"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-gold-lift"
          >
            Clone it from GitHub
          </a>
          .
        </p>
      </div>
    </main>
  );
}
