# Aarambh Studio — Runbook

Written for someone about to walk into a room, not for a developer at a desk.

---

## Before anything else: this project lives in OneDrive

The repository sits under `OneDrive-BondUniversity/…/India AI agent/files/`.
Everything works from there — but OneDrive introduces three failure modes that
this build otherwise goes to some length to avoid.

**Do these once, now:**

1. **Pin the data folder.** Right-click `aarambh-studio/data` in Finder →
   **Always Keep on This Device**. If OneDrive dehydrates `golden.json` into a
   cloud-only placeholder and the venue has no internet, your safety net is
   gone at the exact moment you need it. This is the one that would actually
   ruin the session.
2. **Exclude `node_modules`.** It is 438 MB of files that change constantly,
   it does not belong in a synced folder, and syncing it can lock files
   mid-build. OneDrive settings → *Choose folders* → untick it. Nothing breaks:
   it is rebuilt by `npm install`.
3. **Pause syncing during the session.** OneDrive icon → *Pause syncing → 2
   hours*. The app writes a JSON file on every agent start and finish; a sync
   client reading those files while they are being written is a race you do not
   want on stage, and the upload will compete with the venue Wi-Fi you need for
   the models.

**Safest option, if you want it:** copy the whole `aarambh-studio` folder to
`~/Desktop` on the morning and run it from there. Nothing in the code depends
on its location — paths are all resolved from the working directory. OneDrive
then keeps its copy as the backup, which is presumably why it is there.

## What live testing established

Four complete live runs on real models. Worth knowing before you stand up:

- **Expect a stall roughly one call in ten.** OpenRouter's upstream goes quiet
  before the first token. The app now watches for this, abandons the attempt
  after 60s, retries up to three times, and falls back to a second model if all
  three fail. You will see it only as an agent occasionally taking ~90s instead
  of ~15s. Nothing to do.
- **A full run takes about 6 minutes of model time.** The other 39 minutes are
  yours — see *You control the pace* below.
- **Logo generation is reliable.** 22 of 22 SVGs valid across testing. This was
  expected to be the weak point and is not.
- **Search quality varies.** Agents 1 and 6 usually return recognisable Indian
  brands and real Pune localities. Occasionally the market analyst returns
  malted-drink brands (Horlicks, Bournvita, Complan) rather than juice
  competitors — still recognisable to the room, but not really our shelf.
- **Cost is a few rupees a run.** Search calls dominate.

## The two commands

```bash
npm run demo
```

Builds for production and serves on **http://localhost:3000**.

**Never `npm run dev` on the day.** Hot reload recompiles at unpredictable
moments and stalls mid-sentence, in front of everyone.

Then, in a browser:

```
http://localhost:3000/check
```

---

## Ten minutes before

1. `npm run demo`, wait for `Ready`.
2. Open **/check**. Every row green. What each row means:

| Row | If it is red |
|---|---|
| `OPENROUTER_API_KEY` | Put the key in `.env.local`, then restart. Nothing works without it. |
| `PIPELINE_MODEL` | The slug has changed. Check openrouter.ai/models and edit `.env.local`. |
| `STRONG_MODEL` | Same. This one draws the logos and the one-pager. |
| Web search | `SEARCH_MODE=off` still runs — agents 1 and 6 say plainly they did not search. Real shop names need it on. |
| `./data` writable | **Fix before starting.** Nothing is saved, so there is no replay. |
| Golden run | Do a full run, then `npm run save-golden`. If the Wi-Fi dies with no golden run, you have no net. |

3. Leave the **start screen** on the projector. It is your title card.
4. Do-not-disturb on. Notifications off. Phone silent. Laptop on power.
5. Close every other tab and window. A stray notification on a projector is
   remembered longer than anything you say.

---

## The day before

- Run the pipeline **end to end at least twice**.
- `npm run save-golden` on the best complete run.
- From the start screen, click **Replay a saved run** and confirm it plays.
  An untested safety net is not a safety net.
- Test at the venue's projector resolution if you can. Text that reads on a
  laptop can vanish on a projector.
- Print the facilitator control panel. Paper does not run out of battery.

### Rehearsing without an API key

```bash
npm run seed-rehearsal
```

Writes `data/runs/rehearsal.json` — a complete, hand-written run. Replay it from
the start screen to walk every screen, every gate and the one-pager without
spending a token. Good for practising narration on a plane.

**It is not the golden run.** The content is invented and would not survive
anyone in the room recognising a shop name. Use `npm run save-golden` on a real
run for the day.

### Testing the weakest step

Agent 5A's logo generation is the least reliable thing in the system, and it
sits behind your most visual gate. Test it on its own:

```bash
npm run agent brand-identity --repeat 10
```

Anything below 10/10 valid SVGs, tighten the prompt or drop the temperature
before the day. If it stays unreliable, the honest fallback is already built
in: an invalid logo is replaced with a placeholder mark and the gate runs on
names, taglines and colours. Still a real gate.

Any agent can be run this way:

```bash
npm run agent market-analyst
npm run agent compliance --city Nagpur
```

---

## During the session

### You control the pace

**After every agent the pipeline stops and waits for you.** A bar appears at the
bottom: *Next — 03B Compliance Officer*. Press **space**, or click it.

This is the most-used control in the session. It exists because the models are
much faster than the room: left to itself the whole pipeline finishes in about
four minutes. The forty-five minutes are your narration, their reading time,
and the room reacting.

It has no countdown. It is waiting on you, and you are standing right there.

Where to take your time:

- After **03B Compliance** — read the five banned phrases aloud, say they come back.
- After **04 Pricing** — trace the ladder, point at a `computed` tag, say the break-even twice.
- After **07 Campaign** — **stop.** Ten seconds of silence while they read the captions. Then: *"anything in there worry you?"* Only then advance to the critic.

There is no hold before a gate — the gate is already a full stop.

### The three gates

The pipeline **genuinely halts** at each one — status `awaiting_input`, nothing
running, no tokens consumed, and the screen says so. Ninety-second countdown,
then it takes its default and records `decidedBy: 'default'`.

| Gate | After | What you do |
|---|---|---|
| 1 · Product | Agent 3A | Read the three names and their sweeteners only. "Which would you buy for your own child?" Count hands aloud. Click. |
| 2 · Brand | Agent 5A | Say both names, then **be silent for five seconds**. "One, two — or neither?" Make sure they hear neither is allowed. **One retry only** — announce that before submitting. |
| 3 · Reply | Agent 9 | Read reply three aloud. Ask what it should say. Type **her exact words**, slowly. Approve. |

Keyboard: `space` advances between agents · `←` `→` move between gate options ·
`Enter` confirms.

**If the room will not decide** — let the countdown expire. Then say: "notice
it did not hang, that is a design decision." A stall becomes a teaching moment.

### If the critic finds nothing

It is instructed never to invent a fault, so this is legitimate. Click
**Inject test claim** on the critic screen. It appends:

> Immunity booster for growing kids! Improves concentration and helps your
> child focus in exams. Doctor recommended.

and re-runs the audit. **Then tell the room you supplied it, and why.**
Admitting it costs nothing and makes the demonstration more trustworthy.

---

## When something breaks

| What | What you do |
|---|---|
| **An agent errors** | A calm message appears with two buttons: **Try that agent again** or **Switch to the saved run**. Retry once — it resumes from that agent, not from the beginning, and it will not walk you back through holds you already passed. If it fails again, switch, and say nothing about it. |
| **An agent takes ~90 seconds** | Normal. The provider stalled and the app retried. Keep talking. |
| **A chip reads `model-a → model-b`** | The primary model failed three times and the fallback rescued it. Nobody in the room can read it. Carry on. |
| **The Wi-Fi dies** | Start screen → **Replay a saved run** → the golden run. One click. The gates still work and the room will not know. |
| **Everything is slow** | Let the streaming show. "Notice this is arriving a word at a time — it is being written now, not looked up." Slowness is evidence. |
| **Both logos fail** | The app substitutes placeholder marks automatically. Present the two directions on names, taglines and colours. Still a real gate. |
| **A figure looks wrong** | Check whether it carries the **computed** tag. If a model proposed it, that *is* the lesson. |
| **The browser is refreshed** | Nothing is lost. The page reconnects to the stream and catches up from disk. |
| **The one-pager will not print** | The run is saved. Promise it by email and send it that day. Do not fight a printer in front of thirty people. |
| **More than five minutes behind** | Stop reading the calendar in detail, drop the doorstep script. **Never drop a gate. Never drop the critic.** |
| **The app will not start at all** | Open claude.ai and run the manual fallback prompts from the printed control panel. You lose the coded gates; you keep the session. |

### Switching to replay mid-session

Start screen → **Replay a saved run** → pick the golden run. It plays back with
simulated token streaming at the original pace, and the gates still function —
you still run the vote and still click.

The replay indicator is bottom-left, small and dim: you can read it from the
laptop, the room cannot from six metres. **Do not** announce it.

---

## Saving a new golden run

```bash
npm run save-golden
```

Takes the most recent completed run. Or name one:

```bash
npm run save-golden run_20260801093000_a1b2c
```

It refuses any run that did not finish all twelve agents — a partial golden run
would stop mid-session, which is the exact failure replay exists to prevent. It
also refuses `rehearsal.json`: a safety net made of invented shop names is worse
than none, because you would believe in it.

After saving, always confirm from the start screen that replay actually plays
the new golden run.

---

## Where things are

```
src/lib/ai.ts             every model call; JSON extraction, Zod, one retry
src/lib/company.ts        shared context; the DECISIONS SO FAR block
src/lib/orchestrator.ts   sequencing, the three gates, the revision loop
src/lib/economics.ts      the arithmetic — not done by a model
src/lib/claim-checks.ts   banned-phrase matching — not done by a model
src/lib/svg-safe.ts       SVG validation and sanitising
src/lib/agents/           one file per agent
data/runs/                every run, including golden.json
```

To move the pipeline to a different venture, edit `src/lib/company.ts`.
Everything downstream inherits from it.

```bash
npm test     # 55 tests: the three deterministic modules, and decision propagation
```
