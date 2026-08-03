import 'server-only';
import { streamText } from 'ai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { ZodType } from 'zod';

/**
 * THE AI CORE
 * ===========
 *
 * Everything that talks to a model goes through this file. Two helpers only:
 *
 *   runAgentText  — free-form text. Almost nothing uses it.
 *   runAgentJSON  — structured output, validated with Zod, with one self-repair
 *                   attempt if the model returns something the schema rejects.
 *
 * Why one file? Because on the day, if models misbehave, there is exactly one
 * place to look. A demo that fails in front of thirty people is not debugged by
 * grepping ten agent files.
 */

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export const PIPELINE_MODEL =
  process.env.PIPELINE_MODEL ?? 'google/gemini-2.5-flash';
export const STRONG_MODEL =
  process.env.STRONG_MODEL ?? 'anthropic/claude-sonnet-4.5';

/**
 * The lesson carried over from Arkan Phase 2.
 *
 * Some models routed through OpenRouter have mandatory reasoning turned on and
 * will happily spend the entire token budget thinking before they write a word.
 * On stage that looks like the app has frozen. OpenRouter accepts a `reasoning`
 * field on the request body, but the AI SDK has no first-class option for it —
 * so we intercept the outgoing request with a custom `fetch` and inject it.
 *
 * This is also just a good technique to know: a custom `fetch` is the escape
 * hatch for any provider-specific field the SDK does not model.
 */
const injectLowReasoning: typeof fetch = async (input, init) => {
  if (init?.body && typeof init.body === 'string') {
    try {
      const body = JSON.parse(init.body);
      body.reasoning = { effort: 'low' };
      init = { ...init, body: JSON.stringify(body) };
    } catch {
      // Not JSON — leave the request untouched rather than breaking it.
    }
  }
  return fetch(input, init);
};

function provider() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      'OPENROUTER_API_KEY is not set. Add it to .env.local and restart. Open /check to confirm.',
    );
  }
  return createOpenAICompatible({
    name: 'openrouter',
    baseURL: process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1',
    apiKey,
    headers: {
      // OpenRouter attributes traffic with these. Harmless, and useful when
      // you are staring at a usage dashboard wondering what spent the money.
      'HTTP-Referer': 'https://bond.edu.au',
      'X-Title': 'Aarambh Studio',
    },
    fetch: injectLowReasoning,
  });
}

export function hasApiKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

/**
 * Streaming is mandatory in this build, and not because it feels modern.
 *
 * On a projector, text arriving a word at a time is the audience's only proof
 * that the answer is being generated now rather than replayed from a file. A
 * spinner followed by a finished block of text is indistinguishable from a
 * hard-coded demo, and the room will assume the worst. Slowness is evidence.
 */
export type OnToken = (chunk: string) => void;

export interface RunOptions {
  system: string;
  prompt: string;
  temperature: number;
  model?: string;
  onToken?: OnToken;
  /**
   * Called when a stalled attempt is abandoned and restarted. Anything already
   * shown on screen from the dead attempt must be discarded, or the audience
   * sees the answer begin twice.
   */
  onReset?: () => void;
  /** Called when the primary model is abandoned for the fallback. */
  onFallback?: (model: string) => void;
  /** OpenRouter's `:online` suffix routes the call through a web search step. */
  online?: boolean;
  signal?: AbortSignal;
}

/**
 * THE STALL WATCHDOG
 * ==================
 *
 * Measured, not theorised: streaming `google/gemini-2.5-flash:online` failed
 * roughly one call in six with OpenRouter's `504 Upstream idle timeout
 * exceeded` — and, worse, took 131 seconds to do it. The AI SDK surfaces that
 * as a stream that simply ends, so the symptom is an empty response after two
 * minutes of nothing.
 *
 * Agents 1 and 6 both require search, and agent 1 is the very first thing the
 * room sees. Two minutes of a blank screen followed by an error, ninety
 * seconds into the session, is the worst failure this system could have.
 *
 * TWO WINDOWS, NOT ONE — and this distinction was measured, not guessed.
 * A first attempt used a single 30-second idle timer and killed half of the
 * brand agent's runs while they were working perfectly. Timing every agent
 * showed why:
 *
 *                        time to FIRST token      gap BETWEEN tokens
 *   compliance (plain)   10–12s                   0.2–0.4s
 *   brand (strong model) 16–40s                   0.1–0.4s
 *   market (search)      11–13s, sometimes 152s   0.3–0.5s
 *
 * The two phases are nothing alike. Before the first token the model may be
 * thinking, or a search plugin may be fetching, and tens of seconds of silence
 * is normal. Once text is flowing, a gap has never exceeded half a second — so
 * twenty seconds of mid-stream silence means the connection is dead.
 *
 * One timer cannot serve both: set it high enough for a thinking model and a
 * dead stream hangs for two minutes; set it low enough to catch a dead stream
 * and you murder the brand agent. So there are two.
 *
 * The general lesson, which is worth more than the numbers: measure the
 * distribution before choosing a timeout. A single averaged threshold across
 * two different phenomena is wrong for both.
 */
const FIRST_TOKEN_MS = Number(process.env.FIRST_TOKEN_MS ?? 60_000);
const STREAM_IDLE_MS = Number(process.env.STREAM_IDLE_MS ?? 20_000);
const STREAM_ATTEMPTS = Number(process.env.STREAM_ATTEMPTS ?? 3);

/**
 * THE LAST RESORT.
 *
 * Burst-testing the pipeline model showed roughly one call in ten stalling
 * before its first token. Three attempts recovers almost all of those — but
 * "almost all" is the wrong standard for something that runs once, live, in
 * front of thirty people. A live run did lose an agent to three consecutive
 * stalls, which is exactly the tail you would predict and exactly the wrong
 * moment to meet it.
 *
 * So when a model has exhausted its attempts, try a different one before
 * giving up. Completing the session matters more than model purity, and the
 * step record notes which model actually answered — so the fallback is
 * visible afterwards rather than silently pretended away.
 *
 * Set FALLBACK_MODEL='' to disable.
 */
const FALLBACK_MODEL = process.env.FALLBACK_MODEL ?? 'google/gemini-3.5-flash';

async function streamAttempt(opts: RunOptions, modelId: string): Promise<string> {
  const watchdog = new AbortController();
  const signal = opts.signal
    ? AbortSignal.any([opts.signal, watchdog.signal])
    : watchdog.signal;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let stalled = false;
  let started = false;

  const kick = () => {
    if (timer) clearTimeout(timer);
    const window = started ? STREAM_IDLE_MS : FIRST_TOKEN_MS;
    timer = setTimeout(() => {
      stalled = true;
      watchdog.abort();
    }, window);
  };
  kick();

  try {
    const result = streamText({
      model: provider().chatModel(modelId),
      system: opts.system,
      prompt: opts.prompt,
      temperature: opts.temperature,
      abortSignal: signal,
      maxRetries: 2,
      // Without this the SDK swallows a mid-stream provider error and the
      // stream just ends, which is precisely how a 504 became "empty response".
      onError: () => {},
    });

    let text = '';
    for await (const chunk of result.textStream) {
      started = true;
      kick();
      text += chunk;
      opts.onToken?.(chunk);
    }

    if (stalled) {
      throw new Error(
        started
          ? `The stream died mid-answer — no output for ${STREAM_IDLE_MS / 1000}s.`
          : `No first token within ${FIRST_TOKEN_MS / 1000}s — the provider never started.`,
      );
    }
    if (!text.trim()) {
      throw new Error(
        `Model ${modelId} returned an empty response. Usually a provider timeout or a reasoning-budget problem.`,
      );
    }
    return text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function streamOnce(opts: RunOptions): Promise<string> {
  const base = opts.model ?? PIPELINE_MODEL;

  let emittedAnything = false;
  const wrapped = {
    ...opts,
    onToken: (c: string) => {
      emittedAnything = true;
      opts.onToken?.(c);
    },
  };
  const wipeScreen = () => {
    if (emittedAnything) {
      // A dead attempt put text on the projector. Wipe it before the next one
      // starts writing over the top.
      opts.onReset?.();
      emittedAnything = false;
    }
  };

  const tryModel = async (slug: string, attempts: number): Promise<string> => {
    const modelId = opts.online ? `${slug}:online` : slug;
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        return await streamAttempt(wrapped, modelId);
      } catch (e) {
        lastError = e as Error;
        wipeScreen();
        if (attempt < attempts) {
          // A short, escalating pause. Long enough to let a blip clear, short
          // enough that nobody in the room wonders what has gone wrong.
          await new Promise((r) => setTimeout(r, 800 * attempt));
        }
      }
    }
    throw new Error(
      `${modelId} did not respond after ${attempts} attempts. ${lastError?.message ?? ''}`.trim(),
    );
  };

  try {
    return await tryModel(base, STREAM_ATTEMPTS);
  } catch (primaryError) {
    if (!FALLBACK_MODEL || FALLBACK_MODEL === base) throw primaryError;
    opts.onFallback?.(FALLBACK_MODEL);
    try {
      return await tryModel(FALLBACK_MODEL, 2);
    } catch {
      // Report the primary failure — that is the one worth debugging later.
      throw primaryError;
    }
  }
}

export async function runAgentText(opts: RunOptions): Promise<string> {
  return streamOnce(opts);
}

// ---------------------------------------------------------------------------
// Structured output: extract, validate, retry once
// ---------------------------------------------------------------------------

/**
 * Why not the AI SDK's `generateObject`?
 *
 * Because support for JSON mode and native tool calling is inconsistent across
 * the models OpenRouter fronts — one slug supports it, the next silently does
 * not, and you find out on stage. Manual extraction + Zod + a single retry
 * works on every model, and it has a second virtue for this project: the
 * mechanism is legible enough to teach from. A student can read these forty
 * lines and understand exactly what "structured output" means.
 *
 * With a single dedicated provider — talking to Anthropic or OpenAI directly —
 * `generateObject` would be the cleaner choice and you should prefer it.
 */

/** Pull the first complete JSON object out of a model response. */
export function extractJson(raw: string): string {
  let s = raw.trim();

  // Models love to wrap JSON in ```json fences even when told not to.
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();

  // Then find the outermost {...}, counting braces so that braces inside
  // strings (an SVG path, a caption with an emoji) do not throw off the count.
  const start = s.indexOf('{');
  if (start === -1) return s;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (escaped) { escaped = false; continue; }
    if (c === '\\') { escaped = true; continue; }
    if (c === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return s.slice(start);
}

/**
 * Set `AARAMBH_DEBUG=1` to see exactly what a model sent when its output was
 * rejected. Never on in the Studio — this prints to the terminal, and on the
 * day the terminal is not where anyone is looking. It is for the afternoon you
 * spend tuning a prompt.
 */
function debugDump(attempt: number, why: string, raw: string, candidate: string) {
  if (!process.env.AARAMBH_DEBUG) return;
  console.error(`\n--- contract rejected (attempt ${attempt + 1}) ---`);
  console.error(why);
  console.error(`raw ${raw.length} chars, extracted ${candidate.length} chars`);
  console.error('raw head:', JSON.stringify(raw.slice(0, 300)));
  console.error('raw tail:', JSON.stringify(raw.slice(-200)));
  console.error('extracted head:', JSON.stringify(candidate.slice(0, 300)));
}

export interface JsonRunResult<T> {
  data: T;
  raw: string;
  retries: number;
}

export async function runAgentJSON<T>(
  opts: RunOptions & { schema: ZodType<T>; schemaHint: string },
): Promise<JsonRunResult<T>> {
  /**
   * WHERE THE CONTRACT GOES, AND WHY IT MATTERS SO MUCH.
   *
   * Every task prompt in this system is written as numbered, headed sections —
   * "1. THE MARKET IN ONE LINE", "2. WHAT PARENTS ARE MOVING TOWARDS" — because
   * that is how you brief a specialist, and it is what makes the prompts
   * readable as teaching material.
   *
   * With the JSON contract in the *system* prompt only, models followed the
   * nearer, more concrete instruction and lost the contract entirely. Observed,
   * repeatedly, on agent 1:
   *
   *   attempt 1 → markdown: "### 1. THE MARKET IN ONE LINE ..."
   *   attempt 2 → JSON, but keyed by the headings: {"THE MARKET IN ONE LINE": ...}
   *
   * Both are reasonable readings of the brief. The fix is placement, not
   * severity: the contract goes LAST, in the user message, immediately after
   * the sections it governs, and it says explicitly that the headings describe
   * *what to write* while the field names are *what to call it*.
   *
   * Worth teaching from: when two instructions conflict, position and
   * specificity beat emphasis. Shouting "this is not optional" in a system
   * prompt does not outrank a concrete numbered list three hundred tokens later.
   */
  const contractBlock = `

---

HOW TO RETURN THIS

Reply with a single JSON object and nothing else — no prose before it, no prose
after it, no markdown headings.

The numbered sections above describe *what to write*. The field names below are
*what to call it*. Use these field names exactly. Never use the section
headings as keys.

${opts.schemaHint}`;

  const system = opts.system;

  let lastError = '';
  let raw = '';

  // Two attempts: the original, then one correction. Not a loop with no
  // ceiling — an unbounded retry loop is how you burn a token budget at three
  // in the morning, and how a live demo hangs.
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? `${opts.prompt}${contractBlock}`
        : `${opts.prompt}${contractBlock}

YOUR PREVIOUS REPLY WAS REJECTED BY THE SCHEMA VALIDATOR.

The validator said:
${lastError}

What you sent was:
${raw.slice(0, 1500)}

Send the corrected JSON object. Only the JSON object.`;

    // Only stream the first attempt to the screen. The audience should never
    // watch a repair attempt — it is noise, and it undercuts the illusion that
    // they are watching one specialist do one job.
    raw = await streamOnce({
      ...opts,
      prompt,
      onToken: attempt === 0 ? opts.onToken : undefined,
    });

    const candidate = extractJson(raw);
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidate);
    } catch (e) {
      lastError = `The response was not valid JSON: ${(e as Error).message}`;
      debugDump(attempt, lastError, raw, candidate);
      continue;
    }

    const check = opts.schema.safeParse(parsed);
    if (check.success) {
      return { data: check.data, raw, retries: attempt };
    }
    lastError = check.error.issues
      .map((i) => `- ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    debugDump(attempt, lastError, raw, candidate);
  }

  throw new Error(
    `The agent could not produce output matching its contract after one correction.\n${lastError}`,
  );
}
