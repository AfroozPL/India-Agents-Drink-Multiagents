'use client';

/**
 * Small shared pieces. Two of them carry real weight:
 *
 *   <Computed> and <Proposed> — the tags that mark whether a figure came out of
 *   `economics.ts` or out of a model. Consistently placed, consistently
 *   coloured. This distinction is one of the six things the session exists to
 *   teach, and a tag beside a number does it better than a paragraph.
 */

export function Computed({ children }: { children?: React.ReactNode }) {
  return <span className="tag-computed">{children ?? 'computed in code'}</span>;
}

export function Proposed({ children }: { children?: React.ReactNode }) {
  return <span className="tag-proposed">{children ?? 'proposed by the model'}</span>;
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mt-10 mb-4 first:mt-0">
      <span className="text-chip font-bold uppercase tracking-[0.15em] text-gold whitespace-nowrap">
        {children}
      </span>
      <span className="flex-1 h-px bg-edge" />
    </div>
  );
}

export function Warn({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-alarm-bg border border-[#5C2A1B] rounded-xl px-5 py-4 text-[#E0AF9E]">
      {children}
    </div>
  );
}

export function Good({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-ok-bg border border-[#2C5C48] rounded-xl px-5 py-4 text-[#9FD9BE]">
      {children}
    </div>
  );
}

/** Renders sanitised SVG. Every string reaching this has passed svg-safe.ts. */
export function Svg({ markup, className }: { markup: string; className?: string }) {
  return (
    <div
      className={className}
      // Safe by construction: sanitiseSvg() has stripped scripts, event
      // handlers and external references before this point. The sanitiser is
      // the security boundary, not this component.
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
