import type { Decision } from '../company';

export type RunStatus = 'running' | 'awaiting_input' | 'done' | 'error';
export type StepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';
export type GateKind = 'select_one' | 'approve_or_revise' | 'edit_before_send';

export interface StepRecord {
  step: string;
  agentId: string;
  title: string;
  oneLiner: string;
  status: StepStatus;
  temperature: number;
  model: string;
  searchUsed: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  /** The full prompt sent. Kept for replay and for teaching from afterwards. */
  input: { system: string; prompt: string } | null;
  output: unknown;
  /** Whatever a deterministic module computed for this step. */
  computed: unknown;
  /** The raw text stream, so replay can reproduce the original pacing. */
  streamText: string;
  retries: number;
  error: string | null;
  /** Milliseconds the agent actually took — replay uses this to match the pace. */
  durationMs: number | null;
}

export interface GateOption {
  id: string;
  title: string;
  subtitle?: string;
  body?: string[];
  svg?: string;
  colours?: string[];
}

export interface PendingGate {
  kind: GateKind;
  agentId: string;
  question: string;
  options: GateOption[];
  /** Pre-filled text for `edit_before_send`. */
  draft?: string;
  defaultChoice: string;
  expiresAt: string;
  /** Visible on screen so the room can see the loop is bounded. */
  retriesUsed: number;
  maxRetries: number;
}

export interface RunRecord {
  id: string;
  status: RunStatus;
  city: string;
  createdAt: string;
  finishedAt: string | null;
  /** True when this run is being played back from disk rather than generated. */
  replayOf: string | null;
  decisions: Decision[];
  steps: StepRecord[];
  pendingGate: PendingGate | null;
  /**
   * Which gates have already been answered. `execute()` is re-entered from the
   * top when a failed agent is retried, and a gate the room has already voted
   * on must not be put back on screen.
   */
  gatesPassed: string[];
  /**
   * The pipeline holds here until the facilitator advances.
   *
   * Without this the twelve agents run back to back and the whole session is
   * over in four minutes — the model is far faster than the room. The
   * facilitator needs to narrate, point at the screen, take a question, and
   * let thirty people actually read a set of captions before the next agent
   * paints over them.
   *
   * Distinct from a gate: a gate is a decision the *room* makes, with a
   * countdown, because thirty people deliberating can stall. This is just the
   * pace, held by the one person driving, so it has no countdown.
   */
  pendingAdvance: { afterAgentId: string; nextStep: string; nextTitle: string } | null;
  artefacts: {
    logoSvg: string | null;
    labelSvg: string | null;
    onePagerHtml: string | null;
  };
  /** Headline counts for the close screen. */
  tally: {
    gatesDecidedByHumans: number;
    gatesDecidedByDefault: number;
    claimsBlocked: number;
    revisionRounds: number;
  };
  error: string | null;
}

/**
 * THE STORE, BEHIND AN INTERFACE
 *
 * Two implementations: a JSON file store (the default, and what runs on the
 * day) and an in-memory one for tests.
 *
 * Why not Supabase, when the reflex says database? Because this system's whole
 * job is to not fail while unattended on a laptop in front of thirty people,
 * and a hosted database adds a network dependency and a failure mode to a
 * process that otherwise needs neither. A deployed multi-user version would
 * absolutely want one — and `getStore()` is exactly where it would slot in,
 * with no caller changing.
 *
 * The file store also survives a page refresh, a rebuild, and a browser crash.
 * In-memory state does not, and "please do not refresh the page" is not a
 * reliability strategy.
 */
export interface RunStore {
  create(run: RunRecord): Promise<void>;
  get(id: string): Promise<RunRecord | null>;
  save(run: RunRecord): Promise<void>;
  list(): Promise<{ id: string; city: string; createdAt: string; status: RunStatus }[]>;
}
