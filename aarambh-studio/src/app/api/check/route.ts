import { NextResponse } from 'next/server';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PIPELINE_MODEL, STRONG_MODEL } from '@/lib/ai';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * PRE-FLIGHT
 *
 * The facilitator opens /check ten minutes before the room fills. Every row
 * must pass. It has to be readable at a glance and must never require reading
 * a terminal — the person operating this is about to talk to thirty people for
 * forty-five minutes and has no attention to spare for a stack trace.
 *
 * Each model is probed with a one-token request. A key that exists is not the
 * same thing as a key that works, and a model slug that used to be right is
 * not the same thing as one that still is.
 */
interface CheckRow {
  name: string;
  pass: boolean;
  detail: string;
  fix?: string;
}

async function probeModel(slug: string): Promise<CheckRow> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    return { name: slug, pass: false, detail: 'No API key, so the model was not probed.' };
  }
  try {
    const res = await fetch(
      `${process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1'}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://bond.edu.au',
          'X-Title': 'Aarambh Studio pre-flight',
        },
        body: JSON.stringify({
          model: slug,
          messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
          max_tokens: 5,
          reasoning: { effort: 'low' },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!res.ok) {
      const text = await res.text();
      return {
        name: slug,
        pass: false,
        detail: `HTTP ${res.status}. ${text.slice(0, 160)}`,
        fix: 'Check the model slug against openrouter.ai/models — slugs change.',
      };
    }
    const json = await res.json();
    const reply = json?.choices?.[0]?.message?.content ?? '';
    return {
      name: slug,
      pass: true,
      detail: reply ? `Answered: "${String(reply).trim().slice(0, 40)}"` : 'Reachable.',
    };
  } catch (e) {
    return {
      name: slug,
      pass: false,
      detail: (e as Error).message,
      fix: 'Check the network, then the slug.',
    };
  }
}

export async function GET() {
  const rows: CheckRow[] = [];

  // 1. The key
  const key = process.env.OPENROUTER_API_KEY;
  rows.push({
    name: 'OPENROUTER_API_KEY',
    pass: Boolean(key),
    detail: key ? `Present, ends "…${key.slice(-4)}"` : 'Missing.',
    fix: key ? undefined : 'Put OPENROUTER_API_KEY=sk-or-… in .env.local, then restart with npm run demo.',
  });

  // 2 and 3. Both models, probed for real
  const [pipe, strong] = await Promise.all([probeModel(PIPELINE_MODEL), probeModel(STRONG_MODEL)]);
  rows.push({ ...pipe, name: `PIPELINE_MODEL — ${pipe.name}` });
  rows.push({ ...strong, name: `STRONG_MODEL — ${strong.name}` });

  // 4. Search
  const searchMode = process.env.SEARCH_MODE ?? 'openrouter';
  rows.push({
    name: `Web search — ${searchMode}`,
    pass: searchMode !== 'off',
    detail:
      searchMode === 'off'
        ? 'Off. Agents 1 and 6 will still run and will say plainly that they did not search.'
        : searchMode === 'tavily'
          ? process.env.TAVILY_API_KEY ? 'Tavily key present.' : 'TAVILY_API_KEY missing.'
          : 'Using OpenRouter\'s :online suffix.',
    fix: searchMode === 'off' ? 'Set SEARCH_MODE=openrouter for real shop names.' : undefined,
  });

  // 5. Disk
  const dataDir = path.join(process.cwd(), 'data', 'runs');
  let diskPass = false;
  let diskDetail = '';
  try {
    await fs.mkdir(dataDir, { recursive: true });
    const probe = path.join(dataDir, '.write-probe');
    await fs.writeFile(probe, 'ok');
    await fs.unlink(probe);
    diskPass = true;
    diskDetail = `Writable: ${dataDir}`;
  } catch (e) {
    diskDetail = (e as Error).message;
  }
  rows.push({
    name: './data writable',
    pass: diskPass,
    detail: diskDetail,
    fix: diskPass ? undefined : 'The run cannot be saved, so replay will not exist. Fix before starting.',
  });

  // 6. The golden run — the safety net itself
  const runs = await getStore().list();
  const golden = await getStore().get('golden');
  const goldenOk = Boolean(golden && golden.status === 'done');
  rows.push({
    name: 'Golden run present',
    pass: goldenOk,
    detail: goldenOk
      ? `golden.json — ${golden!.city}, ${golden!.steps.filter((s) => s.status === 'done').length}/12 agents complete`
      : golden
        ? 'golden.json exists but the run did not finish. It would stop mid-session.'
        : 'No golden run. If the Wi-Fi dies there is nothing to fall back to.',
    fix: goldenOk ? undefined : 'Do a full run, then: npm run save-golden',
  });

  rows.push({
    name: 'Saved runs on disk',
    pass: runs.length > 0,
    detail: `${runs.length} run(s) saved.`,
  });

  const allPass = rows.every((r) => r.pass);
  return NextResponse.json({ ok: allPass, rows, checkedAt: new Date().toISOString() });
}
