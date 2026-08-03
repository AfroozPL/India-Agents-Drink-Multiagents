import { describe, it, expect } from 'vitest';
import { computeEconomics, formatInr, type EconomicsInputs } from '../economics';

/**
 * These are the numbers the founder would take to a bank. They are the one
 * thing in the system that must be *correct* rather than merely plausible,
 * which is precisely why they are not produced by a model.
 */

const base: EconomicsInputs = {
  unitCost: {
    ingredients: 6,
    bottleAndCap: 4,
    label: 1,
    copacking: 3,
    wastagePercent: 10,
  },
  distributorPercent: 10,
  retailerPercent: 20,
  mrpInr: 30,
  fixedMonthlyCostsInr: [
    { item: 'Rent', amount: 8000 },
    { item: 'Labour', amount: 12000 },
  ],
};

describe('computeEconomics', () => {
  it('adds wastage to the unit cost', () => {
    const e = computeEconomics(base);
    expect(e.baseUnitCostInr).toBe(14);
    expect(e.wastageCostInr).toBe(1.4);
    expect(e.totalUnitCostInr).toBe(15.4);
  });

  it('takes trade margins off the selling price at each tier, not off cost', () => {
    const e = computeEconomics(base);
    // MRP 30, shop takes 20% -> shop pays 24
    expect(e.priceToRetailerInr).toBe(24);
    // 24, distributor takes 10% -> we receive 21.60
    expect(e.priceToDistributorInr).toBe(21.6);
  });

  it('computes gross margin from what we actually receive', () => {
    const e = computeEconomics(base);
    expect(e.grossMarginPerUnitInr).toBe(6.2); // 21.60 - 15.40
    expect(e.grossMarginPercent).toBeCloseTo(28.7, 1);
  });

  it('builds a four-rung ladder from cost to MRP', () => {
    const e = computeEconomics(base);
    expect(e.ladder).toHaveLength(4);
    expect(e.ladder.map((r) => r.amountInr)).toEqual([15.4, 21.6, 24, 30]);
    // Each rung must be at least as large as the one below it, or the ladder
    // is upside down and the plan is wrong.
    for (let i = 1; i < e.ladder.length; i++) {
      expect(e.ladder[i].amountInr).toBeGreaterThan(e.ladder[i - 1].amountInr);
    }
  });

  it('rounds break-even up — you cannot sell nine tenths of a bottle', () => {
    const e = computeEconomics(base);
    // 20000 fixed / 6.20 margin = 3225.8 -> 3226
    expect(e.breakEvenUnitsPerMonth).toBe(3226);
  });

  it('states the volume assumption behind the payback figure', () => {
    const e = computeEconomics(base);
    expect(e.assumedMonthlyUnits).toBe(e.breakEvenUnitsPerMonth * 2);
    expect(e.notes.join(' ')).toMatch(/assumption, not a forecast/i);
    expect(e.monthsToRecoverCapital).toBeGreaterThan(0);
  });

  it('gives three payback scenarios, not one headline', () => {
    const e = computeEconomics(base);
    expect(e.scenarios).toHaveLength(3);
    // At break-even, profit is a rounding artefact and payback is effectively
    // never — the module reports null rather than projecting "333,334 months".
    expect(e.scenarios[0].monthsToRecover).toBeNull();
    expect(e.scenarios[2].monthsToRecover).toBeLessThan(
      e.scenarios[1].monthsToRecover!,
    );
  });

  it('refuses to report a payback longer than ten years', () => {
    // A tiny operation: profitable, but Rs 4 lakh takes 134 months to come
    // back at twice break-even. The module reports null rather than a figure
    // nobody should be shown.
    const e = computeEconomics({
      ...base,
      fixedMonthlyCostsInr: [{ item: 'Kitchen rent', amount: 3000 }],
    });
    expect(e.grossMarginPerUnitInr).toBeGreaterThan(0);
    expect(e.monthsToRecoverCapital).toBeNull();
    expect(e.notes.join(' ')).toMatch(/within ten years/);
  });

  it('flags a business that loses money on every bottle instead of hiding it', () => {
    const e = computeEconomics({ ...base, mrpInr: 18 });
    expect(e.grossMarginPerUnitInr).toBeLessThan(0);
    expect(e.notes.join(' ')).toMatch(/loses money on every bottle/i);
    expect(e.breakEvenUnitsPerMonth).toBe(0);
    expect(e.monthsToRecoverCapital).toBeNull();
  });

  it('reads a margin of 0.2 as 20% and says that it did', () => {
    const e = computeEconomics({ ...base, retailerPercent: 0.2 });
    expect(e.priceToRetailerInr).toBe(24);
    expect(e.notes.join(' ')).toMatch(/read as 20%/);
  });

  it('caps an impossible margin rather than propagating it', () => {
    const e = computeEconomics({ ...base, distributorPercent: 400 });
    expect(e.notes.join(' ')).toMatch(/capped at 90%/);
    expect(e.priceToDistributorInr).toBeGreaterThan(0);
  });

  it('defaults starting capital to the founder\'s Rs 4 lakh', () => {
    expect(computeEconomics(base).startingCapitalInr).toBe(400_000);
  });
});

describe('formatInr', () => {
  it('groups digits the Indian way', () => {
    expect(formatInr(400000)).toBe('Rs 4,00,000');
    expect(formatInr(1234567)).toBe('Rs 12,34,567');
    expect(formatInr(30)).toBe('Rs 30');
    expect(formatInr(21.6)).toBe('Rs 21.60');
    expect(formatInr(-5000)).toBe('-Rs 5,000');
  });
});

import { injectComputedFigures } from '../agents/assembler';

/**
 * The one-pager is the audience's only physical takeaway, and a live run put
 * "Rs Rs 30" and "(28.7%)%" on it — the tokens already carry their units and
 * the model prefixed them anyway. The prompt now says so; this makes sure it
 * cannot survive even when the model ignores that.
 */
describe('injectComputedFigures', () => {
  const econ = computeEconomics(base);

  it('substitutes every computed token', () => {
    const src = `<p>{{UNIT_COST}} {{PRICE_TO_DISTRIBUTOR}} {{PRICE_TO_RETAILER}} {{MRP}}
      {{GROSS_MARGIN}} {{BREAK_EVEN_UNITS}} {{MONTHS_TO_RECOVER}}</p>`;
    const { html, substituted } = injectComputedFigures(src, econ);
    expect(substituted).toBe(7);
    expect(html).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it('collapses a duplicated currency prefix the model added', () => {
    const { html } = injectComputedFigures('<td>Rs {{MRP}}</td>', econ);
    expect(html).toBe('<td>Rs 30</td>');
    expect(html).not.toMatch(/Rs\s+Rs/);
  });

  it('handles the rupee sign and INR too', () => {
    expect(injectComputedFigures('<td>₹{{UNIT_COST}}</td>', econ).html).not.toMatch(/₹\s*Rs/);
    expect(injectComputedFigures('<td>INR {{MRP}}</td>', econ).html).toBe('<td>Rs 30</td>');
  });

  it('removes a trailing percent sign after the margin', () => {
    const { html } = injectComputedFigures('<td>{{GROSS_MARGIN}}%</td>', econ);
    expect(html).toMatch(/\(28\.7%\)<\/td>/);
    expect(html).not.toMatch(/%\)%/);
  });

  it('does not duplicate the units already inside a token', () => {
    expect(injectComputedFigures('{{BREAK_EVEN_UNITS}} bottles', econ).html)
      .toMatch(/bottles a month$/);
    expect(injectComputedFigures('{{MONTHS_TO_RECOVER}} months', econ).html)
      .not.toMatch(/months\s+months/);
  });

  it('leaves correct markup untouched', () => {
    const { html } = injectComputedFigures('<td>{{MRP}}</td><td>{{UNIT_COST}}</td>', econ);
    expect(html).toBe('<td>Rs 30</td><td>Rs 15.40</td>');
  });
});
