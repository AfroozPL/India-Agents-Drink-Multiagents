'use client';

import type { StepRecord } from '@/lib/store/types';

/**
 * SCREEN 2 — THE PRODUCTION LINE
 *
 * The persistent element, across the top of every screen. Ten chips, each
 * showing its agent's temperature and whether it used search.
 *
 * This is how the audience understands the architecture without anyone
 * explaining it. Nobody has to say "these are separately configured
 * specialists" — the strip shows twelve different temperatures and two search
 * badges, and the point makes itself. It is also the only place the room can
 * see how far through the session they are.
 */
export function ProductionLine({
  steps,
  activeId,
  gated,
}: {
  steps: StepRecord[];
  activeId: string | null;
  gated: boolean;
}) {
  return (
    <div className="border-b border-edge bg-[#0A1721] px-6 py-3 overflow-x-auto">
      <div className="flex items-stretch gap-2 min-w-max">
        {steps.map((s) => {
          const active = s.agentId === activeId;
          const isGate = gated && active;
          return (
            <div
              key={s.agentId}
              aria-current={active ? 'step' : undefined}
              className={[
                'flex flex-col justify-between rounded-lg border px-3 py-2 min-w-[104px] transition-colors',
                s.status === 'done'
                  ? 'border-[#2C5C48] bg-ok-bg'
                  : isGate
                    ? 'border-gold bg-[#241C02]'
                    : active
                      ? 'border-gold bg-[#132B3B] animate-pulseRing'
                      : s.status === 'error'
                        ? 'border-[#5C2A1B] bg-alarm-bg'
                        : 'border-edge bg-transparent',
              ].join(' ')}
            >
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-display font-bold text-chip ${
                    s.status === 'done' ? 'text-ok' : active ? 'text-gold-lift' : 'text-[#3E5A6C]'
                  }`}
                >
                  {s.step}
                </span>
                {s.searchUsed && (
                  <span
                    className="text-[10px] leading-none px-1 py-0.5 rounded bg-[#132B3B] text-[#7794A8] border border-edge"
                    title="This agent searched the web"
                  >
                    ⌕
                  </span>
                )}
              </div>
              <div
                className={`text-chip leading-tight mt-1 ${
                  active ? 'text-white font-semibold' : s.status === 'done' ? 'text-[#5D8C74]' : 'text-[#4E6C80]'
                }`}
              >
                {s.title}
              </div>
              {/* The temperature, on every chip. The variation is itself the
                  teaching point: these are configured specialists, not one
                  chatbot wearing ten hats. */}
              <div className="text-[11px] font-mono mt-1 text-[#3E5A6C]">t {s.temperature}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
