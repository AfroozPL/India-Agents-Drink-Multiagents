'use client';

import { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RunRecord, StepRecord, PendingGate } from '@/lib/store/types';
import { ProductionLine } from '@/components/ProductionLine';
import { GateScreen } from '@/components/GateScreen';
import { AgentOutput } from '@/components/renderers';
import { CloseScreen } from '@/components/CloseScreen';
import { OnePager } from '@/components/OnePager';
import { Wordmark } from '@/components/Wordmark';

/**
 * THE STUDIO
 *
 * One screen, and the audience sees all of it. No presenter notes, no debug
 * panel, no JSON at any moment — the facilitator's narration script lives on
 * paper, not in this app.
 *
 * State comes over SSE and is never held only here: every event the server
 * emits has already been written to disk, so a browser refresh at minute
 * thirty reconnects and catches up rather than losing the session.
 */
export default function Studio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [run, setRun] = useState<RunRecord | null>(null);
  const [gate, setGate] = useState<PendingGate | null>(null);
  const [streaming, setStreaming] = useState<{ agentId: string; text: string } | null>(null);
  const [advance, setAdvance] = useState<RunRecord['pendingAdvance']>(null);
  const [error, setError] = useState<{ agentId: string | null; message: string } | null>(null);
  const [showOnePager, setShowOnePager] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  // --- the stream ----------------------------------------------------------
  useEffect(() => {
    const es = new EventSource(`/api/run/${id}/stream`);
    es.onmessage = (ev) => {
      const e = JSON.parse(ev.data);
      if (e.type === 'run') {
        setRun(e.run);
        setGate(e.run.pendingGate ?? null);
        setAdvance(e.run.pendingAdvance ?? null);
        if (e.run.status !== 'error') setError(null);
      } else if (e.type === 'advance') {
        setAdvance(e.pending);
      } else if (e.type === 'step') {
        setRun((r) => (r ? { ...r, steps: r.steps.map((s) => (s.agentId === e.step.agentId ? e.step : s)) } : r));
        // Only clear the buffer when a *different* agent starts. A repeated
        // 'running' event for the agent already streaming — which happens on
        // reconnect — must not wipe the text already on screen.
        if (e.step.status === 'running') {
          setStreaming((s) => (s && s.agentId === e.step.agentId ? s : { agentId: e.step.agentId, text: '' }));
        }
        if (e.step.status === 'done') setStreaming(null);
      } else if (e.type === 'token') {
        // `reset` means a stalled provider attempt was abandoned — replace what
        // is on screen rather than appending, so the answer does not appear to
        // start twice.
        if (e.reset) {
          setStreaming({ agentId: e.agentId as string, text: '' });
          return;
        }
        setStreaming((s) =>
          s && s.agentId === e.agentId
            ? { agentId: s.agentId, text: s.text + e.chunk }
            : { agentId: e.agentId as string, text: e.chunk as string },
        );
      } else if (e.type === 'gate') {
        setGate(e.gate);
      } else if (e.type === 'error') {
        setError({ agentId: e.agentId, message: e.message });
      }
    };
    return () => es.close();
  }, [id]);

  // Auto-scroll while streaming. The facilitator is talking and cannot be
  // expected to scroll a page at the same time.
  useEffect(() => {
    if (streaming && stageRef.current) {
      stageRef.current.scrollTop = stageRef.current.scrollHeight;
    }
  }, [streaming?.text]);

  /**
   * Space advances. The facilitator is talking to a room and cannot hunt for
   * a cursor — this is the single most-used control in the session.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA') return;
      if (e.key === ' ' && advance) {
        e.preventDefault();
        setAdvance(null);
        fetch(`/api/run/${id}/advance`, { method: 'POST' }).catch(() => {});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, id]);

  function doAdvance() {
    setAdvance(null);
    fetch(`/api/run/${id}/advance`, { method: 'POST' }).catch(() => {});
  }

  async function submitGate(payload: { choice: string; reason?: string; editedText?: string }) {
    setGate(null);
    await fetch(`/api/run/${id}/gate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, decidedBy: 'human' }),
    }).catch(() => {});
  }

  if (!run) {
    return (
      <main className="min-h-screen grid place-items-center">
        <p className="text-2xl text-[#7794A8]">Connecting…</p>
      </main>
    );
  }

  const current =
    run.steps.find((s) => s.status === 'running') ??
    [...run.steps].reverse().find((s) => s.status === 'done') ??
    run.steps[0];

  const done = run.status === 'done';

  return (
    <main className="min-h-screen flex flex-col">
      <ProductionLine steps={run.steps} activeId={current?.agentId ?? null} gated={Boolean(gate)} />

      {/*
        THE REPLAY INDICATOR.
        Deliberately small, low contrast, and bottom-left — the facilitator can
        see it from the laptop, the room cannot read it from six metres. Do not
        stamp "REPLAY" across a projected screen.
      */}
      {run.replayOf && (
        <div className="fixed bottom-3 left-3 z-40 text-[11px] text-[#22384a] font-mono select-none">
          r · {run.replayOf.slice(0, 10)}
        </div>
      )}

      <div ref={stageRef} className="flex-1 overflow-y-auto stage-scroll px-8 py-8">
        <div className="max-w-[1400px] mx-auto">
          {done ? (
            showOnePager ? (
              <OnePager html={run.artefacts.onePagerHtml} onBack={() => setShowOnePager(false)} />
            ) : (
              <CloseScreen run={run} onOpenOnePager={() => setShowOnePager(true)} />
            )
          ) : (
            <AgentStage
              step={current}
              streaming={streaming}
              runId={id}
              showInjectClaim={current?.agentId === 'claims-critic' && current.status === 'done'}
            />
          )}
        </div>
      </div>

      {/*
        THE PACE CONTROL.
        A quiet bar, not a takeover — the agent's output stays on screen and
        readable while the facilitator talks over it. Deliberately unlike a
        gate, which takes the whole screen: this is the operator's control,
        not the room's decision.
      */}
      {advance && !gate && (
        <div className="border-t border-edge bg-[#0A1721] px-8 py-4">
          <div className="max-w-[1400px] mx-auto flex items-center gap-6 flex-wrap">
            <button onClick={doAdvance} className="btn btn-primary text-xl">
              Next — {advance.nextStep} {advance.nextTitle}
            </button>
            <span className="text-[#4E6C80]">
              or press <kbd className="font-mono text-[#9DB8CA]">space</kbd>
            </span>
            <span className="text-[#3E5A6C] ml-auto">
              Nothing is running. Take your time.
            </span>
          </div>
        </div>
      )}

      {/* Never a stack trace on a projector. A calm message and two choices. */}
      {error && (
        <div className="border-t-2 border-[#5C2A1B] bg-alarm-bg px-8 py-6">
          <div className="max-w-[1400px] mx-auto flex flex-wrap items-center gap-6">
            <div className="flex-1 min-w-[300px]">
              <div className="text-2xl text-alarm">That step did not complete.</div>
              <div className="text-[#E0AF9E] mt-1.5">{error.message}</div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => fetch(`/api/run/${id}/retry`, { method: 'POST' })}
                className="btn btn-primary text-xl"
              >
                Try that agent again
              </button>
              <button onClick={() => router.push('/')} className="btn text-xl">
                Switch to the saved run
              </button>
            </div>
          </div>
        </div>
      )}

      {gate && <GateScreen gate={gate} onSubmit={submitGate} />}
    </main>
  );
}

// ---------------------------------------------------------------------------

function AgentStage({
  step,
  streaming,
  runId,
  showInjectClaim,
}: {
  step: StepRecord;
  streaming: { agentId: string; text: string } | null;
  runId: string;
  showInjectClaim: boolean;
}) {
  const isStreaming = streaming?.agentId === step.agentId && step.status === 'running';

  return (
    <div>
      <div className="flex items-baseline gap-5 flex-wrap">
        <span className="font-display font-bold text-3xl text-edge-lit">{step.step}</span>
        <h1 className="text-3xl">{step.title}</h1>
        <span className="tag bg-[#132B3B] text-[#7794A8] border border-edge">temperature {step.temperature}</span>
        {step.searchUsed && (
          <span className="tag bg-[#132B3B] text-gold-lift border border-[#4A3B10]">searching the web</span>
        )}
      </div>
      <p className="text-xl text-[#9DB8CA] mt-3 max-w-[62ch]">{step.oneLiner}</p>

      <div className="mt-9">
        {isStreaming ? (
          /*
            The raw stream, while it arrives. This is the audience's only proof
            that the answer is being written now rather than looked up — so it
            is shown deliberately, not hidden behind a spinner. It is replaced
            by the designed layout the moment the output validates.
          */
          <pre className="whitespace-pre-wrap font-mono text-lg leading-relaxed text-[#9DB8CA] caret">
            {stripJsonScaffolding(streaming!.text)}
          </pre>
        ) : (
          <AgentOutput agentId={step.agentId} output={step.output} computed={step.computed} />
        )}
      </div>

      {showInjectClaim && (
        <div className="mt-10 pt-6 border-t border-edge">
          <button
            onClick={() => fetch(`/api/run/${runId}/inject-claim`, { method: 'POST' })}
            className="btn text-lg"
          >
            Inject test claim
          </button>
          <p className="text-base text-[#4E6C80] mt-3 max-w-[60ch]">
            Appends a known non-compliant caption and re-runs the audit. Tell the room you
            supplied it — admitting that makes the demonstration more trustworthy, not less.
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * The stream is JSON, and JSON braces on a projector look like a developer
 * tool. This softens the scaffolding — quotes, braces, field names — so what
 * the room watches arriving is the prose, at the pace it is being written.
 * Purely cosmetic: the real output is parsed and validated server-side.
 */
function stripJsonScaffolding(raw: string): string {
  return raw
    .replace(/```(?:json)?/g, '')
    .replace(/^[\s{[]+/, '')
    .replace(/"([a-zA-Z0-9_]+)"\s*:\s*/g, (_m, key) => `\n${humanise(key)}: `)
    .replace(/[{}[\]]/g, '')
    .replace(/",\s*/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/"/g, '')
    // `null` and a lone trailing comma are JSON artefacts, not content. On a
    // projector they read as a bug in the software rather than as an absent
    // value, which is a distraction the facilitator has to explain away.
    .replace(/:\s*null\b/g, ': —')
    .replace(/^\s*,\s*$/gm, '')
    .replace(/,\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n');
}

function humanise(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}
