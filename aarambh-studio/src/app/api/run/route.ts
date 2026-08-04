import { NextResponse } from 'next/server';
import { startRun } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  // Belt and braces: the public deployment's UI never calls this route (see
  // `PublicDemoStart` in `src/app/page.tsx`), but a direct POST would still
  // try to run a live pipeline on serverless infrastructure that has neither
  // a persistent process nor a writable disk for it. Fail cleanly instead.
  if (process.env.NEXT_PUBLIC_DEMO_MODE === '1') {
    return NextResponse.json(
      { error: 'This public demo is replay-only. See /replay.' },
      { status: 403 },
    );
  }

  try {
    const body = await req.json();
    const city = String(body.city ?? '').trim();
    const replayRunId = body.replayRunId ? String(body.replayRunId) : undefined;

    if (!city && !replayRunId) {
      return NextResponse.json({ error: 'Tell it which city first.' }, { status: 400 });
    }

    const run = await startRun(city || 'Pune', replayRunId);
    return NextResponse.json({ id: run.id });
  } catch (e) {
    // Calm and legible. The facilitator reads this off a projector, not a log.
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
