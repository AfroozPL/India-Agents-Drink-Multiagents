/**
 * Promote the most recent successful run to the golden run.
 *
 *   npm run save-golden            most recent completed run
 *   npm run save-golden run_2026…  a specific one
 *
 * The golden run is the safety net. Do this the day before, on the best
 * complete run you have, and then confirm from the start screen that replay
 * actually plays it. An untested safety net is not a safety net.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

const DIR = path.join(process.cwd(), 'data', 'runs');

async function main() {
  const explicit = process.argv[2];
  await fs.mkdir(DIR, { recursive: true });

  /**
   * `rehearsal.json` is the hand-written fixture. It must never become the
   * golden run: its shop names are invented, and the golden run's entire
   * purpose is to be indistinguishable from live work if the Wi-Fi dies.
   *
   * This is not hypothetical — the fixture won on timestamp the first time this
   * script was run for real, and reported success. A "safety net" made of
   * invented data is worse than none, because you believe in it.
   */
  const SYNTHETIC = new Set(['rehearsal.json', 'golden.json']);
  const files = (await fs.readdir(DIR)).filter(
    (f) => f.endsWith('.json') && !SYNTHETIC.has(f),
  );
  if (files.length === 0) {
    console.error('No saved runs in ./data/runs. Do a complete run first.');
    process.exit(1);
  }

  const runs: { file: string; id: string; createdAt: string; status: string; doneSteps: number }[] = [];
  for (const f of files) {
    try {
      const r = JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8'));
      runs.push({
        file: f,
        id: r.id,
        createdAt: r.createdAt,
        status: r.status,
        doneSteps: (r.steps ?? []).filter((s: { status: string }) => s.status === 'done').length,
      });
    } catch { /* skip unreadable */ }
  }

  const chosen = explicit
    ? runs.find((r) => r.id === explicit || r.file === `${explicit}.json`)
    : runs.filter((r) => r.status === 'done').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  if (!chosen) {
    console.error(
      explicit
        ? `No run called "${explicit}".`
        : 'No completed run found. Only a run that finished all twelve agents is safe to replay.',
    );
    console.error('\nWhat is on disk:');
    for (const r of runs) console.error(`  ${r.id}  ${r.status}  ${r.doneSteps}/12 agents`);
    process.exit(1);
  }

  if (chosen.doneSteps < 12) {
    console.error(
      `That run only completed ${chosen.doneSteps} of 12 agents. Replaying it would stop mid-session.`,
    );
    process.exit(1);
  }

  const raw = await fs.readFile(path.join(DIR, chosen.file), 'utf8');
  const run = JSON.parse(raw);
  run.id = 'golden';
  await fs.writeFile(path.join(DIR, 'golden.json'), JSON.stringify(run, null, 2));

  console.log(`Golden run saved from ${chosen.id} (${run.city}, all 12 agents).`);
  console.log(`  brand: ${run.artefacts?.logoSvg ? 'logo present' : 'NO LOGO'}` +
    ` · one-pager: ${(run.artefacts?.onePagerHtml ?? '').length} chars` +
    ` · gates decided by humans: ${run.tally?.gatesDecidedByHumans ?? 0}`);
  console.log('Now open the start screen, click "Replay a saved run", and confirm it plays.');
}

main();
