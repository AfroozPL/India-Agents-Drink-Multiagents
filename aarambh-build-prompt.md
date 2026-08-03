# Prompt for Building Aarambh Studio — a Multi-Agent Venture Studio, Run Live on Stage

> Hand this file to Claude Code in the root of a fresh Next.js project, with `aarambh-agent-specs.md` beside it.
>
> Built for Bond University's Enterprise AI programme. Same stack and the same OpenRouter key as the Arkan project.

---

## Role and Objective

You are a senior AI engineer who specialises in **multi-agent systems**. You are going to build a working system that takes a real business — a low-sugar children's drink brand in India — from nothing to a printable business plan, using ten specialist agents, in forty-five minutes.

There is an unusual constraint that shapes every decision in this build: **this software will be run live, once, on a projector, in front of about thirty non-technical people, by one person operating alone.** It is not a product with users. It is an instrument played in public.

That means the ordinary engineering priorities are reordered:

1. **It must not fail in front of an audience.** Reliability outranks features. A replay mode that survives a dead venue Wi-Fi connection matters more than any additional agent.
2. **The architecture must be visible.** The audience needs to *see* that these are ten configured specialists handing structured output to each other, that a critic caught the marketer, and that the system genuinely stopped and waited for a human three times. If the machinery is invisible, the demonstration has failed even when the code is perfect.
3. **Every screen is read from six metres away.** There is one screen and it is projected. Small text, low contrast, dense JSON and dev chrome are all defects.

**Before you begin:** read `aarambh-agent-specs.md`. It is the source of truth for every agent's identity, prompt, output contract, temperature, and downstream dependency. Do not restate its prompts from memory — read them and transpose them exactly.

**Architectural philosophy — a real editorial team, not one clever generalist.** A single model with one enormous prompt ("start a beverage business") produces mediocre work, because it is doing market research, product design, legal compliance, pricing, brand design, sales and critique simultaneously, and each of those requires different knowledge, a different tone, and a different temperature. Assign each job to a **specialist agent**: its own system prompt, its own explicit output contract, its own settings. Then have a critic audit the generator, and stop for a human where a human should decide.

Add code comments in English explaining the *why* behind each architectural decision. These comments will be reused as teaching material in the Enterprise AI curriculum, so write them for a student, not for yourself.

---

## Technical Stack

- **Next.js 14+** (App Router) + **TypeScript**
- **AI SDK (`ai`)** + **`@ai-sdk/openai-compatible`** — all models through **OpenRouter** with a single key (`OPENROUTER_API_KEY`), base URL `https://openrouter.ai/api/v1`. Changing model means changing one slug.
- **Zod** for every agent output contract
- **File-backed JSON store** for persistence (see Part Five — deliberately *not* Supabase)
- **Tailwind CSS**, Bond University palette: navy `#003057`, gold `#C9A227`
- Runs **locally**, built for production, not in dev mode

> **Carry the lesson from Arkan Phase 2.** Some OpenRouter models have mandatory reasoning and will spend the entire token budget on it. In the AI core, inject `reasoning: { effort: "low" }` on every request via a custom `fetch`, so responses stay stable and cheap.

**Model configuration.** Verify current slugs against OpenRouter's model list before relying on them — they change.

| Variable | Default | Used by |
|---|---|---|
| `PIPELINE_MODEL` | `google/gemini-2.5-flash` | most agents |
| `STRONG_MODEL` | `anthropic/claude-sonnet-4.5` | Agents 5A, 5B, 10 — SVG and HTML generation |
| `SEARCH_MODE` | `openrouter` | `openrouter` \| `tavily` \| `off` |

**Web search.** Agents 1 and 6 require it. Implement it behind one interface with two backends: OpenRouter's `:online` model suffix, or Tavily via `TAVILY_API_KEY`. If `SEARCH_MODE=off`, those agents must still run and must say clearly in their output that they answered without searching — never fail silently, and never pretend to have searched.

---

## Part One: The AI Core

Build `src/lib/ai.ts` with two helpers:

- **`runAgentText`** — free-form text. Almost nothing uses this.
- **`runAgentJSON`** — structured output: extract the JSON, **validate with Zod**, and if it is malformed, **return the validation error to the model so it can correct itself once**. The validate-and-retry pattern.

> **Why not `generateObject`?** Support for JSON mode and tool calling is inconsistent across OpenRouter models. Manual extraction plus Zod plus a single retry works everywhere, and the mechanism is legible enough to teach from. With a single dedicated provider, `generateObject` would be cleaner — say so in a comment.

**Streaming is mandatory.** Every agent's output must stream token by token to the Studio. This is not a nicety: on a projector, visible streaming is the audience's only proof that the answer is being generated now rather than replayed from a file. Do not hide generation behind a spinner.

Build `src/lib/company.ts` holding `COMPANY_PROFILE`, `HOUSE_RULES` and `AUDIENCE_NOTE` from the specs file, plus a `buildSystemPrompt(agent, decisions)` function that composes: the agent's own system prompt, the shared house rules, and the accumulated `DECISIONS SO FAR` block.

---

## Part Two: Ten Agents

Define every contract in `src/lib/agents/types.ts` with Zod. **Each agent's output is the next agent's input** — the contract does the job an interface does in ordinary code.

Read `aarambh-agent-specs.md` for all ten. In summary:

| # | Agent | Temp | Search | Gate after |
|---|---|---|---|---|
| 1 | Market & Competitor Analyst | 0.3 | required | — |
| 2 | Parent Insight Analyst | 0.7 | — | — |
| 3A | Product Concepts | 0.8 | — | **Gate 1** |
| 3B | Compliance Officer | 0.2 | preferred | — |
| 4 | Pricing & Unit Economics | 0.3 | — | — |
| 5A | Brand & Identity | 0.9 | — | **Gate 2** |
| 5B | Pack Designer | 0.7 | — | — |
| 6 | Local Retail Prospector | 0.3 | required | — |
| 7 | Social Campaign Studio | 0.8 | — | — |
| 8 | Brand & Claims Critic | 0.2 | — | may revise 7 |
| 9 | Community Reply Agent | 0.5 | — | **Gate 3** |
| 10 | Business Case Assembler | 0.4 | — | — |

**Three things must not be delegated to a model.** Build these as ordinary TypeScript modules and label their output in the UI as *computed in code*:

- **`src/lib/economics.ts`** — unit cost with wastage, the four-rung margin ladder, gross margin, monthly break-even, months to recover ₹4 lakh. The model supplies inputs; code does arithmetic.
- **`src/lib/claim-checks.ts`** — substring matching of the compliance officer's banned phrases across every caption and reel script, a regex sweep for high-risk vocabulary, caption length, hashtag counts.
- **`src/lib/svg-safe.ts`** — parse, validate and sanitise every SVG the brand agents produce before it touches the DOM.

Whatever is computable should not be given to a language model. Make that visible: where the Studio shows a figure, mark whether a model proposed it or code computed it.

---

## Part Three: The Orchestrator and the Three Gates

`src/lib/orchestrator.ts` runs the workflow and **is not an LLM. It is deterministic code.**

- Creative decisions → agents
- Sequencing, gates, the revision loop, state → ordinary code

> The commonest mistake in multi-agent systems is handing orchestration to a "manager" model as well. A workflow must be predictable, debuggable and testable. Those are properties of code, not of a model.

The flow:

```
Context → 1 Market → 2 Parents → 3A Concepts ▣ → 3B Compliance → 4 Pricing
        → 5A Brand ▣ → 5B Pack → 6 Retail → 7 Campaign ⇄ 8 Critic
        → 9 Replies ▣ → 10 One-pager

▣ = the pipeline halts for a human
```

### Gates are a property of the orchestrator, not of an agent

An agent's job ends when it emits valid output. It does not wait, does not time out, does not manage resumption. The orchestrator sees a gate declared on that step and halts before starting the next agent. Implement three distinct kinds:

```ts
type GateKind = 'select_one' | 'approve_or_revise' | 'edit_before_send';
```

| Gate | Kind | Behaviour |
|---|---|---|
| 1 · Product | `select_one` | Three concept cards. One is chosen. Forward. |
| 2 · Brand | `approve_or_revise` | Direction 1, direction 2, **or reject both with a reason**. Rejection re-runs 5A once with the reason injected, then forces a choice. `maxRetries: 1`. |
| 3 · Reply | `edit_before_send` | An editable textarea pre-filled with the escalation reply. The human edits, then approves. Nothing is marked sent without passing this state. |

### Halt and resume, precisely

1. Agent completes, output validated against its Zod schema, persisted.
2. Orchestrator writes `status: 'awaiting_input'` and the pending decision to the run record. **Nothing is running. No tokens are being consumed.** Surface that in the UI — the audience should see that the system is genuinely idle and waiting for them.
3. The Studio renders the gate full-screen.
4. A human decides. The decision is persisted to `run.decisions` with a timestamp.
5. Orchestrator resumes and injects the decision into the `DECISIONS SO FAR` block of **every subsequent agent's system prompt — not merely the next one.**

Step 5 is the most important line in this document. If the flavour choice reaches only Agent 3B, then the pricing costs the wrong ingredients, the brand reflects the wrong personality, and the captions name the wrong drink. The audience notices instantly and the sense that they decided anything collapses. Write a test for it: set a decision, run two agents downstream, assert the decision string appears in both prompts.

### Timeout with a default, not a stall

Every gate carries a `defaultChoice` and a soft ninety-second countdown, visible on screen. On expiry the orchestrator proceeds on the default and records `decidedBy: 'default'`. A live session must never hang waiting for consensus. The countdown is also good theatre.

### Facilitator override

The audience has no devices. Every gate is operated by the facilitator on the room's behalf after a show of hands. Design the gate UI for that: large targets, obvious labels, keyboard-operable, no fiddly interactions performed under the gaze of thirty people.

### Flow rules, in code

- **Quality gate:** if Agent 8 scores the campaign below `APPROVE_THRESHOLD = 75`, return it to Agent 7 once with the violations attached. `MAX_REVISION_ROUNDS = 1` — the session is forty-five minutes long.
- **State on disk, immediately.** Persist every step on start and on finish. The Studio polls or subscribes; it never holds the only copy of anything.
- **One agent at a time.** No parallelism anywhere. The audience must be able to follow, and a race condition on stage is unrecoverable.

---

## Part Four: The Replay Safety Net

**This is the single most important reliability feature in the build. Do not treat it as optional.**

The venue Wi-Fi may fail. OpenRouter may be slow. A model may return malformed output twice. Any of those, unmitigated, ends the session in front of an audience.

Requirements:

- Every run persists **every agent's complete output**, in order, with timing, to `./data/runs/{runId}.json`.
- A **replay mode**: given a saved `runId`, the Studio plays it back with **simulated token streaming at the original pace**. Indistinguishable from a live run to anyone watching.
- **Gates still function in replay.** The facilitator still runs the vote and still clicks. Downstream output comes from the saved run.
- Replay is selected from the Studio's own start screen — no environment variable, no terminal, no restart. Switching to it must take one click and must not look like a fallback.
- A visible-only-to-nobody distinction: do not stamp "REPLAY" across the projected screen. Put the indicator somewhere the facilitator can see it and the room will not read it from six metres.

Ship a `data/runs/golden.json` placeholder and a script `npm run save-golden` that promotes the most recent successful run to the golden run.

---

## Part Five: Data and Storage

**Adapter pattern.** Define a `RunStore` interface with two implementations:

- **`file.ts`** — JSON files under `./data/`. **This is the default and what will be used on the day.** It survives a page refresh, a rebuild, and a browser crash, which in-memory storage does not.
- **`memory.ts`** — for tests only.

Do not use Supabase in this build. It adds a network dependency and a failure mode to a system whose entire job is not to fail while unattended on a laptop. Note in a comment that a deployed multi-user version would want it, and that `getStore()` is where it would slot in.

Shape of a run record:

```
runs/{runId}.json
  id, status: 'running' | 'awaiting_input' | 'done' | 'error'
  city
  createdAt, finishedAt
  decisions: { key, value, decidedBy: 'human' | 'default', at }[]
  steps: [{ agentId, status, temperature, model, searchUsed,
            startedAt, finishedAt, input, output, computed, retries, error }]
  pendingGate: { kind, agentId, options, defaultChoice, expiresAt } | null
  artefacts: { logoSvg, labelSvg, onePagerHtml }
```

---

## Part Six: The Studio — one screen, projected

There is **one screen and the audience sees all of it.** No presenter notes, no debug panel, no JSON on screen at any moment. The facilitator's narration script lives on paper, not in this app.

### Non-negotiable projection rules

- Base body text **18px minimum**; agent output **20px**; headings substantially larger.
- High contrast only. No grey-on-grey, no hairline dividers, no 12px captions.
- One agent's output fills the screen at a time. Auto-scroll as it streams; never require the facilitator to scroll while talking.
- Bond navy and gold. Restrained. This is being projected, and saturated colour on a projector is punishing.
- Every primary action must be reachable by keyboard: `space` to advance, arrow keys to move between gate options, `Enter` to confirm. The facilitator is talking to a room and cannot hunt for a cursor.

### Screens

**1. Start screen.** City input, a large **Start** button, and a **Replay saved run** option. Nothing else. This is on the projector while the facilitator introduces the session, so it should look like a title card.

**2. The production line** — the persistent element. A horizontal strip of ten agent chips across the top: pending, running (pulsing), done, gated. Each chip shows its temperature and whether it used search. This is how the audience understands the architecture without anyone explaining it.

**3. The agent stage** — the current agent's name, its one-line job, and its output streaming in. Structured output must be rendered as designed layout, never as raw JSON: the competitor table as a table, the personas as two cards, the margin ladder as four labelled rungs, the calendar as fourteen rows.

Where a figure was computed in code rather than produced by the model, mark it. A small `computed` tag, consistently placed, does more to teach the deterministic-versus-probabilistic distinction than any amount of narration.

**4. Gate screens** — full-screen takeover. Impossible to mistake for anything else. A heading stating what is being decided, the options as large cards, the ninety-second countdown, and a line stating plainly: **the system is waiting and consuming nothing.**

**5. The critic screen** — give this its own treatment, because it is the most important thirty seconds in the session. Show the offending caption, the struck phrase highlighted, the rule it breaks, and the rewrite beneath it. Show the code-based checks beside the model's judgement, distinctly labelled. Include the `Inject test claim` control for the planted caption if the critic legitimately finds nothing.

**6. The artefact screens** — the logo pair side by side, large. The bottle label large. The one-pager in a sandboxed iframe with a prominent **Print** button.

**7. The close screen** — the brand name, the logo, the MRP, the break-even figure, the number of gates the humans decided, and the count of claims the critic blocked. One card the facilitator can leave on screen while answering questions.

### API routes

```
POST /api/run                      start a run (city in body)
GET  /api/run/[id]/stream          SSE: step status and token stream
POST /api/run/[id]/gate            submit a gate decision
POST /api/run/[id]/inject-claim    the planted caption
GET  /api/run/[id]                 full run record
GET  /api/runs                     list saved runs, for replay
GET  /api/check                    pre-flight diagnostics
```

---

## Part Seven: Running It on the Day

**Build for production. Do not demo in dev mode.** Hot-reload recompilation causes visible multi-second stalls at unpredictable moments. Provide:

```
npm run demo    # next build && next start -p 3000
```

**A pre-flight page at `/check`** that verifies, with a clear pass or fail for each: `OPENROUTER_API_KEY` present and valid; `PIPELINE_MODEL` and `STRONG_MODEL` reachable with a one-token request; search backend working; `./data` writable; a golden run present for replay. The facilitator opens this ten minutes before the room fills. It must be readable at a glance and must not require reading a terminal.

**A `RUNBOOK.md`** covering: the two commands to start it, what `/check` should look like when healthy, how to switch to replay mid-session, how to save a new golden run, and what to do if a specific agent fails. Written for someone who is about to walk into a room, not for a developer at a desk.

---

## Quality Requirements

- Modular: AI core separate, one file per agent, orchestrator separate from agents, store behind an interface, deterministic modules independent and unit-tested.
- Teaching comments in English on every architectural decision: why Zod, why the orchestrator is code, why Agent 7 has no compliance instruction, why arithmetic is not done by the model, why gates belong to the orchestrator.
- The API key is server-side only (`server-only`). No key ever reaches the browser.
- **Error handling that never shows a stack trace on a projector.** Any agent failure produces a calm, legible message on screen, records the error to the run, and offers two clear choices: retry this agent, or switch to the saved run.
- Unit tests for the deterministic modules and for decision propagation.
- Accessible: keyboard operable throughout, visible focus states, reduced motion respected.

---

## The Order of Work

1. Read `aarambh-agent-specs.md` and give me a summary of your understanding, including anything in it you think is wrong or underspecified. Ask before you build if a decision matters.
2. The AI core (`ai.ts`), `company.ts`, and all Zod contracts (`types.ts`).
3. The three deterministic modules — `economics.ts`, `claim-checks.ts`, `svg-safe.ts` — with tests. Build these before the agents; they are the parts that must be correct rather than merely plausible.
4. The agents, one at a time, each independently testable from a script before any UI exists.
5. The orchestrator: sequencing, the three gates, halt and resume, decision propagation, the bounded revision loop. Write the decision-propagation test here.
6. The file store and the replay engine.
7. The Studio, built for projection from the first commit — not styled afterwards.
8. `/check`, `npm run demo`, and `RUNBOOK.md`.
9. One complete end-to-end run, saved as the golden run.

At each stage, tell me briefly what you built and what you decided. If a decision would be expensive to reverse, ask me first.

---

*Aarambh Studio · Enterprise AI, Bond Business School · a multi-agent system built to be watched.*
