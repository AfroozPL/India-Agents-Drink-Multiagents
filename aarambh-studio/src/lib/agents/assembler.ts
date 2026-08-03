import { defineAgent, brief } from './define';
import { AssemblerSchema, type Assembler } from './types';
import { formatInr, type Economics } from '../economics';

/**
 * AGENT 10 — BUSINESS CASE ASSEMBLER
 *
 * Consolidates nine agents' work into one printable page.
 *
 * This audience's job is retelling what they saw to families, and a document
 * with a logo on it travels much further than a memory does. It is the only
 * physical takeaway, so it must be right — which is why the computed figures
 * are *injected* by `injectComputedFigures()` after generation rather than
 * trusted to be recopied correctly. A model asked to transcribe eleven numbers
 * into HTML will get ten of them right, and the eleventh will be the
 * break-even.
 *
 * Temperature 0.4: faithful consolidation, not reinterpretation.
 */
export const assembler = defineAgent<Assembler>({
  id: 'assembler',
  title: 'One-Pager',
  oneLiner: 'Everything the other nine produced, on one page she could take to a bank.',
  temperature: 0.4,
  tier: 'strong',
  search: 'none',
  // Raw HTML, not JSON-wrapped. See the note on `format` in define.ts — this
  // is the one agent whose contract has a single field, so JSON adds only the
  // risk of a mis-escaped quote three thousand tokens in.
  format: 'html',

  systemPrompt: `You assemble a complete one-page business plan from the work of every agent before you. You use only real figures and real names from the run — never a placeholder, never lorem ipsum.

You output one self-contained HTML page sized to a single A4 sheet, print-ready, with no external dependencies and no scripts.`,

  buildUserPrompt: (ctx) => `${brief.brand(ctx)}

${brief.product(ctx)}

${brief.compliance(ctx)}

${brief.pricing(ctx)}

THE LOGO, to inline exactly as given:
${ctx.chosenBrand?.logoSvg ?? '(no logo available — use a coloured block with the brand initial)'}

THE FIRST THREE SHOPS
${ctx.retail?.firstThree.map((s) => `${s.name} — ${s.why}`).join('\n') ?? '(none)'}

THE FOURTEEN DAYS
${ctx.campaign?.calendar.map((d) => `Day ${d.day}: ${d.format} — ${d.post}`).join('\n') ?? '(none)'}

THE COMPLIANCE CHECKLIST
${ctx.compliance?.labelChecklist.join('\n') ?? '(none)'}

Assemble everything above into a single-page plan the founder could print and take to her family, her bank, or a Mudra loan officer.

One self-contained HTML page, one A4 sheet, print-ready, in the chosen brand's colours, with its logo inline.

It must contain: the brand name and logo; the one-line promise; the product and what is in it; the price, the margin ladder and the MRP; the break-even number; the first three shops by name; the fourteen-day plan compressed; and the compliance checklist as tick-boxes.

Use our real numbers and our real names.

Where a figure is a computed one — the margin ladder, the gross margin, the
break-even, the payback — write the placeholder token exactly as listed below
instead of the number. The system substitutes the computed values afterwards,
because those must be arithmetically correct and you are not the right tool for
arithmetic.

  {{UNIT_COST}}      {{PRICE_TO_DISTRIBUTOR}}   {{PRICE_TO_RETAILER}}
  {{MRP}}            {{GROSS_MARGIN}}           {{BREAK_EVEN_UNITS}}
  {{MONTHS_TO_RECOVER}}

Each token expands to a COMPLETE phrase with its own units already attached —
"Rs 15.40", "Rs 6.20 (28.7%)", "5,162 bottles a month", "13 months". Write the
token on its own. Do not put "Rs" in front of it, do not add "%" after it, and
do not add "bottles" or "months" after it.

  Correct:   <td>{{MRP}}</td>
  Wrong:     <td>Rs {{MRP}}</td>`,

  schema: AssemblerSchema,
  schemaHint: `Reply with the HTML document and nothing else. Start at
<!doctype html> and stop at </html>. No commentary, no JSON, no code fence.

One file. Inline <style> only — no external stylesheets, no fonts from a CDN,
no <script>. Size the page for A4 with an @page rule and @media print. Keep
body text at least 11pt so it is readable on paper.`,
});

/**
 * Substitute the computed figures. Called after generation, before rendering.
 *
 * If the model ignored the tokens and wrote its own numbers, we cannot rescue
 * that silently — so we report which tokens were actually found, and the
 * Studio shows a quiet warning to the facilitator if the count is low.
 */
export function injectComputedFigures(
  html: string,
  econ: Economics,
): { html: string; substituted: number } {
  const table: Record<string, string> = {
    '{{UNIT_COST}}': formatInr(econ.totalUnitCostInr),
    '{{PRICE_TO_DISTRIBUTOR}}': formatInr(econ.priceToDistributorInr),
    '{{PRICE_TO_RETAILER}}': formatInr(econ.priceToRetailerInr),
    '{{MRP}}': formatInr(econ.ladder[3]?.amountInr ?? 0),
    '{{GROSS_MARGIN}}': `${formatInr(econ.grossMarginPerUnitInr)} (${econ.grossMarginPercent.toFixed(1)}%)`,
    '{{BREAK_EVEN_UNITS}}': `${econ.breakEvenUnitsPerMonth.toLocaleString('en-IN')} bottles a month`,
    '{{MONTHS_TO_RECOVER}}': econ.monthsToRecoverCapital
      ? `${econ.monthsToRecoverCapital} months`
      : 'not within ten years at this volume',
  };

  let substituted = 0;
  let out = html;
  for (const [token, value] of Object.entries(table)) {
    const before = out;
    out = out.split(token).join(value);
    if (out !== before) substituted++;
  }

  /**
   * Tidy up after the model, in code.
   *
   * Each token already carries its own units, and the prompt says so — but a
   * model writing a price table naturally types "Rs " before a number, and a
   * live run duly produced "Rs Rs 30" and "Rs 6.20 (28.7%)%" on the one page
   * the audience takes home.
   *
   * The instruction reduces how often that happens; this guarantees it never
   * survives. Cheap, deterministic, and exactly the sort of thing that should
   * not be left to a model to get right on the day.
   */
  const cleaned = out
    .replace(/(?:Rs\.?|₹|INR)\s*(?=(?:Rs\.?|₹|INR)\s*[\d-])/gi, '')
    .replace(/(\([\d.]+%\))\s*%/g, '$1')
    .replace(/(\d)\s*%\s*%/g, '$1%')
    .replace(/(bottles a month)\s*(?:bottles|units)?\b/gi, '$1')
    .replace(/(\d+\s*months)\s*months\b/gi, '$1');

  return { html: cleaned, substituted };
}
