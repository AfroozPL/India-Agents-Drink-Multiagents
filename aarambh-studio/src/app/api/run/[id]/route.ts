import { NextResponse } from 'next/server';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const run = await getStore().get(id);
  if (!run) return NextResponse.json({ error: 'No such run.' }, { status: 404 });
  return NextResponse.json(run);
}
