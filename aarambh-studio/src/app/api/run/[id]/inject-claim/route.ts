import { NextResponse } from 'next/server';
import { injectTestClaim } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * The planted caption, for when the critic legitimately finds nothing.
 *
 * The control is labelled honestly in the UI and the facilitator tells the room
 * they supplied it. Admitting that costs nothing and makes the demonstration
 * more trustworthy, not less.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = await injectTestClaim(id);
  if (!ok) {
    return NextResponse.json(
      { error: 'The campaign has not run yet, so there is nothing to audit.' },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
