import { NextResponse } from 'next/server';
import { retryFailedStep } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * One of the two choices offered when an agent fails. The other is "switch to
 * the saved run", which is a navigation, not an API call.
 *
 * Retry resumes from the failed agent — every earlier step already has its
 * output, and re-running the whole pipeline in front of an audience would be
 * worse than the original failure.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = await retryFailedStep(id);
  if (!ok) {
    return NextResponse.json(
      { error: 'Nothing to retry. If the page was reloaded, switch to the saved run instead.' },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
