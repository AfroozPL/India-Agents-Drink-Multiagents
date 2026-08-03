/**
 * DETERMINISTIC MODULE 1 — THE ARITHMETIC
 * =======================================
 *
 * Agent 4 proposes the input figures. This file computes the results.
 *
 * The reason is not stylistic. Language models are genuinely good at judgement
 * — "a kirana shop will want about 20%" is a reasonable thing to ask a model —
 * and genuinely unreliable at arithmetic, especially chained arithmetic where
 * one slip propagates. A break-even figure that is quietly 30% wrong is worse
 * than no break-even figure at all, because nobody in the room can check it.
 *
 * So: whatever is computable is computed. The Studio then tags every number
 * from this file as `computed`, visually distinct from the model's proposals,
 * because the distinction only teaches anything if the audience can see it.
 *
 * No imports, no I/O, no model. Pure functions, unit-tested.
 */

export interface UnitCostInputs {
  ingredients: number;
  bottleAndCap: number;
  label: number;
  copacking: number;
  wastagePercent: number;
}

export interface EconomicsInputs {
  unitCost: UnitCostInputs;
  distributorPercent: number;
  retailerPercent: number;
  mrpInr: number;
  fixedMonthlyCostsInr: { item: string; amount: number }[];
  startingCapitalInr?: number;
}

export interface MarginRung {
  label: string;
  amountInr: number;
  note: string;
}

export interface Economics {
  /** Cost of one bottle before wastage. */
  baseUnitCostInr: number;
  /** The rupees added by the wastage percentage. */
  wastageCostInr: number;
  /** What one bottle actually costs us, wastage included. */
  totalUnitCostInr: number;

  /** The four rungs, cost at the bottom, MRP at the top. */
  ladder: MarginRung[];

  /** What the retailer pays. MRP less the retailer's cut. */
  priceToRetailerInr: number;
  /** What the distributor pays us. PTR less the distributor's cut. */
  priceToDistributorInr: number;

  /** What we keep per bottle: our receipt less our cost. */
  grossMarginPerUnitInr: number;
  grossMarginPercent: number;

  fixedMonthlyTotalInr: number;
  /** Bottles a month before she makes a rupee. */
  breakEvenUnitsPerMonth: number;
  breakEvenRevenueInr: number;

  startingCapitalInr: number;
  /** Assumed sales volume for the payback figure — stated, never hidden. */
  assumedMonthlyUnits: number;
  monthsToRecoverCapital: number | null;

  /** Payback at three volumes, so the single headline is not the whole story. */
  scenarios: {
    monthlyUnits: number;
    monthlyProfitInr: number;
    monthsToRecover: number | null;
  }[];

  /** Anything the caller should know about how these were derived. */
  notes: string[];
}

const money = (n: number) => Math.round(n * 100) / 100;

/**
 * Ten years. Past this, "payback" is not a number worth projecting.
 *
 * Without this ceiling, a business scraping one rupee of profit a month
 * computes a payback of 333,334 months and the Studio puts that on a wall.
 * It is arithmetically correct and completely useless, which is a good
 * reminder that a deterministic module still has to exercise judgement about
 * what it reports — it just does so in code you can read and test.
 */
const MAX_PAYBACK_MONTHS = 120;

function paybackMonths(capital: number, monthlyProfit: number): number | null {
  if (monthlyProfit <= 0) return null;
  const months = Math.ceil(capital / monthlyProfit);
  return months > MAX_PAYBACK_MONTHS ? null : months;
}

/**
 * Indian FMCG convention, and worth stating because it is the one thing people
 * get wrong: trade margins are taken *off the selling price at that tier*, not
 * added onto the cost. A shop on "20% margin" buys at 80% of MRP — it does not
 * buy at MRP and mark up 20%. Getting this backwards inflates the founder's
 * receipt by several rupees a bottle and makes the whole plan look healthier
 * than it is.
 */
export function computeEconomics(input: EconomicsInputs): Economics {
  const u = input.unitCost;
  const notes: string[] = [];

  const baseUnitCost = u.ingredients + u.bottleAndCap + u.label + u.copacking;
  const wastageCost = baseUnitCost * (u.wastagePercent / 100);
  const totalUnitCost = baseUnitCost + wastageCost;

  const mrp = input.mrpInr;
  const retPct = clampPercent(input.retailerPercent, 'retailer', notes);
  const distPct = clampPercent(input.distributorPercent, 'distributor', notes);

  const priceToRetailer = mrp * (1 - retPct / 100);
  const priceToDistributor = priceToRetailer * (1 - distPct / 100);

  const grossMarginPerUnit = priceToDistributor - totalUnitCost;
  const grossMarginPercent =
    priceToDistributor > 0 ? (grossMarginPerUnit / priceToDistributor) * 100 : 0;

  if (grossMarginPerUnit <= 0) {
    notes.push(
      'At this MRP and these trade margins the founder loses money on every bottle. Either the MRP is too low or the unit cost is too high.',
    );
  }

  const fixedMonthlyTotal = input.fixedMonthlyCostsInr.reduce(
    (sum, c) => sum + c.amount,
    0,
  );

  const breakEvenUnits =
    grossMarginPerUnit > 0 ? Math.ceil(fixedMonthlyTotal / grossMarginPerUnit) : Infinity;

  const startingCapital = input.startingCapitalInr ?? 400_000;

  // The payback figure needs a sales volume, and the model was not asked for
  // one. Rather than invent a number silently, we assume twice break-even and
  // say so — and we show three scenarios so the headline is not mistaken for a
  // forecast. An assumption you can see is not the same thing as a guess.
  const assumedMonthlyUnits = Number.isFinite(breakEvenUnits) ? breakEvenUnits * 2 : 0;
  notes.push(
    'Payback assumes she sells twice her break-even volume each month. That is an assumption, not a forecast.',
  );

  const scenarioVolumes = Number.isFinite(breakEvenUnits)
    ? [breakEvenUnits, breakEvenUnits * 2, breakEvenUnits * 3]
    : [];

  const scenarios = scenarioVolumes.map((units) => {
    const monthlyProfit = units * grossMarginPerUnit - fixedMonthlyTotal;
    return {
      monthlyUnits: units,
      monthlyProfitInr: money(monthlyProfit),
      monthsToRecover: paybackMonths(startingCapital, monthlyProfit),
    };
  });

  const headlineProfit = assumedMonthlyUnits * grossMarginPerUnit - fixedMonthlyTotal;
  const monthsToRecover = paybackMonths(startingCapital, headlineProfit);
  if (headlineProfit > 0 && monthsToRecover === null) {
    notes.push(
      `At twice break-even this does not recover the ${formatInr(startingCapital)} within ten years.`,
    );
  }

  const ladder: MarginRung[] = [
    {
      label: 'What one bottle costs us',
      amountInr: money(totalUnitCost),
      note: `includes ${u.wastagePercent}% wastage`,
    },
    {
      label: 'What the distributor pays us',
      amountInr: money(priceToDistributor),
      note: `we keep Rs ${money(grossMarginPerUnit)} of this`,
    },
    {
      label: 'What the shop pays the distributor',
      amountInr: money(priceToRetailer),
      note: `distributor takes ${distPct}%`,
    },
    {
      label: 'What the mother pays (MRP)',
      amountInr: money(mrp),
      note: `shop takes ${retPct}%`,
    },
  ];

  return {
    baseUnitCostInr: money(baseUnitCost),
    wastageCostInr: money(wastageCost),
    totalUnitCostInr: money(totalUnitCost),
    ladder,
    priceToRetailerInr: money(priceToRetailer),
    priceToDistributorInr: money(priceToDistributor),
    grossMarginPerUnitInr: money(grossMarginPerUnit),
    grossMarginPercent: money(grossMarginPercent),
    fixedMonthlyTotalInr: money(fixedMonthlyTotal),
    breakEvenUnitsPerMonth: Number.isFinite(breakEvenUnits) ? breakEvenUnits : 0,
    breakEvenRevenueInr: Number.isFinite(breakEvenUnits)
      ? money(breakEvenUnits * priceToDistributor)
      : 0,
    startingCapitalInr: startingCapital,
    assumedMonthlyUnits,
    monthsToRecoverCapital: monthsToRecover,
    scenarios,
    notes,
  };
}

/**
 * Models occasionally emit a margin as `0.2` meaning 20%, or as `120` meaning
 * nonsense. Rather than propagate either into the ladder, correct what is
 * obviously a unit error and refuse what is not — and record what we did, so
 * the correction appears on screen instead of happening invisibly.
 */
function clampPercent(value: number, which: string, notes: string[]): number {
  if (value > 0 && value < 1) {
    notes.push(`The ${which} margin arrived as ${value}; read as ${value * 100}%.`);
    return value * 100;
  }
  if (value < 0) {
    notes.push(`The ${which} margin arrived negative (${value}); treated as 0%.`);
    return 0;
  }
  if (value > 90) {
    notes.push(`The ${which} margin arrived as ${value}%, which is not real; capped at 90%.`);
    return 90;
  }
  return value;
}

export function formatInr(n: number): string {
  // Indian digit grouping: 1,00,000 rather than 100,000. Getting this wrong in
  // front of an Indian audience is a small thing that reads as carelessness.
  const neg = n < 0;
  const [whole, frac] = Math.abs(n).toFixed(2).split('.');
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest
    ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3
    : last3;
  const decimals = frac === '00' ? '' : `.${frac}`;
  return `${neg ? '-' : ''}Rs ${grouped}${decimals}`;
}
