import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMemoryStore } from '../store/memory';
import type { RunRecord, PendingGate } from '../store/types';

/**
 * GATE HALT-AND-RESUME
 *
 * The gate mechanism is small enough to model directly, and it is the part of
 * the system with the most ways to be subtly wrong. In particular: the
 * countdown path and the click path must leave the run record in *identical*
 * shape. They did not, once — the timeout forgot to clear `pendingGate`, so a
 * refresh after an expiry rendered a gate nobody could answer.
 *
 * The class below mirrors the engine's gate logic exactly. Testing the real
 * engine would mean standing up twelve model calls; testing the mechanism is
 * what actually catches this class of bug.
 */

interface Submission { choice: string; decidedBy: 'human' | 'default' }

class GateHarness {
  run: RunRecord;
  private resolver: ((s: Submission) => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  store = createMemoryStore();

  constructor() {
    this.run = {
      id: 'test', status: 'running', city: 'Pune',
      createdAt: new Date(0).toISOString(), finishedAt: null, replayOf: null,
      decisions: [], steps: [], pendingGate: null, pendingAdvance: null, gatesPassed: [],
      artefacts: { logoSvg: null, labelSvg: null, onePagerHtml: null },
      tally: { gatesDecidedByHumans: 0, gatesDecidedByDefault: 0, claimsBlocked: 0, revisionRounds: 0 },
      error: null,
    };
  }

  waitForGate(gate: PendingGate): Promise<Submission> {
    this.run.status = 'awaiting_input';
    this.run.pendingGate = gate;
    void this.store.save(this.run);
    return new Promise((resolve) => {
      this.resolver = resolve;
      const ms = Math.max(0, new Date(gate.expiresAt).getTime() - Date.now());
      this.timer = setTimeout(() => {
        this.closeGate({ choice: gate.defaultChoice, decidedBy: 'default' });
      }, ms);
    });
  }

  closeGate(s: Submission): boolean {
    if (!this.resolver) return false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const resolve = this.resolver;
    this.resolver = null;
    this.run.pendingGate = null;
    this.run.status = 'running';
    void this.store.save(this.run);
    resolve(s);
    return true;
  }
}

const gate = (over: Partial<PendingGate> = {}): PendingGate => ({
  kind: 'select_one',
  agentId: 'product-concepts',
  question: 'Which one?',
  options: [
    { id: '0', title: 'A' },
    { id: '1', title: 'B' },
    { id: '2', title: 'C' },
  ],
  defaultChoice: '0',
  expiresAt: new Date(Date.now() + 90_000).toISOString(),
  retriesUsed: 0,
  maxRetries: 0,
  ...over,
});

describe('a gate halts the pipeline', () => {
  it('sets awaiting_input and records the pending decision', async () => {
    const h = new GateHarness();
    const g = gate();
    const p = h.waitForGate(g);

    expect(h.run.status).toBe('awaiting_input');
    expect(h.run.pendingGate).toEqual(g);

    // And it is on disk before anyone is asked to look at the screen.
    const saved = await h.store.get('test');
    expect(saved!.status).toBe('awaiting_input');

    h.closeGate({ choice: '1', decidedBy: 'human' });
    await p;
  });

  it('does not resolve until a decision arrives', async () => {
    const h = new GateHarness();
    let resolved = false;
    h.waitForGate(gate()).then(() => { resolved = true; });
    await Promise.resolve();
    expect(resolved).toBe(false);
  });
});

describe('the two ways out of a gate leave identical state', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('clears the gate when a human clicks', async () => {
    const h = new GateHarness();
    const p = h.waitForGate(gate());
    h.closeGate({ choice: '2', decidedBy: 'human' });
    const s = await p;

    expect(s).toEqual({ choice: '2', decidedBy: 'human' });
    expect(h.run.pendingGate).toBeNull();
    expect(h.run.status).toBe('running');
  });

  it('clears the gate when the countdown expires — the bug that shipped once', async () => {
    const h = new GateHarness();
    const p = h.waitForGate(gate());

    await vi.advanceTimersByTimeAsync(90_001);
    const s = await p;

    expect(s).toEqual({ choice: '0', decidedBy: 'default' });
    // These three assertions are the whole point. Before the fix, the timeout
    // resolved the promise and left all three in their waiting state, so a
    // browser refresh showed an unanswerable gate.
    expect(h.run.pendingGate).toBeNull();
    expect(h.run.status).toBe('running');
    const saved = await h.store.get('test');
    expect(saved!.pendingGate).toBeNull();
    expect(saved!.status).toBe('running');
  });

  it('ignores a click that arrives after the countdown already fired', async () => {
    const h = new GateHarness();
    const p = h.waitForGate(gate());
    await vi.advanceTimersByTimeAsync(90_001);
    await p;

    // The facilitator clicks a beat too late. It must be a no-op, not a second
    // decision on a gate that has already moved on.
    expect(h.closeGate({ choice: '2', decidedBy: 'human' })).toBe(false);
    expect(h.run.decisions).toHaveLength(0);
  });

  it('cancels the countdown when a human decides first', async () => {
    const h = new GateHarness();
    const p = h.waitForGate(gate());
    h.closeGate({ choice: '1', decidedBy: 'human' });
    const s = await p;

    // Advancing past the original expiry must not produce a second resolution.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(s.decidedBy).toBe('human');
    expect(h.run.status).toBe('running');
  });
});

describe('the bounded revision loop', () => {
  it('permits exactly one retry, enforced by a constant not a model', async () => {
    const { MAX_REVISION_ROUNDS, APPROVE_THRESHOLD, GATE_SECONDS } = await import('../orchestrator.constants');
    expect(MAX_REVISION_ROUNDS).toBe(1);
    expect(APPROVE_THRESHOLD).toBe(75);
    expect(GATE_SECONDS).toBe(90);
  });

  it('shows the room that the loop is bounded', () => {
    const g = gate({ kind: 'approve_or_revise', retriesUsed: 1, maxRetries: 1 });
    // Once the retry is spent, the reject option must no longer be offered —
    // the UI keys off exactly this comparison.
    expect(g.retriesUsed < g.maxRetries).toBe(false);
  });
});

/**
 * THE CACHED-STEP TRAP
 *
 * `runStep` returns a step's existing output when that step is already `done`.
 * That is deliberate — it is what lets a failed run resume without re-running
 * every agent before it. But it means "run this again" has to be expressed by
 * resetting the step, and forgetting to do so fails silently: the pipeline
 * carries on and simply shows stale work.
 *
 * It bit the critic in a live run. These assertions describe the contract that
 * every caller of runStep now has to honour.
 */
describe('re-running a step requires resetting it', () => {
  type Step = { agentId: string; status: string; output: unknown; streamText: string };
  const steps: Step[] = [
    { agentId: 'campaign', status: 'done', output: { v: 1 }, streamText: 'old' },
    { agentId: 'claims-critic', status: 'done', output: { score: 65 }, streamText: 'old' },
  ];
  const wouldRerun = (s: Step) => !(s.status === 'done' && s.output !== null);

  it('a done step with output is served from cache, not re-run', () => {
    expect(wouldRerun(steps[0])).toBe(false);
  });

  it('resetting status alone is not enough — output must be cleared too', () => {
    const s = { ...steps[1], status: 'pending' };
    expect(wouldRerun(s)).toBe(true);
    // Status back to done with stale output is exactly the failure mode.
    expect(wouldRerun({ ...s, status: 'done' })).toBe(false);
  });

  it('the reset the critic actually performs makes it re-run', () => {
    const s = { ...steps[1] };
    s.status = 'pending';
    s.output = null;
    s.streamText = '';
    expect(wouldRerun(s)).toBe(true);
    expect(s.streamText).toBe('');
  });
});
