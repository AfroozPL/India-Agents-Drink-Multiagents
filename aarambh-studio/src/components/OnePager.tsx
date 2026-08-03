'use client';

import { useRef } from 'react';

/**
 * SCREEN 6 — THE ARTEFACT
 *
 * Agent 10's HTML in a sandboxed iframe with a prominent Print button.
 *
 * THE SANDBOX, AND WHY IT READS THE WAY IT DOES.
 *
 * The containment that matters is the absence of `allow-scripts`: no JavaScript
 * runs in this frame, whatever the model wrote. `sanitiseHtml` has already
 * stripped `<script>` blocks and inline handlers on the server, so this is the
 * second of two locks.
 *
 * `allow-same-origin` IS granted, and that is deliberate rather than careless.
 * Omitting it gives the frame an opaque origin, which left the page blank on
 * screen and made `contentWindow.print()` inaccessible from the parent — so the
 * only artefact the audience takes away rendered as a white rectangle with a
 * Print button that did nothing. Same-origin without script execution grants no
 * capability to inert markup; it only lets the parent call print on it.
 *
 * If the printer still fights back: do not fight it in front of thirty people.
 * The run is on disk. Promise it by email and send it that day.
 */
export function OnePager({ html, onBack }: { html: string | null; onBack: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);

  const print = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    try {
      w.focus();
      w.print();
    } catch {
      // Last resort: open the plan in its own tab and let the browser's own
      // print dialog handle it. Better than a dead button on stage.
      const tab = window.open('', '_blank');
      if (tab && html) {
        tab.document.write(html);
        tab.document.close();
        tab.print();
      }
    }
  };

  if (!html) {
    return (
      <div>
        <p className="text-2xl text-[#9DB8CA]">The one-pager did not come through.</p>
        <button onClick={onBack} className="btn text-xl mt-6">Back</button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-4 flex-wrap mb-6">
        <button onClick={print} className="btn btn-primary text-2xl px-10 py-5">Print</button>
        <button onClick={onBack} className="btn text-2xl px-10 py-5">Back</button>
      </div>
      <div className="bg-white rounded-2xl overflow-hidden">
        <iframe
          ref={frame}
          title="The one-page business plan"
          srcDoc={html}
          sandbox="allow-same-origin allow-modals"
          className="w-full h-[1120px] border-0 bg-white"
        />
      </div>
    </div>
  );
}
