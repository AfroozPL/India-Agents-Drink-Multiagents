import { NextResponse } from 'next/server';
import { submitGateDecision } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * The facilitator clicks on the room's behalf, after a show of hands. The
 * audience has no devices — this is one person operating one laptop, so the
 * gate UI has large targets and full keyboard operation, and this route does
 * nothing clever.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();

  const ok = submitGateDecision(id, {
    choice: String(body.choice ?? ''),
    decidedBy: body.decidedBy === 'default' ? 'default' : 'human',
    reason: body.reason ? String(body.reason) : undefined,
    editedText: body.editedText ? String(body.editedText) : undefined,
  });

  if (!ok) {
    return NextResponse.json(
      { error: 'That gate is no longer open — the countdown may already have taken the default.' },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
