import { NextResponse } from 'next/server';
import { advanceRun } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * The facilitator moving the session on to the next agent.
 *
 * Unlike a gate this has no countdown and no default. A gate waits on thirty
 * people, who can stall; this waits on the one person driving, who is standing
 * in front of the screen and has not gone anywhere.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = advanceRun(id);
  if (!ok) {
    return NextResponse.json({ error: 'Not waiting to advance.' }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
