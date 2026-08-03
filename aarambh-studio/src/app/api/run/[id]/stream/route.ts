import { subscribeToRun } from '@/lib/orchestrator';
import { getStore } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * SERVER-SENT EVENTS
 *
 * One long-lived connection carrying step status, the token stream, and gate
 * state. SSE rather than WebSockets because the traffic is entirely one-way —
 * gate decisions go back over an ordinary POST — and one fewer moving part is
 * worth a great deal in a system that must not fail unattended.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          // The client navigated away mid-write. Not an error worth surfacing.
        }
      };

      // Send the current state immediately, so a refreshed browser catches up
      // without waiting for the next event. The Studio must survive a refresh.
      const sub = subscribeToRun(id, send);
      if (sub) {
        send({ type: 'run', run: sub.run });

        // Catch up on a stream already in flight. The run starts server-side
        // the moment POST /api/run returns, and the browser then navigates and
        // connects — so without this, the first fragment of the first agent's
        // output is generated before anyone is listening and is simply lost.
        // The same applies to any reconnection after a refresh.
        const inFlight = sub.run.steps.find((s) => s.status === 'running');
        if (inFlight?.streamText) {
          send({ type: 'token', agentId: inFlight.agentId, chunk: inFlight.streamText });
        }

        if (sub.run.pendingGate) send({ type: 'gate', gate: sub.run.pendingGate });
        if (sub.run.pendingAdvance) send({ type: 'advance', pending: sub.run.pendingAdvance });
      } else {
        const saved = await getStore().get(id);
        if (saved) send({ type: 'run', run: saved });
        else send({ type: 'error', agentId: null, message: 'That run is not on disk.' });
      }

      // A comment line every fifteen seconds. Proxies and some browsers close
      // an idle SSE connection, and "idle" is precisely what happens while the
      // room is voting at a gate.
      const keepAlive = setInterval(() => {
        try { controller.enqueue(encoder.encode(': keep-alive\n\n')); } catch { /* closed */ }
      }, 15_000);

      const close = () => {
        clearInterval(keepAlive);
        sub?.unsubscribe();
        try { controller.close(); } catch { /* already closed */ }
      };
      _req.signal.addEventListener('abort', close);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
