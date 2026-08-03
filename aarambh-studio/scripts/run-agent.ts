/**
 * Run one agent on its own, from the terminal, before any UI exists.
 *
 *   npm run agent market-analyst
 *   npm run agent brand-identity --city Nagpur
 *   npm run agent brand-identity --repeat 10     (the SVG reliability test)
 *
 * This is how you test the least reliable step in the system — Agent 5A's
 * logo generation — a dozen times before building anything downstream. It is
 * also the fastest way to iterate on a prompt: no browser, no pipeline, no
 * waiting for nine other agents.
 */
import { config } from 'dotenv';
config({ path: '.env.local', quiet: true });

/**
 * `ai.ts` imports `server-only`, which throws outside Next's bundler — that is
 * the guarantee working correctly: the API key must never reach a client
 * bundle, so the module is a tripwire.
 *
 * Rather than weaken the production code for a dev script, this script runs
 * under Node's `react-server` export condition (see the `agent` npm script).
 * The `server-only` package resolves to an empty module under that condition,
 * which is exactly the sanctioned way to say "this really is the server".
 */
import { PIPELINE, agentById } from '../src/lib/agents';
import { buildSystemPrompt } from '../src/lib/company';
import { runAgentJSON, runAgentText, PIPELINE_MODEL, STRONG_MODEL } from '../src/lib/ai';
import { sanitiseSvg } from '../src/lib/svg-safe';
import type { AgentDef, PipelineContext } from '../src/lib/agents/define';

function arg(name: string, fallback: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

async function main() {
  const id = process.argv[2];
  if (!id) {
    console.log('Usage: npm run agent <agent-id> [--city Pune] [--repeat 1]\n');
    console.log('Agents:');
    for (const { step, agent } of PIPELINE) console.log(`  ${step.padEnd(4)} ${agent.id}`);
    process.exit(1);
  }

  const agent = agentById(id) as AgentDef<unknown> | undefined;
  if (!agent) {
    console.error(`No agent called "${id}".`);
    process.exit(1);
  }

  const city = arg('city', 'Pune');
  const repeat = Number(arg('repeat', '1'));

  // A minimal fake context. Agents downstream of a gate will produce thinner
  // output than they would in a real run — that is expected, and it is still
  // enough to check the contract holds and the prompt behaves.
  const ctx: PipelineContext = { city, decisions: [] };

  let passes = 0;
  let svgOk = 0;

  for (let i = 0; i < repeat; i++) {
    const t0 = Date.now();
    try {
      // The assembler returns raw HTML rather than JSON — see `format` in
      // define.ts. Exercise the same path the orchestrator uses.
      if (agent.format === 'html') {
        const html = await runAgentText({
          system: buildSystemPrompt({ id: agent.id, systemPrompt: agent.systemPrompt }, city, []),
          prompt: `${agent.buildUserPrompt(ctx)}\n\n${agent.schemaHint}`,
          temperature: agent.temperature,
          model: agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
        });
        const ok = /<!doctype html|<html[\s>]/i.test(html) && /<\/html>/i.test(html);
        passes += ok ? 1 : 0;
        console.log(
          `\n[${i + 1}/${repeat}] ${ok ? 'passed' : 'FAILED — not a complete document'} in ` +
            `${((Date.now() - t0) / 1000).toFixed(1)}s, ${html.length} chars`,
        );
        if (repeat === 1) console.log(html.slice(0, 600));
        continue;
      }

      const { data, retries } = await runAgentJSON({
        system: buildSystemPrompt({ id: agent.id, systemPrompt: agent.systemPrompt }, city, []),
        prompt: agent.buildUserPrompt(ctx),
        temperature: agent.temperature,
        model: agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
        online: agent.search === 'required',
        schema: agent.schema,
        schemaHint: agent.schemaHint,
      });
      passes++;
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`\n[${i + 1}/${repeat}] passed in ${secs}s${retries ? ` after ${retries} correction` : ''}`);

      // The SVG reliability check — the whole reason --repeat exists.
      const svgs = collectSvgs(data);
      for (const s of svgs) {
        const r = sanitiseSvg(s);
        if (r.ok) svgOk++;
        else console.log(`   SVG rejected: ${r.errors.join(' ')}`);
      }
      if (repeat === 1) console.log(JSON.stringify(data, null, 2));
    } catch (e) {
      console.log(`\n[${i + 1}/${repeat}] FAILED: ${(e as Error).message}`);
    }
  }

  if (repeat > 1) {
    console.log(`\n${passes}/${repeat} runs produced valid output.`);
    if (svgOk) console.log(`${svgOk} valid SVGs across those runs.`);
    console.log(
      passes < repeat
        ? 'Below 100% — tighten the schemaHint or lower the temperature before relying on this.'
        : 'Stable.',
    );
  }
}

function collectSvgs(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string' && v.includes('<svg')) out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectSvgs(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => collectSvgs(x, out));
  return out;
}

main();
