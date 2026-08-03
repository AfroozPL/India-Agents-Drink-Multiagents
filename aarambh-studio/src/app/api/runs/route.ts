import { NextResponse } from 'next/server';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Saved runs, for the replay picker on the start screen. */
export async function GET() {
  const runs = await getStore().list();
  // Only completed runs are worth replaying — a half-finished one would stop
  // mid-session, which is the exact failure replay exists to prevent.
  return NextResponse.json({ runs: runs.filter((r) => r.status === 'done' || r.id === 'golden') });
}
