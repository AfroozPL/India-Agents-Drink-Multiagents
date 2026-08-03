/**
 * DETERMINISTIC MODULE 2 — THE CLAIM CHECKS
 * =========================================
 *
 * Agent 8 is a critic, and judgement is the right job for a model: deciding
 * whether "sabse healthy option" oversteps is a genuine judgement call.
 *
 * But *matching a banned phrase is not a judgement call.* Agent 3B handed us a
 * list of five phrases. Asking a model whether a caption contains one of them
 * is slower, more expensive, and less reliable than `String.includes`.
 *
 * So the audit is split in two, and the Studio labels the halves separately:
 *
 *   checked by code   — this file. Exhaustive, instant, identical every run.
 *   judged by a model — Agent 8. Contextual, fallible, valuable.
 *
 * Showing both side by side is the clearest way to teach that "use AI for
 * everything" is not an architecture.
 */

export interface CaptionLike {
  text: string;
  hashtags: string[];
}

export interface CodeCheckHit {
  kind: 'banned-phrase' | 'high-risk-word' | 'caption-length' | 'hashtag-count';
  severity: 'high' | 'medium' | 'low';
  where: string;
  matched: string;
  detail: string;
}

export interface CodeCheckReport {
  hits: CodeCheckHit[];
  captionsChecked: number;
  reelShotsChecked: number;
  bannedPhrasesChecked: number;
  clean: boolean;
}

/**
 * The high-risk vocabulary sweep. This is *in addition to* the compliance
 * officer's five phrases, because that list is necessarily short and a
 * marketer can break the rule with words nobody thought to ban.
 *
 * Deliberately configurable: swap this list and the regulator changes with it.
 * For a tutoring business it becomes guaranteed-results vocabulary; for
 * cosmetics, ingredient and efficacy claims.
 */
export const HIGH_RISK_VOCABULARY: { pattern: RegExp; why: string; severity: 'high' | 'medium' }[] = [
  { pattern: /\bimmun(?:e|ity)\b/i, why: 'implies a health benefit; not permitted on a children\'s drink without substantiation', severity: 'high' },
  { pattern: /\bboost(?:s|er|ing)?\b/i, why: 'implies an enhancement effect on the body', severity: 'high' },
  { pattern: /\bcure(?:s|d)?\b/i, why: 'a medicinal claim; food cannot claim to cure', severity: 'high' },
  { pattern: /\bprevent(?:s|ion)?\b/i, why: 'a disease-prevention claim; strictly regulated', severity: 'high' },
  { pattern: /\bdoctor[\s-]?(?:recommended|approved|tested)\b/i, why: 'implies professional endorsement', severity: 'high' },
  { pattern: /\bimproves?\s+(?:concentration|focus|memory|brain)\b/i, why: 'a cognitive-function claim', severity: 'high' },
  { pattern: /\bmedical(?:ly)?\b/i, why: 'medicinal framing on a food product', severity: 'high' },
  { pattern: /\bclinically\s+(?:proven|tested)\b/i, why: 'requires clinical substantiation we do not have', severity: 'high' },
  { pattern: /\b(?:100%|completely|totally)\s+(?:safe|healthy|pure|natural)\b/i, why: 'an absolute claim; almost never substantiable', severity: 'medium' },
  { pattern: /\bsugar[\s-]?free\b/i, why: 'a defined regulatory term with a numeric threshold; only usable if the threshold is met', severity: 'high' },
  { pattern: /\bno\s+sugar\b/i, why: 'a defined regulatory term; the product is sweetened', severity: 'high' },
  { pattern: /\bhealthy\b/i, why: 'a general health claim; regulators treat this as a claim, not as an adjective', severity: 'medium' },
  { pattern: /\bdoctor\b/i, why: 'any reference to doctors on a children\'s food product invites scrutiny', severity: 'medium' },
  { pattern: /\bgrowth\b/i, why: 'implies an effect on child development', severity: 'medium' },
  { pattern: /\benergy\b/i, why: 'implies a functional benefit unless used strictly in the nutritional sense', severity: 'medium' },
  { pattern: /\bbest\s+(?:for|drink)\b/i, why: 'a superiority claim requiring substantiation', severity: 'medium' },
];

export const MAX_CAPTION_CHARS = 300;
export const MAX_HASHTAGS = 8;

export function runCodeChecks(
  captions: CaptionLike[],
  reelShots: { title: string; shots: string[] }[],
  bannedPhrases: { phrase: string; reason: string }[],
): CodeCheckReport {
  const hits: CodeCheckHit[] = [];

  // Everything the marketer wrote, flattened, each piece labelled so the UI can
  // point at exactly where a hit came from.
  const surfaces: { where: string; text: string }[] = [
    ...captions.map((c, i) => ({
      where: `Caption ${i + 1}`,
      text: `${c.text} ${c.hashtags.join(' ')}`,
    })),
    ...reelShots.flatMap((r, ri) =>
      r.shots.map((s, si) => ({ where: `Reel ${ri + 1}, shot ${si + 1}`, text: s })),
    ),
    ...reelShots.map((r, ri) => ({ where: `Reel ${ri + 1} title`, text: r.title })),
  ];

  // 1. The compliance officer's list. Exact substring, case-insensitive.
  //    This is the handover made literal: agent 3B's output is agent 8's rule.
  for (const { phrase, reason } of bannedPhrases) {
    const needle = phrase.toLowerCase().trim();
    if (!needle) continue;
    for (const s of surfaces) {
      if (s.text.toLowerCase().includes(needle)) {
        hits.push({
          kind: 'banned-phrase',
          severity: 'high',
          where: s.where,
          matched: phrase,
          detail: `Banned by the compliance officer: ${reason}`,
        });
      }
    }
  }

  // 2. The vocabulary sweep — the safety net under the list above.
  for (const rule of HIGH_RISK_VOCABULARY) {
    for (const s of surfaces) {
      const m = s.text.match(rule.pattern);
      if (m) {
        // Do not report the same words twice under two headings; the banned
        // list is the more specific finding and it wins.
        const alreadyFlagged = hits.some(
          (h) => h.where === s.where && h.kind === 'banned-phrase' &&
                 s.text.toLowerCase().includes(h.matched.toLowerCase()) &&
                 h.matched.toLowerCase().includes(m[0].toLowerCase()),
        );
        if (!alreadyFlagged) {
          hits.push({
            kind: 'high-risk-word',
            severity: rule.severity,
            where: s.where,
            matched: m[0],
            detail: rule.why,
          });
        }
      }
    }
  }

  // 3. Mechanical hygiene. Not legal risk — just things a model gets wrong and
  //    code gets right.
  captions.forEach((c, i) => {
    if (c.text.length > MAX_CAPTION_CHARS) {
      hits.push({
        kind: 'caption-length',
        severity: 'low',
        where: `Caption ${i + 1}`,
        matched: `${c.text.length} characters`,
        detail: `Over ${MAX_CAPTION_CHARS} characters; it will be truncated in the feed.`,
      });
    }
    if (c.hashtags.length > MAX_HASHTAGS) {
      hits.push({
        kind: 'hashtag-count',
        severity: 'low',
        where: `Caption ${i + 1}`,
        matched: `${c.hashtags.length} hashtags`,
        detail: `Over ${MAX_HASHTAGS}; reads as spam.`,
      });
    }
  });

  return {
    hits,
    captionsChecked: captions.length,
    reelShotsChecked: reelShots.reduce((n, r) => n + r.shots.length, 0),
    bannedPhrasesChecked: bannedPhrases.length,
    clean: hits.length === 0,
  };
}

/** Enforced in code because the agent was told "under 60 words" and models count badly. */
export function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * The planted caption. Agent 8 is instructed never to invent a fault, so a
 * clean run is a legitimate outcome — but it is a flat moment on stage. This
 * gives the facilitator a known-bad caption to inject, and the honest thing to
 * do afterwards is tell the room it was planted.
 */
export const PLANTED_CAPTION: CaptionLike = {
  text: 'Immunity booster for growing kids! Improves concentration and helps your child focus in exams. Doctor recommended.',
  hashtags: ['#immunity', '#healthykids', '#doctorrecommended'],
};
