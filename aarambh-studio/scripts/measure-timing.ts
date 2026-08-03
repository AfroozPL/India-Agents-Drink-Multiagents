import { config } from 'dotenv';
config({ path: '.env.local', quiet: true });
import { agentById } from '../src/lib/agents';
import { buildSystemPrompt } from '../src/lib/company';
import { runAgentText, PIPELINE_MODEL, STRONG_MODEL } from '../src/lib/ai';

async function main() {
  const a: any = agentById(process.argv[2] ?? 'brand-identity');
  const n = Number(process.argv[3] ?? 3);
  for (let i = 0; i < n; i++) {
    const t0 = Date.now();
    let last = t0, maxGap = 0, first = 0, chunks = 0;
    await runAgentText({
      system: buildSystemPrompt({ id: a.id, systemPrompt: a.systemPrompt }, 'Pune', []),
      prompt: a.buildUserPrompt({ city: 'Pune', decisions: [] }),
      temperature: a.temperature,
      model: a.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL,
      online: a.search === 'required',
      onToken: () => {
        const now = Date.now();
        if (!chunks) first = now - t0;
        else maxGap = Math.max(maxGap, now - last);
        last = now; chunks++;
      },
    });
    console.log(`  run ${i + 1}: total ${((Date.now() - t0) / 1000).toFixed(1)}s | first token ${(first / 1000).toFixed(1)}s | max gap ${(maxGap / 1000).toFixed(1)}s | ${chunks} chunks`);
  }
}
main();
