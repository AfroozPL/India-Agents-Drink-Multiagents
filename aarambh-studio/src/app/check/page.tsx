'use client';

import { useEffect, useState } from 'react';
import { Wordmark } from '@/components/Wordmark';

interface Row { name: string; pass: boolean; detail: string; fix?: string }

/**
 * PRE-FLIGHT, ten minutes before the room fills.
 *
 * Every row must be green. Readable at a glance, from across a desk, by
 * somebody who is nervous. No terminal, no logs, no JSON.
 */
export default function Check() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ok, setOk] = useState(false);
  const [checking, setChecking] = useState(true);

  const load = () => {
    setChecking(true);
    fetch('/api/check')
      .then((r) => r.json())
      .then((d) => { setRows(d.rows); setOk(d.ok); })
      .catch(() => setRows([{ name: 'The check itself failed', pass: false, detail: 'The server did not respond.' }]))
      .finally(() => setChecking(false));
  };

  useEffect(load, []);

  return (
    <main className="min-h-screen px-8 py-12">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4">
          <Wordmark size={44} />
          <div>
            <h1 className="text-3xl">Pre-flight</h1>
            <p className="text-[#7794A8]">Every row must pass before the room comes in.</p>
          </div>
        </div>

        {checking && !rows && <p className="mt-10 text-2xl text-[#7794A8]">Checking…</p>}

        {rows && (
          <>
            <div className={`mt-10 rounded-xl px-7 py-6 border-2 ${ok ? 'border-ok bg-ok-bg' : 'border-alarm bg-alarm-bg'}`}>
              <div className={`text-3xl font-display font-bold ${ok ? 'text-ok' : 'text-alarm'}`}>
                {ok ? 'Ready.' : 'Not ready.'}
              </div>
              <p className={`mt-1.5 text-lg ${ok ? 'text-[#9FD9BE]' : 'text-[#E0AF9E]'}`}>
                {ok
                  ? 'Leave the start screen on the projector. It is your title card.'
                  : 'Fix the red rows below, then check again.'}
              </p>
            </div>

            <div className="card mt-6 divide-y divide-edge">
              {rows.map((r) => (
                <div key={r.name} className="px-6 py-5 flex gap-5 items-start">
                  <span
                    className={`flex-none w-8 h-8 rounded-full grid place-items-center font-bold ${
                      r.pass ? 'bg-ok-bg text-ok border border-ok' : 'bg-alarm-bg text-alarm border border-alarm'
                    }`}
                    aria-label={r.pass ? 'pass' : 'fail'}
                  >
                    {r.pass ? '✓' : '✕'}
                  </span>
                  <div className="flex-1">
                    <div className="text-xl text-white">{r.name}</div>
                    <div className="text-[#9DB8CA] mt-1 break-words">{r.detail}</div>
                    {!r.pass && r.fix && (
                      <div className="text-gold-lift mt-2">→ {r.fix}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-4 mt-8 flex-wrap">
              <button onClick={load} disabled={checking} className="btn btn-primary text-xl">
                {checking ? 'Checking…' : 'Check again'}
              </button>
              <a href="/" className="btn text-xl">To the start screen</a>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
