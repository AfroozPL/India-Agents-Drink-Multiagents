import 'server-only';
import { runAgentJSON, PIPELINE_MODEL, STRONG_MODEL } from './ai';
import { buildSystemPrompt, type Decision } from './company';
import { PIPELINE, agentById } from './agents';
import { withBannedPhrases } from './agents/claims-critic';
import { buildEditPrompt } from './agents/community-reply';
import { injectComputedFigures } from './agents/assembler';
import type { AgentDef, PipelineContext } from './agents/define';
import { computeEconomics, type Economics } from './economics';
import { runCodeChecks, PLANTED_CAPTION, wordCount, type CodeCheckReport } from './claim-checks';
import { sanitiseSvg, sanitiseHtml, placeholderLogo } from './svg-safe';
import { getStore, type RunRecord, type StepRecord, type PendingGate, type GateOption } from './store';
import type {
  MarketAnalysis, ParentInsight, ProductConcepts, Compliance, Pricing,
  BrandIdentity, PackDesign, Retail, Campaign, Critic, CommunityReply, Assembler,
} from './agents/types';

/**
 * THE ORCHESTRATOR
 * ================
 *
 * This file is deterministic TypeScript. It is NOT a language model, and that
 * is the single most important architectural decision in the system.
 *
 * The commonest mistake in multi-agent design is to hand orchestration to a
 * "manager" agent as well — let a model decide what runs next, when to stop,
 * and whether to loop. It demos well and it is unmaintainable: a workflow
 * needs to be predictable, debuggable and testable, and those are properties
 * of code, not of a model.
 *
 * So the split is:
 *
 *   creative decisions            → agents
 *   sequencing, gates, state,
 *   the revision loop, retries    → this file
 *
 * A useful way to put it to students: the agents are the staff, the
 * orchestrator is the process. You do not want the staff deciding what the
 * process is halfway through a Tuesday.
 */

// The flow rules live in their own module so tests can read them without
// pulling in the AI core. Re-exported here because this is where callers
// expect to find them.
import { APPROVE_THRESHOLD, MAX_REVISION_ROUNDS, GATE_SECONDS } from './orchestrator.constants';
export { APPROVE_THRESHOLD, MAX_REVISION_ROUNDS, GATE_SECONDS };

// ---------------------------------------------------------------------------
// Event bus — one live run at a time, which is all a stage ever needs
// ---------------------------------------------------------------------------

export type StudioEvent =
  | { type: 'run'; run: RunRecord }
  | { type: 'step'; step: StepRecord }
  | { type: 'token'; agentId: string; chunk: string; reset?: boolean }
  | { type: 'gate'; gate: PendingGate | null }
  | { type: 'advance'; pending: RunRecord['pendingAdvance'] }
  | { type: 'error'; agentId: string | null; message: string };

type Listener = (e: StudioEvent) => void;

class Engine {
  run: RunRecord;
  ctx: PipelineContext;
  listeners = new Set<Listener>();
  cursor = 0;
  revisionRounds = 0;
  brandRetries = 0;
  replaySource: RunRecord | null = null;
  private gateTimer: ReturnType<typeof setTimeout> | null = null;
  private gateResolver: ((value: GateSubmission) => void) | null = null;
  private advanceResolver: (() => void) | null = null;
  private releasedHolds = new Set<string>();
  private running = false;

  constructor(run: RunRecord, replaySource: RunRecord | null) {
    this.run = run;
    this.replaySource = replaySource;
    this.ctx = { city: run.city, decisions: run.decisions };
  }

  emit(e: StudioEvent) {
    for (const l of this.listeners) {
      try { l(e); } catch { /* a dead SSE connection must not stop the run */ }
    }
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  async persist() {
    await getStore().save(this.run);
  }

  // -- gates ---------------------------------------------------------------

  /**
   * HALT AND RESUME, PRECISELY.
   *
   * The agent has already finished and its output is validated and on disk.
   * The orchestrator now writes `awaiting_input` and stops. Nothing is running.
   * No tokens are being consumed. The Studio says so on screen, because the
   * audience needs to see that the system is genuinely idle and waiting for
   * them — not politely pretending to.
   */
  /**
   * Hold until the facilitator advances.
   *
   * Called between agents, never before a gate — the gate is already a pause,
   * and stacking two pauses back to back kills the momentum at exactly the
   * moment the room is most engaged.
   */
  hold(afterAgentId: string, nextStep: string, nextTitle: string): Promise<void> {
    // Retrying a failed agent re-enters `execute()` from the top. Completed
    // agents are served from cache, and gates are guarded by `gatesPassed` —
    // holds need the same protection, or a failure at agent 8 walks the
    // facilitator back through "Next — 02 Parent Insight" in front of the room.
    if (this.releasedHolds.has(afterAgentId)) return Promise.resolve();

    this.run.pendingAdvance = { afterAgentId, nextStep, nextTitle };
    this.emit({ type: 'advance', pending: this.run.pendingAdvance });
    this.emit({ type: 'run', run: this.run });
    void this.persist();

    return new Promise<void>((resolve) => {
      this.advanceResolver = resolve;
    });
  }

  advance(): boolean {
    if (!this.advanceResolver) return false;
    const resolve = this.advanceResolver;
    this.advanceResolver = null;
    if (this.run.pendingAdvance) this.releasedHolds.add(this.run.pendingAdvance.afterAgentId);
    this.run.pendingAdvance = null;
    this.emit({ type: 'advance', pending: null });
    void this.persist();
    resolve();
    return true;
  }

  /** True when this gate has already been answered in this run. */
  gateAlreadyPassed(id: string) {
    return this.run.gatesPassed.includes(id);
  }

  markGatePassed(id: string) {
    if (!this.run.gatesPassed.includes(id)) this.run.gatesPassed.push(id);
  }

  waitForGate(gate: PendingGate): Promise<GateSubmission> {
    this.run.status = 'awaiting_input';
    this.run.pendingGate = gate;
    this.emit({ type: 'gate', gate });
    this.emit({ type: 'run', run: this.run });
    void this.persist();

    return new Promise<GateSubmission>((resolve) => {
      this.gateResolver = resolve;

      // The countdown is not a fallback, it is a feature. A live session must
      // never hang waiting for consensus — and when it expires the facilitator
      // gets to say "notice it did not hang, that is a design decision."
      const ms = Math.max(0, new Date(gate.expiresAt).getTime() - Date.now());
      this.gateTimer = setTimeout(() => {
        this.closeGate({ choice: gate.defaultChoice, decidedBy: 'default' });
      }, ms);
    });
  }

  /**
   * ONE exit from a gate, used by both the click and the countdown.
   *
   * These were two code paths once, and the timeout path forgot to clear
   * `pendingGate` and reset `status`. Nothing failed immediately — the
   * pipeline carried on — but the run record on disk still claimed to be
   * waiting for a decision that had already been taken. Refresh the browser
   * after a countdown expiry and the Studio would render a phantom gate that
   * could never be answered, on stage, in front of everyone.
   *
   * Since the design actively encourages letting the countdown run out, that
   * path deserved at least as much care as the click. Hence: one method.
   */
  private closeGate(submission: GateSubmission): boolean {
    if (!this.gateResolver) return false;
    if (this.gateTimer) clearTimeout(this.gateTimer);
    this.gateTimer = null;
    const resolve = this.gateResolver;
    this.gateResolver = null;

    this.run.pendingGate = null;
    this.run.status = 'running';
    this.emit({ type: 'gate', gate: null });
    this.emit({ type: 'run', run: this.run });
    // Persisted immediately, so the record on disk can never claim to be
    // waiting for a decision that has already been made.
    void this.persist();

    resolve(submission);
    return true;
  }

  submitGate(submission: GateSubmission): boolean {
    return this.closeGate(submission);
  }

  /**
   * Record a decision. Because every downstream agent's system prompt is built
   * from `run.decisions` — the whole accumulated array, not the latest entry —
   * appending here propagates the decision to EVERY subsequent agent.
   *
   * This is the line the whole demonstration rests on. If the flavour choice
   * reached only the next agent, pricing would cost the wrong ingredients, the
   * brand would reflect the wrong personality and the captions would name the
   * wrong drink. The room notices instantly. See decisions.test.ts.
   */
  recordDecision(
    key: Decision['key'],
    label: string,
    value: string,
    decidedBy: 'human' | 'default',
    /**
     * Whether this closes a gate. A rejection at gate 2 is recorded as a
     * decision — downstream agents must know what the room disliked — but it
     * does not *close* the gate, which reopens with the revised directions.
     *
     * Counting it would put "4" under "decided by the people in this room" on
     * the close screen, beside the word "of three gates", for ten minutes of
     * questions. Small bug, very visible place.
     */
    countsAsGate = true,
  ) {
    const d: Decision = { key, label, value, decidedBy, at: new Date().toISOString() };
    this.run.decisions.push(d);
    this.ctx.decisions = this.run.decisions;
    if (!countsAsGate) return;
    if (decidedBy === 'human') this.run.tally.gatesDecidedByHumans++;
    else this.run.tally.gatesDecidedByDefault++;
  }

  isRunning() { return this.running; }
  setRunning(v: boolean) { this.running = v; }
}

export interface GateSubmission {
  choice: string;
  decidedBy: 'human' | 'default';
  /** For approve_or_revise when both are rejected. */
  reason?: string;
  /** For edit_before_send. */
  editedText?: string;
}

const engines = new Map<string, Engine>();

export function getEngine(runId: string): Engine | undefined {
  return engines.get(runId);
}

// ---------------------------------------------------------------------------
// Starting a run
// ---------------------------------------------------------------------------

function newRunRecord(city: string, replayOf: string | null): RunRecord {
  const id = `run_${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    status: 'running',
    city,
    createdAt: new Date().toISOString(),
    finishedAt: null,
    replayOf,
    decisions: [],
    steps: PIPELINE.map(({ step, agent }) => ({
      step,
      agentId: agent.id,
      title: agent.title,
      oneLiner: agent.oneLiner,
      status: 'pending' as const,
      temperature: agent.temperature,
      model: agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
      searchUsed: false,
      startedAt: null,
      finishedAt: null,
      input: null,
      output: null,
      computed: null,
      streamText: '',
      retries: 0,
      error: null,
      durationMs: null,
    })),
    pendingGate: null,
    pendingAdvance: null,
    gatesPassed: [],
    artefacts: { logoSvg: null, labelSvg: null, onePagerHtml: null },
    tally: { gatesDecidedByHumans: 0, gatesDecidedByDefault: 0, claimsBlocked: 0, revisionRounds: 0 },
    error: null,
  };
}

export async function startRun(city: string, replayRunId?: string): Promise<RunRecord> {
  const store = getStore();

  let replaySource: RunRecord | null = null;
  if (replayRunId) {
    replaySource = await store.get(replayRunId);
    if (!replaySource) throw new Error(`No saved run called "${replayRunId}".`);
  }

  // In replay we keep the saved run's city: the shops, the localities and the
  // label all refer to it, and a mismatch would be the one detail that gives
  // the replay away.
  const run = newRunRecord(replaySource ? replaySource.city : city, replayRunId ?? null);
  await store.create(run);

  const engine = new Engine(run, replaySource);
  engines.set(run.id, engine);

  // Deliberately not awaited: the HTTP response returns the run id immediately
  // and the Studio connects to the stream. The pipeline runs on the server.
  void execute(engine).catch(async (e) => {
    engine.run.status = 'error';
    engine.run.error = (e as Error).message;
    engine.emit({ type: 'error', agentId: null, message: (e as Error).message });
    engine.emit({ type: 'run', run: engine.run });
    await engine.persist();
  });

  return run;
}

// ---------------------------------------------------------------------------
// Running one step
// ---------------------------------------------------------------------------

async function runStep<T>(
  engine: Engine,
  agent: AgentDef<T>,
  opts: { systemOverride?: string } = {},
): Promise<T> {
  const rec = engine.run.steps.find((s) => s.agentId === agent.id)!;

  // RESUMABILITY. `execute()` is re-entered from the top when the facilitator
  // retries a failed agent, so a step that already produced valid output must
  // return it rather than re-running. Without this, one failure at minute
  // thirty would re-run the market analyst and the room would watch the whole
  // session happen again.
  //
  // Setting a step's status back to 'pending' is therefore the way to say
  // "run this one again" — which is exactly what the brand revision loop and
  // the campaign revision loop do.
  if (rec.status === 'done' && rec.output !== null) {
    return rec.output as T;
  }

  const startedAt = Date.now();

  rec.status = 'running';
  rec.startedAt = new Date().toISOString();
  rec.streamText = '';
  engine.emit({ type: 'step', step: rec });
  engine.emit({ type: 'run', run: engine.run });
  await engine.persist();

  const system =
    opts.systemOverride ??
    buildSystemPrompt(
      { id: agent.id, systemPrompt: agent.systemPrompt },
      engine.run.city,
      engine.run.decisions,
    );
  const prompt = agent.buildUserPrompt(engine.ctx);
  rec.input = { system, prompt };

  const searchMode = process.env.SEARCH_MODE ?? 'openrouter';
  const wantsSearch = agent.search !== 'none';
  const searchUsed = wantsSearch && searchMode === 'openrouter';
  rec.searchUsed = searchUsed;

  try {
    let data: T;
    let retries = 0;

    if (engine.replaySource) {
      // REPLAY. Same shape, same pacing, same gates — the saved tokens are fed
      // out at the original speed so it is indistinguishable from a live run
      // to anyone watching. This is the safety net that makes a dead venue
      // Wi-Fi connection a non-event.
      const saved = engine.replaySource.steps.find((s) => s.agentId === agent.id);
      if (!saved || saved.status !== 'done') {
        throw new Error(`The saved run has no output for ${agent.title}.`);
      }
      await replayStream(saved, (chunk) => {
        rec.streamText += chunk;
        engine.emit({ type: 'token', agentId: agent.id, chunk });
      });
      data = saved.output as T;
      rec.searchUsed = saved.searchUsed;
    } else if (agent.format === 'html') {
      // Raw text, extracted in code. No JSON escaping to get wrong.
      const { runAgentText } = await import('./ai');
      const text = await runAgentText({
        system,
        prompt: `${prompt}\n\n${agent.schemaHint}`,
        temperature: agent.temperature,
        model: agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
        onToken: (chunk) => {
          rec.streamText += chunk;
          engine.emit({ type: 'token', agentId: agent.id, chunk });
        },
        onReset: () => {
          rec.streamText = '';
          engine.emit({ type: 'token', agentId: agent.id, chunk: '', reset: true });
        },
      });
      data = { onePagerHtml: extractHtml(text) } as T;
    } else {
      const result = await runAgentJSON<T>({
        system: searchMode === 'off' && wantsSearch
          ? `${system}\n\nNOTE: web search is unavailable in this run. Answer from your own knowledge and say plainly, in your unverified list, that you could not search.`
          : system,
        prompt,
        temperature: agent.temperature,
        model: agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
        online: searchUsed,
        schema: agent.schema,
        schemaHint: agent.schemaHint,
        onToken: (chunk) => {
          rec.streamText += chunk;
          engine.emit({ type: 'token', agentId: agent.id, chunk });
        },
        // A stalled provider attempt was abandoned. Wipe what it wrote, here
        // and on the projector, before the retry starts over the top of it.
        onReset: () => {
          rec.streamText = '';
          engine.emit({ type: 'token', agentId: agent.id, chunk: '', reset: true });
        },
        // Record which model actually answered. If the primary stalled out and
        // the fallback rescued the run, the chip should say so — the audience
        // never notices, and you can see it afterwards.
        onFallback: (m) => {
          rec.model = `${rec.model} → ${m}`;
          engine.emit({ type: 'step', step: rec });
        },
      });
      data = result.data;
      retries = result.retries;
    }

    rec.output = data;
    rec.retries = retries;
    rec.status = 'done';
    rec.finishedAt = new Date().toISOString();
    rec.durationMs = engine.replaySource
      ? (engine.replaySource.steps.find((s) => s.agentId === agent.id)?.durationMs ?? null)
      : Date.now() - startedAt;

    engine.emit({ type: 'step', step: rec });
    await engine.persist();
    return data;
  } catch (e) {
    rec.status = 'error';
    rec.error = (e as Error).message;
    rec.finishedAt = new Date().toISOString();
    engine.emit({ type: 'step', step: rec });
    // A calm, legible message. Never a stack trace on a projector.
    engine.emit({ type: 'error', agentId: agent.id, message: rec.error });
    await engine.persist();
    throw e;
  }
}

/**
 * Pull the HTML document out of whatever the model wrapped it in — a code
 * fence, a sentence of preamble, both. Deliberately forgiving: this is the
 * last agent in a forty-five minute session and the only artefact the audience
 * takes home, so it recovers from a chatty model rather than failing.
 */
function extractHtml(raw: string): string {
  let s = raw.trim();
  const fence = s.match(/```(?:html)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();

  const doctype = s.search(/<!doctype html/i);
  if (doctype > -1) s = s.slice(doctype);
  else {
    const html = s.search(/<html[\s>]/i);
    if (html > -1) s = s.slice(html);
  }

  const end = s.toLowerCase().lastIndexOf('</html>');
  if (end > -1) s = s.slice(0, end + 7);
  return s.trim();
}

/** Feed saved text out at roughly the pace it originally arrived. */
async function replayStream(saved: StepRecord, onChunk: (s: string) => void) {
  const text = saved.streamText || JSON.stringify(saved.output, null, 2);
  const total = saved.durationMs ?? 6000;
  // Chunk by a few characters, as a real token stream does. Word-by-word looks
  // wrong; character-by-character is too slow to finish in time.
  const chunks = text.match(/.{1,6}/gs) ?? [];
  const perChunk = chunks.length ? Math.min(60, total / chunks.length) : 0;
  for (const c of chunks) {
    onChunk(c);
    if (perChunk > 0) await sleep(perChunk);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// The pipeline itself
// ---------------------------------------------------------------------------

async function execute(engine: Engine) {
  engine.setRunning(true);
  const ctx = engine.ctx;

  /**
   * The pace of the session, expressed as holds.
   *
   * A model produces twelve agents' worth of output in about four minutes.
   * The session is forty-five. The difference is entirely narration, reading
   * time, and the room reacting — so the pipeline stops after each agent and
   * waits for the facilitator, who is standing there talking.
   *
   * `hold` is not called before a gate: the gate is already a full stop, and
   * two pauses back to back kill the momentum exactly where the room is most
   * engaged. The step numbers here are the audience's, from PIPELINE.
   */
  const hold = (after: string, nextStep: string, nextTitle: string) =>
    engine.hold(after, nextStep, nextTitle);

  // --- 1. Market -----------------------------------------------------------
  ctx.market = await runStep<MarketAnalysis>(engine, agentById('market-analyst') as AgentDef<MarketAnalysis>);
  await hold('market-analyst', '02', 'Parent Insight');

  // --- 2. Parents ----------------------------------------------------------
  ctx.parents = await runStep<ParentInsight>(engine, agentById('parent-insight') as AgentDef<ParentInsight>);
  await hold('parent-insight', '03A', 'Product Concepts');

  // --- 3A. Concepts  ▣ GATE 1 ---------------------------------------------
  // No hold after this one — the gate itself is the pause.
  ctx.concepts = await runStep<ProductConcepts>(engine, agentById('product-concepts') as AgentDef<ProductConcepts>);

  if (!engine.gateAlreadyPassed('gate1-product')) {
    const conceptOptions: GateOption[] = ctx.concepts.concepts.map((c, i) => ({
      id: String(i),
      title: c.workingName,
      subtitle: `Sweetened with ${c.sweetener} · about ${c.estimatedSugarPer200ml} g sugar per 200 ml (estimate)`,
      body: [c.ingredients.join(', '), c.whyChildDrinksTwice, c.whyMotherRebuys],
    }));

    const g1 = await engine.waitForGate({
      kind: 'select_one',
      agentId: 'product-concepts',
      question: 'Which one would you actually buy for your own child?',
      options: conceptOptions,
      defaultChoice: '0',
      expiresAt: new Date(Date.now() + GATE_SECONDS * 1000).toISOString(),
      retriesUsed: 0,
      maxRetries: 0,
    });

    const chosenIndex = Math.max(0, Math.min(2, Number(g1.choice) || 0));
    ctx.chosenConcept = ctx.concepts.concepts[chosenIndex];
    engine.recordDecision(
      'product',
      'Product chosen by the room',
      `Concept ${chosenIndex + 1} — "${ctx.chosenConcept.workingName}", sweetened with ${ctx.chosenConcept.sweetener}`,
      g1.decidedBy,
    );
    engine.markGatePassed('gate1-product');
    await engine.persist();
  }

  // --- 3B. Compliance ------------------------------------------------------
  ctx.compliance = await runStep<Compliance>(engine, agentById('compliance') as AgentDef<Compliance>);
  // Read the five banned phrases aloud here, and say they come back later.
  await hold('compliance', '04', 'Pricing');

  // --- 4. Pricing (+ the arithmetic, in code) ------------------------------
  ctx.pricing = await runStep<Pricing>(engine, agentById('pricing') as AgentDef<Pricing>);

  const econ: Economics = computeEconomics({
    unitCost: ctx.pricing.unitCostInr,
    distributorPercent: ctx.pricing.margins.distributorPercent,
    retailerPercent: ctx.pricing.margins.retailerPercent,
    mrpInr: ctx.pricing.recommendedMrpInr,
    fixedMonthlyCostsInr: ctx.pricing.fixedMonthlyCostsInr,
  });
  attachComputed(engine, 'pricing', econ);
  // Trace the ladder with a finger, point at a `computed` tag, say the
  // break-even figure twice.
  await hold('pricing', '05A', 'Brand & Identity');

  // --- 5A. Brand  ▣ GATE 2 (bounded revision) ------------------------------
  const brandAgent = agentById('brand-identity') as AgentDef<BrandIdentity>;

  // `while` rather than recursion, and the ceiling is a constant rather than a
  // model's opinion. A loop with no limit is how you burn a budget at three in
  // the morning — the retry counter is shown on screen so the room can see the
  // bound exists.
  while (!engine.gateAlreadyPassed('gate2-brand')) {
    ctx.brand = await runStep<BrandIdentity>(engine, brandAgent);

    const options: GateOption[] = ctx.brand.directions.map((d, i) => {
      const clean = sanitiseSvg(d.logoSvg);
      // If the SVG is unusable, substitute an honest placeholder rather than
      // rendering a broken box. A degraded gate is still a real gate.
      const svg = clean.ok ? clean.svg : placeholderLogo(d.name, d.colours).trim();
      if (clean.ok) d.logoSvg = clean.svg;
      return {
        id: String(i),
        title: d.name,
        subtitle: d.promise,
        body: [`"${d.taglineEn}"`, `"${d.taglineHinglish}"`, d.voice],
        svg,
        colours: d.colours,
      };
    });

    const g2 = await engine.waitForGate({
      kind: 'approve_or_revise',
      agentId: 'brand-identity',
      question: 'Direction one, direction two — or neither?',
      options,
      defaultChoice: '0',
      expiresAt: new Date(Date.now() + GATE_SECONDS * 1000).toISOString(),
      retriesUsed: engine.brandRetries,
      maxRetries: MAX_REVISION_ROUNDS,
    });

    if (g2.choice === 'reject' && engine.brandRetries < MAX_REVISION_ROUNDS) {
      engine.brandRetries++;
      ctx.brandRejectionReason = g2.reason?.trim() || 'Neither direction felt right for a mother buying for her child.';
      engine.recordDecision(
        'brand',
        'The room rejected both directions and said',
        `"${ctx.brandRejectionReason}"`,
        g2.decidedBy,
        false, // recorded, but the gate is not closed — it reopens with new work
      );
      // Reset the step so the strip shows it running a second time — the room
      // should watch its own critique change the output.
      const rec = engine.run.steps.find((s) => s.agentId === 'brand-identity')!;
      rec.status = 'pending';
      rec.retries = engine.brandRetries;
      engine.run.tally.revisionRounds++;
      await engine.persist();
      continue;
    }

    const bi = g2.choice === 'reject' ? 0 : Math.max(0, Math.min(1, Number(g2.choice) || 0));
    ctx.chosenBrand = ctx.brand.directions[bi];
    const cleaned = sanitiseSvg(ctx.chosenBrand.logoSvg);
    engine.run.artefacts.logoSvg = cleaned.ok
      ? cleaned.svg
      : placeholderLogo(ctx.chosenBrand.name, ctx.chosenBrand.colours);
    engine.recordDecision(
      'brand',
      'Brand direction chosen by the room',
      `Direction ${bi + 1} — "${ctx.chosenBrand.name}"`,
      g2.decidedBy,
    );
    engine.markGatePassed('gate2-brand');
    await engine.persist();
    break;
  }

  // --- 5B. Pack ------------------------------------------------------------
  ctx.pack = await runStep<PackDesign>(engine, agentById('pack-design') as AgentDef<PackDesign>);
  const label = sanitiseSvg(ctx.pack.labelSvg);
  engine.run.artefacts.labelSvg = label.ok ? label.svg : null;
  attachComputed(engine, 'pack-design', { svgValid: label.ok, svgErrors: label.errors, removed: label.removed });
  await hold('pack-design', '06', 'Retail Prospector');

  // --- 6. Retail -----------------------------------------------------------
  ctx.retail = await runStep<Retail>(engine, agentById('retail-prospector') as AgentDef<Retail>);
  attachComputed(engine, 'retail-prospector', {
    // "Under 60 words" was an instruction to a model, so verify it in code.
    whatsappWords: wordCount(ctx.retail.whatsappMessage),
    whatsappWithinLimit: wordCount(ctx.retail.whatsappMessage) <= 60,
    placesVerified: ctx.retail.places.length,
    placesDropped: ctx.retail.droppedCount,
  });
  await hold('retail-prospector', '07', 'Campaign Studio');

  // --- 7 ⇄ 8. Campaign and the critic --------------------------------------
  // The hold between 7 and 8 is inside runCampaignAndCritic, and it is the
  // most important one in the session: ten seconds of silence while the room
  // reads the captions, then "anything in there worry you?"
  await runCampaignAndCritic(engine, hold);
  await hold('claims-critic', '09', 'Community Replies');

  // --- 9. Replies  ▣ GATE 3 ------------------------------------------------
  ctx.replies = await runStep<CommunityReply>(engine, agentById('community-reply') as AgentDef<CommunityReply>);

  if (!engine.gateAlreadyPassed('gate3-reply')) {
  const idx = Math.max(0, Math.min(2, ctx.replies.mustNotHandlePublicly));
  const escalation = ctx.replies.replies[idx];

  const g3 = await engine.waitForGate({
    kind: 'edit_before_send',
    agentId: 'community-reply',
    question: 'You are the mother reading this. Would it satisfy you?',
    options: [{
      id: String(idx),
      title: escalation.comment,
      subtitle: escalation.escalationAction ?? 'This one must not be handled in public alone.',
    }],
    draft: escalation.reply,
    defaultChoice: escalation.reply,
    expiresAt: new Date(Date.now() + GATE_SECONDS * 1000).toISOString(),
    retriesUsed: 0,
    maxRetries: 0,
  });

  const edited = (g3.editedText ?? g3.choice ?? '').trim();
  if (edited && edited !== escalation.reply) {
    // Re-run this one reply with the room's words injected. Only this reply —
    // regenerating the other two would visibly change text the room has
    // already read, which looks like the system ignoring them.
    const agent = agentById('community-reply') as AgentDef<CommunityReply>;
    try {
      const rec = engine.run.steps.find((s) => s.agentId === 'community-reply')!;
      rec.status = 'running';
      engine.emit({ type: 'step', step: rec });
      const { runAgentText } = await import('./ai');
      const rewritten = engine.replaySource
        ? edited
        : await runAgentText({
            system: buildSystemPrompt(
              { id: agent.id, systemPrompt: agent.systemPrompt },
              engine.run.city,
              engine.run.decisions,
            ),
            prompt: buildEditPrompt(escalation.reply, edited),
            temperature: agent.temperature,
            onToken: (chunk) => engine.emit({ type: 'token', agentId: agent.id, chunk }),
          });
      escalation.reply = rewritten.trim().replace(/^["']|["']$/g, '');
      rec.status = 'done';
      rec.output = ctx.replies;
      engine.emit({ type: 'step', step: rec });
    } catch {
      // If the rewrite fails, use the room's own words verbatim. Their sentence
      // is more important than our polish, and this must never block the gate.
      escalation.reply = edited;
    }
  }

  attachComputed(engine, 'community-reply', {
    approvedByHuman: true,
    approvedAt: new Date().toISOString(),
    editedBy: g3.decidedBy === 'human' ? 'a mother in the room' : 'the default (nobody spoke)',
    escalationIndex: idx,
  });
  engine.recordDecision(
    'reply',
    'Customer reply edited and approved by the room',
    escalation.reply,
    g3.decidedBy,
  );
  engine.markGatePassed('gate3-reply');
  await engine.persist();
  }

  // --- 10. One-pager -------------------------------------------------------
  const assemblerDef = agentById('assembler') as AgentDef<Assembler>;
  const one = await runStep<Assembler>(engine, assemblerDef);
  const injected = injectComputedFigures(one.onePagerHtml, econ);
  const safe = sanitiseHtml(injected.html);
  engine.run.artefacts.onePagerHtml = safe.html;
  attachComputed(engine, 'assembler', {
    computedFiguresSubstituted: injected.substituted,
    removedFromHtml: safe.removed,
  });

  engine.run.status = 'done';
  engine.run.finishedAt = new Date().toISOString();
  engine.emit({ type: 'run', run: engine.run });
  await engine.persist();
  engine.setRunning(false);
}

/**
 * THE GENERATOR–CRITIC LOOP
 *
 * Agent 7 writes, Agent 8 audits, and if the score falls below the threshold
 * the campaign goes back once with the violations attached.
 *
 * `MAX_REVISION_ROUNDS = 1` because the session is forty-five minutes long.
 * In a deployed system this number would be higher — but it would still be a
 * number, decided in code, and not "keep going until the critic is happy".
 */
async function runCampaignAndCritic(
  engine: Engine,
  hold: (after: string, nextStep: string, nextTitle: string) => Promise<void>,
) {
  const ctx = engine.ctx;
  const campaignAgent = agentById('campaign') as AgentDef<Campaign>;
  const criticAgent = agentById('claims-critic') as AgentDef<Critic>;

  for (;;) {
    ctx.campaign = await runStep<Campaign>(engine, campaignAgent);
    if (ctx.plantedCaption) ctx.campaign.captions.push(PLANTED_CAPTION as Campaign['captions'][number]);

    // THE most important hold in the run. Stop. Let them read the captions.
    // Ask "anything in there worry you?" — and only then run the critic.
    await hold('campaign', '08', 'Claims Critic');

    await auditCampaign(engine, criticAgent);

    // In replay, the saved run already contains whatever happened the first
    // time — including any revision it went through. Re-deriving the loop from
    // the recorded score would replay the same rejected campaign twice and
    // then move on, which looks like a bug on stage. Replay reproduces the
    // recorded sequence; it does not re-decide it.
    if (engine.replaySource) break;

    const score = ctx.critic?.score ?? 100;
    if (score >= APPROVE_THRESHOLD || engine.revisionRounds >= MAX_REVISION_ROUNDS) break;

    engine.revisionRounds++;
    engine.run.tally.revisionRounds++;
    ctx.revisionNotes = (ctx.critic?.violations ?? [])
      .map((v) => `- "${v.quote}" breaks ${v.rule}. Rewrite as: ${v.rewrite}`)
      .join('\n');
    const rec = engine.run.steps.find((s) => s.agentId === 'campaign')!;
    rec.status = 'pending';
    rec.retries = engine.revisionRounds;
    await engine.persist();
  }
}

async function auditCampaign(engine: Engine, criticAgent: AgentDef<Critic>) {
  const ctx = engine.ctx;

  /**
   * The critic must audit what is in front of it *now*.
   *
   * `runStep` returns cached output for a step already marked done — that is
   * what makes a failed run resumable without re-running nine agents. But it
   * meant the critic never looked at the revised campaign: the room saw
   * cleaned-up copy sitting beside the original critique, quoting phrases that
   * were no longer there. The revision loop also exited on a stale score.
   *
   * The same fault silently disabled `Inject test claim` — the control the
   * facilitator reaches for when the critic legitimately finds nothing, which
   * is precisely the moment when a stale verdict is most damaging.
   *
   * So this agent is explicitly reset before every audit. It is the one step
   * in the pipeline that is meant to run more than once.
   */
  const criticRec = engine.run.steps.find((s) => s.agentId === criticAgent.id);
  if (criticRec) {
    criticRec.status = 'pending';
    criticRec.output = null;
    criticRec.streamText = '';
  }

  // The deterministic half runs first and independently of the model. It is
  // exhaustive where the model is contextual, and the two are displayed side
  // by side, separately labelled.
  const codeChecks: CodeCheckReport = runCodeChecks(
    ctx.campaign!.captions,
    ctx.campaign!.reels,
    ctx.compliance?.bannedPhrases ?? [],
  );

  // The banned list is injected verbatim into the critic's system prompt. This
  // is the output contract made literal: agent 3B's output IS agent 8's rule.
  const system = withBannedPhrases(
    buildSystemPrompt(
      { id: criticAgent.id, systemPrompt: criticAgent.systemPrompt },
      engine.run.city,
      engine.run.decisions,
    ),
    ctx.compliance?.bannedPhrases ?? [],
  );

  ctx.critic = await runStep<Critic>(engine, criticAgent, { systemOverride: system });

  attachComputed(engine, 'claims-critic', codeChecks);
  engine.run.tally.claimsBlocked =
    (ctx.critic.violations?.length ?? 0) + codeChecks.hits.filter((h) => h.severity === 'high').length;
  await engine.persist();
}

function attachComputed(engine: Engine, agentId: string, computed: unknown) {
  const rec = engine.run.steps.find((s) => s.agentId === agentId);
  if (rec) {
    rec.computed = computed;
    engine.emit({ type: 'step', step: rec });
  }
}

// ---------------------------------------------------------------------------
// Facilitator controls
// ---------------------------------------------------------------------------

export function submitGateDecision(runId: string, submission: GateSubmission): boolean {
  return engines.get(runId)?.submitGate(submission) ?? false;
}

/** The facilitator moving the session on. Space bar, or the button. */
export function advanceRun(runId: string): boolean {
  return engines.get(runId)?.advance() ?? false;
}

/**
 * The planted caption. Agent 8 is instructed never to invent a fault, so a
 * clean audit is a legitimate outcome — and a flat moment on stage. This
 * appends a known non-compliant caption and re-runs the audit.
 *
 * The button is labelled honestly, and the facilitator tells the room it was
 * planted. Admitting it costs nothing and makes the demonstration more
 * trustworthy, not less.
 */
export async function injectTestClaim(runId: string): Promise<boolean> {
  const engine = engines.get(runId);
  if (!engine?.ctx.campaign) return false;

  engine.ctx.plantedCaption = true;
  if (!engine.ctx.campaign.captions.some((c) => c.text === PLANTED_CAPTION.text)) {
    engine.ctx.campaign.captions.push(PLANTED_CAPTION as Campaign['captions'][number]);
  }
  const campaignRec = engine.run.steps.find((s) => s.agentId === 'campaign')!;
  campaignRec.output = engine.ctx.campaign;

  await auditCampaign(engine, agentById('claims-critic') as AgentDef<Critic>);
  engine.emit({ type: 'run', run: engine.run });
  return true;
}

/** Retry a single failed agent. Offered on screen instead of a stack trace. */
export async function retryFailedStep(runId: string): Promise<boolean> {
  const engine = engines.get(runId);
  if (!engine) return false;
  const failed = engine.run.steps.find((s) => s.status === 'error');
  if (!failed) return false;
  // Restarting the whole pipeline is wrong — earlier steps are done and the
  // room watched them. This resumes by re-executing from the failed agent,
  // which is safe because the context object still holds every prior output.
  engine.run.status = 'running';
  engine.run.error = null;
  failed.status = 'pending';
  failed.error = null;
  await engine.persist();
  void execute(engine).catch(async (e) => {
    engine.run.status = 'error';
    engine.run.error = (e as Error).message;
    await engine.persist();
  });
  return true;
}

export function subscribeToRun(runId: string, listener: (e: StudioEvent) => void) {
  const engine = engines.get(runId);
  if (!engine) return null;
  return { unsubscribe: engine.subscribe(listener), run: engine.run };
}
