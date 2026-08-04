'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Wordmark } from '@/components/Wordmark';

/**
 * SCREEN 1 — THE START SCREEN
 *
 * This sits on the projector while the facilitator introduces the session, so
 * it is a title card first and a form second. A city field, a Start button,
 * and a way into a saved run. Nothing else — no settings, no model picker, no
 * developer chrome. Anything on this screen is something thirty people are
 * reading instead of listening.
 *
 * Replay is here, deliberately, and deliberately does not look like a fallback.
 * If the venue Wi-Fi has died the facilitator needs one click, with no
 * terminal, no environment variable and no restart — and the room must not be
 * able to tell which button was pressed.
 */
export default function StartScreen() {
  // The live pipeline needs a persistent server, a writable disk and an
  // OpenRouter key — none of which exist on a public serverless deployment.
  // `NEXT_PUBLIC_DEMO_MODE` is set only on that separate public deployment
  // (never in `.env.local`), so the laptop build used on stage is untouched.
  if (process.env.NEXT_PUBLIC_DEMO_MODE === '1') {
    return <PublicDemoStart />;
  }
  return <LiveStartScreen />;
}

function LiveStartScreen() {
  const router = useRouter();
  const [city, setCity] = useState('');
  const [saved, setSaved] = useState<{ id: string; city: string; createdAt: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReplay, setShowReplay] = useState(false);

  useEffect(() => {
    fetch('/api/runs')
      .then((r) => r.json())
      .then((d) => setSaved(d.runs ?? []))
      .catch(() => setSaved([]));
  }, []);

  async function start(replayRunId?: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city: city.trim() || 'Pune', replayRunId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not start.');
      router.push(`/studio/${data.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-8 py-12">
      <div className="w-full max-w-4xl">
        <div className="flex items-center gap-4 mb-14">
          <Wordmark size={52} />
          <div>
            <div className="font-serif text-2xl text-gold leading-none">Aarambh Studio</div>
            <div className="text-chip uppercase tracking-[0.16em] text-[#4E6C80] font-semibold mt-1.5">
              Enterprise AI · Bond Business School
            </div>
          </div>
        </div>

        <h1 className="text-4xl md:text-5xl max-w-[16ch] leading-[1.05]">
          Ten agents that start a business
        </h1>
        <p className="text-xl text-[#9DB8CA] mt-7 max-w-[46ch]">
          A low-sugar drink for children, from an idea to a printable business plan.
          Nothing here is pre-made.
        </p>

        <form
          className="mt-14"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) start();
          }}
        >
          <label htmlFor="city" className="block text-lg text-[#9DB8CA] mb-4">
            Which Indian city are we starting this business in?
          </label>
          <div className="flex flex-wrap gap-4">
            <input
              id="city"
              autoFocus
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Pune"
              disabled={busy}
              className="flex-1 min-w-[280px] bg-[#0A1721] border-2 border-edge-lit rounded-xl px-6 py-5 text-2xl text-white placeholder:text-[#3E5A6C] focus:border-gold outline-none"
            />
            <button type="submit" disabled={busy} className="btn btn-primary text-2xl px-12 py-5">
              {busy ? 'Starting…' : 'Start'}
            </button>
          </div>
        </form>

        {error && (
          <p className="mt-6 text-lg text-alarm bg-alarm-bg border border-[#5C2A1B] rounded-xl px-5 py-4">
            {error}
          </p>
        )}

        {/* Low-key on purpose. The facilitator knows where it is; the room has
            no reason to wonder what it does. */}
        <div className="mt-16 pt-8 border-t border-edge">
          {!showReplay ? (
            <button
              onClick={() => setShowReplay(true)}
              className="text-base text-[#4E6C80] hover:text-gold-lift underline underline-offset-4"
            >
              Replay a saved run
            </button>
          ) : (
            <div>
              <div className="text-chip uppercase tracking-[0.14em] text-gold font-semibold mb-4">
                Saved runs
              </div>
              {saved.length === 0 ? (
                <p className="text-[#7794A8]">
                  None on disk yet. Complete a run, then <code className="font-mono">npm run save-golden</code>.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {saved.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => start(r.id)}
                      disabled={busy}
                      className="card px-5 py-4 text-left hover:border-gold flex justify-between items-center gap-4"
                    >
                      <span className="text-lg text-white">
                        {r.id === 'golden' ? 'Golden run' : r.id}
                      </span>
                      <span className="text-base text-[#7794A8]">
                        {r.city} · {new Date(r.createdAt).toLocaleString('en-AU')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <a href="/check" className="inline-block mt-6 text-base text-[#4E6C80] hover:text-gold-lift underline underline-offset-4">
                Pre-flight check
              </a>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * The public deployment's landing. It deliberately does not offer "Start" or
 * "Replay a saved run" — both call `/api/run`, which needs a persistent
 * server and a writable disk that a serverless deployment does not have.
 * `/replay` is the safe equivalent: a fully client-side, pre-recorded replay
 * of one real run, guarded server-side too (see `/api/run/route.ts`).
 */
function PublicDemoStart() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-8 py-12">
      <div className="w-full max-w-3xl">
        <div className="flex items-center gap-4 mb-14">
          <Wordmark size={52} />
          <div>
            <div className="font-serif text-2xl text-gold leading-none">Aarambh Studio</div>
            <div className="text-chip uppercase tracking-[0.16em] text-[#4E6C80] font-semibold mt-1.5">
              Enterprise AI · Bond Business School
            </div>
          </div>
        </div>

        <h1 className="text-4xl md:text-5xl max-w-[16ch] leading-[1.05]">
          Twelve agents that start a business
        </h1>
        <p className="text-xl text-[#9DB8CA] mt-7 max-w-[46ch]">
          This public page is a recorded replay of one real, complete session — nothing here
          calls a live model, so it never runs out for whoever clicks it next.
        </p>

        <a href="/replay" className="btn btn-primary text-2xl px-12 py-5 mt-10 inline-block">
          Watch it run →
        </a>
      </div>
    </main>
  );
}
