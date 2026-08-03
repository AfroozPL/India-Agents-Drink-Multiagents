'use client';

import { useEffect, useRef, useState } from 'react';
import type { PendingGate } from '@/lib/store/types';
import { Svg } from './bits';

/**
 * SCREEN 4 — THE GATES
 *
 * A full-screen takeover, impossible to mistake for anything else. Three
 * things must be unmissable from six metres:
 *
 *   1. What is being decided.
 *   2. That the system has genuinely stopped — "waiting, and consuming
 *      nothing". Not a spinner pretending to think. The audience needs to see
 *      that the halt is real, because that is what makes their decision real.
 *   3. The countdown, and what happens when it runs out.
 *
 * The countdown is a feature, not a fallback. If the room cannot converge, let
 * it expire: the system takes its default, records `decidedBy: 'default'`, and
 * moves on — and the facilitator gets to say "notice it did not hang, that is
 * a design decision." A stall becomes a teaching moment.
 *
 * Fully keyboard-operable: arrows move, Enter confirms. The facilitator is
 * talking to a room and cannot hunt for a cursor.
 */
export function GateScreen({
  gate,
  onSubmit,
}: {
  gate: PendingGate;
  onSubmit: (payload: { choice: string; reason?: string; editedText?: string }) => void;
}) {
  const [focus, setFocus] = useState(0);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [draft, setDraft] = useState(gate.draft ?? '');
  const [left, setLeft] = useState(() =>
    Math.max(0, Math.round((new Date(gate.expiresAt).getTime() - Date.now()) / 1000)),
  );
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    const t = setInterval(() => {
      setLeft(Math.max(0, Math.round((new Date(gate.expiresAt).getTime() - Date.now()) / 1000)));
    }, 250);
    return () => clearInterval(t);
  }, [gate.expiresAt]);

  const send = (payload: { choice: string; reason?: string; editedText?: string }) => {
    if (submitted.current) return;
    submitted.current = true;
    onSubmit(payload);
  };

  // Keyboard. Deliberately simple — under the gaze of thirty people, a fiddly
  // interaction is a failure mode.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === 'TEXTAREA';
      if (typing && e.key !== 'Enter') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocus((f) => Math.min(gate.options.length - 1, f + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFocus((f) => Math.max(0, f - 1));
      } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !typing)) {
        e.preventDefault();
        if (gate.kind === 'edit_before_send') send({ choice: draft, editedText: draft });
        else if (rejecting) send({ choice: 'reject', reason });
        else send({ choice: gate.options[focus]?.id ?? gate.defaultChoice });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, gate, rejecting, reason, draft]);

  useEffect(() => {
    if (rejecting) reasonRef.current?.focus();
  }, [rejecting]);
  useEffect(() => {
    if (gate.kind === 'edit_before_send') draftRef.current?.focus();
  }, [gate.kind]);

  const low = left <= 20;

  return (
    <div className="fixed inset-0 z-50 bg-navy-deep overflow-y-auto">
      <div className="min-h-full flex flex-col px-8 py-8 max-w-[1500px] mx-auto w-full">
        <div className="flex items-start justify-between gap-8 flex-wrap">
          <div>
            <div className="tag bg-[#241C02] text-gold border border-[#4A3B10]">
              The system has stopped and is waiting for you
            </div>
            <h1 className="text-3xl md:text-4xl mt-5 max-w-[24ch]">{gate.question}</h1>
          </div>

          <div className="text-right">
            <div className={`font-display font-bold text-5xl tabular-nums ${low ? 'text-alarm' : 'text-gold-lift'}`}>
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </div>
            <div className="text-chip uppercase tracking-[0.14em] text-[#4E6C80] font-semibold mt-1">
              then it takes its default
            </div>
            {gate.maxRetries > 0 && (
              <div className="mt-4 tag bg-[#132B3B] text-[#9DB8CA] border border-edge">
                revision {gate.retriesUsed} of {gate.maxRetries}
              </div>
            )}
          </div>
        </div>

        {/* Said plainly, because it is the whole point of a gate. */}
        <p className="text-xl text-[#7794A8] mt-4">
          Nothing is running. No tokens are being consumed. It will sit here until you decide.
        </p>

        <div className="flex-1 mt-8">
          {gate.kind === 'edit_before_send' ? (
            <EditGate
              gate={gate}
              draft={draft}
              setDraft={setDraft}
              draftRef={draftRef}
              onApprove={() => send({ choice: draft, editedText: draft })}
            />
          ) : (
            <>
              <div className={`grid gap-5 ${gate.options.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                {gate.options.map((o, i) => (
                  <button
                    key={o.id}
                    onClick={() => send({ choice: o.id })}
                    onMouseEnter={() => setFocus(i)}
                    className={`text-left card p-7 transition-colors ${
                      focus === i && !rejecting ? 'border-gold bg-[#132B3B]' : 'hover:border-edge-lit'
                    }`}
                  >
                    <div className="text-chip font-bold text-gold-deep">OPTION {i + 1}</div>
                    {o.svg && (
                      <Svg markup={o.svg} className="w-36 h-36 my-5 [&>svg]:w-full [&>svg]:h-full" />
                    )}
                    <div className="text-3xl text-white mt-2">{o.title}</div>
                    {o.subtitle && <div className="text-xl text-gold-lift mt-2">{o.subtitle}</div>}
                    {o.body?.map((b, j) => (
                      <p key={j} className="text-[#9DB8CA] mt-2.5">{b}</p>
                    ))}
                    {o.colours && (
                      <div className="flex gap-2 mt-5">
                        {o.colours.map((c) => (
                          <div key={c} className="h-10 flex-1 rounded-md border border-edge" style={{ background: c }} />
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* The third option, and the one that makes this gate matter.
                  Make sure the room hears that "neither" is allowed. */}
              {gate.kind === 'approve_or_revise' && gate.retriesUsed < gate.maxRetries && (
                <div className="mt-7">
                  {!rejecting ? (
                    <button onClick={() => setRejecting(true)} className="btn text-xl w-full py-6 border-alarm text-[#E0AF9E]">
                      Neither — send it back with a reason
                    </button>
                  ) : (
                    <div className="card p-7 border-alarm">
                      <label htmlFor="reason" className="block text-xl text-white mb-3">
                        Tell it, in their words, what is wrong.
                      </label>
                      <textarea
                        id="reason"
                        ref={reasonRef}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={3}
                        className="w-full bg-[#0A1721] border-2 border-edge-lit rounded-xl px-5 py-4 text-xl text-white outline-none focus:border-gold"
                        placeholder="Type exactly what they said."
                      />
                      <div className="flex gap-3 mt-4 flex-wrap">
                        <button onClick={() => send({ choice: 'reject', reason })} className="btn btn-primary text-xl">
                          Send it back — one retry only
                        </button>
                        <button onClick={() => setRejecting(false)} className="btn text-xl">Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-8 text-base text-[#3E5A6C]">
          ← → to move · Enter to confirm
        </p>
      </div>
    </div>
  );
}

/**
 * GATE 3 — `edit_before_send`.
 *
 * An editable field, not a choice. Someone in the room dictates a sentence,
 * the facilitator types it, then approves. Human accountability at the exact
 * point of publication — probably the most reassuring thirty seconds of the
 * session for this audience.
 */
function EditGate({
  gate,
  draft,
  setDraft,
  draftRef,
  onApprove,
}: {
  gate: PendingGate;
  draft: string;
  setDraft: (s: string) => void;
  draftRef: React.RefObject<HTMLTextAreaElement | null>;
  onApprove: () => void;
}) {
  const o = gate.options[0];
  return (
    <div className="max-w-[70ch]">
      <div className="card p-6 border-alarm">
        <div className="text-chip uppercase tracking-[0.12em] text-[#E0AF9E] font-semibold">The comment</div>
        <div className="text-2xl text-gold-lift mt-2">“{o?.title}”</div>
        {o?.subtitle && <div className="text-[#9DB8CA] mt-3">{o.subtitle}</div>}
      </div>

      <label htmlFor="draft" className="block text-xl text-white mt-7 mb-3">
        Type what she says it should say. Slowly — let them watch it appear.
      </label>
      <textarea
        id="draft"
        ref={draftRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={7}
        className="w-full bg-[#0A1721] border-2 border-edge-lit rounded-xl px-6 py-5 text-2xl leading-relaxed text-white outline-none focus:border-gold"
      />
      <button onClick={onApprove} className="btn btn-primary text-2xl mt-5 px-12 py-5">
        Approve and send
      </button>
      <p className="text-lg text-[#7794A8] mt-4">
        Nothing goes to a customer without a person approving it.
      </p>
    </div>
  );
}
