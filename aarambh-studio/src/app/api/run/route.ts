import { NextResponse } from 'next/server';
import { startRun } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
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
