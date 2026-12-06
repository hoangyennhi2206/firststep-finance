import { calculateLoan, purchasePrincipal, evaluateScenario, evaluateRefinance } from './calculator.mjs';
import { samePaymentPlan } from './decision-math.mjs';
import { currentReference } from './current-reference.mjs';
import {validateCreditSnapshot,quarterNumber} from './credit-reference.mjs';

export let RATE_DATA = Object.freeze({
  period: 'Q3 2026', published: 'December 3, 2026', verified: 'December 4, 2026',
  source: 'Experian', scoreModel: 'VantageScore 4.0',
  url: 'https://www.experian.com/content/dam/noindex/na/us/automotive/finance-trends/2026/experian-safm-q3-2026.pdf#page=46',
  announcementUrl: 'https://www.experianplc.com/newsroom/press-releases/2026/car-segment-gains-ground-in-new-vehicle-financing-in-q3-2026--ac',
  sourceType:'Industry report', rateMeasure:'Reported average loan rate', governmentSource:false,
  average: { new: 6.36, used: 11.16 },
  tiers: {
    excellent: { label: '781–850', new: 4.37, used: 6.36 },
    good: { label: '661–780', new: 6.20, used: 8.85 },
    fair: { label: '601–660', new: 9.87, used: 13.95 },
    rebuilding: { label: '501–600', new: 13.69, used: 19.04 },
    lower: { label: '300–500', new: 16.31, used: 21.54 }
  }
});
export const BASELINE_RATE_DATA=RATE_DATA;
export function acceptCreditSnapshot(input,now=new Date()){
  const next=validateCreditSnapshot(input,{now,previous:RATE_DATA.schemaVersion?RATE_DATA:null});
  if(quarterNumber(next.period)<quarterNumber(RATE_DATA.period))throw Error('Older report rejected.');
  const changed=JSON.stringify([next.period,next.average,next.tiers])!==JSON.stringify([RATE_DATA.period,RATE_DATA.average,RATE_DATA.tiers]);
  Object.values(next.tiers).forEach(Object.freeze);Object.freeze(next.tiers);Object.freeze(next.average);Object.freeze(next.pages);RATE_DATA=Object.freeze(next);return changed;
}

export function referenceRate(credit, category, data=RATE_DATA) {
  if (!['new', 'used', 'refinance'].includes(category)) throw new RangeError('Choose a loan category.');
  if (!['unknown','no-history'].includes(credit) && !Object.hasOwn(data.tiers, credit)) throw new RangeError('Choose a credit-score range.');
  const kind = category === 'new' ? 'new' : 'used';
  return { rate: (data.tiers[credit] || data.average)[kind], proxy: true, noHistory:credit==='no-history', refinanceProxy: category === 'refinance', scoreRange: data.tiers[credit]?.label || 'all credit scores', kind };
}

const numberIn = (value, name, min, max, integer = false) => {
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new RangeError(`Enter a valid ${name}.`);
  return value;
};

export function buildAutoComparison(input) {
  const { category, mode, options, credit, horizon = 36 } = input;
  const daily = mode === 'estimate' && input.referenceBasis === 'daily';
  const reference = daily ? currentReference(input.currentRates, category, options?.[0]?.months, input.refinanceKind) : referenceRate(credit, category);
  if (!['estimate', 'quotes'].includes(mode)) throw new RangeError('Choose reference estimates or written quotes.');
  if (!Array.isArray(options) || options.length < 2 || options.length > 3) throw new RangeError('Provide two or three comparison scenarios.');
  numberIn(horizon, 'planning horizon', 1, 120, true);
  const refinance = category === 'refinance';
  let basePrincipal;
  if (refinance) {
    basePrincipal = numberIn(input.balance, 'current loan balance', 1, 2000000);
    numberIn(input.currentRate, 'current interest rate', 0, 100);
    numberIn(input.remaining, 'remaining payments', 1, 120, true);
  } else {
    numberIn(input.price, 'vehicle price', 1, 2000000);
    ['down', 'trade', 'costs'].forEach(key => numberIn(input[key] ?? 0, key, 0, 2000000));
    basePrincipal = purchasePrincipal({ price: input.price, down: input.down, trade: input.trade, financedPurchaseCosts: input.costs });
  }
  const scenarios = options.map((option, index) => {
    numberIn(option.months, 'loan term', 12, 84, true);
    const annualRate = mode === 'estimate' ? (daily ? currentReference(input.currentRates, category, option.months, input.refinanceKind).rate : reference.rate) : numberIn(option.rate, 'note interest rate', 0, 100);
    // Cohort APR already includes some borrowing charges. Never add invented fees to it.
    const fees = mode === 'estimate' ? 0 : numberIn(option.fees, 'loan fees', 0, 100000);
    const buyRate = mode === 'quotes' && option.buyRate != null ? numberIn(option.buyRate, 'disclosed buy rate', 0, 100) : null;
    const scenario = evaluateScenario({ basePrincipal, annualRate, months: option.months, fees, financeFees: mode === 'quotes' && option.financeFees, horizonMonths: horizon, down: refinance ? 0 : input.down });
    return { ...scenario, name: `Option ${String.fromCharCode(65 + index)}`, buyRate, markup: buyRate == null ? null : annualRate - buyRate, proxy: mode === 'estimate', feesKnown: mode === 'quotes' };
  });
  const minCost = Math.min(...scenarios.map(s => s.financingCost));
  const minHorizonCost = Math.min(...scenarios.map(s => s.horizonCost));
  const minRate = Math.min(...scenarios.map(s => s.annualRate));
  return { ...input, refinance, basePrincipal, reference, scenarios, lowestCost: scenarios.map(s => s.financingCost - minCost < 0.005), lowestAtHorizon: scenarios.map(s => s.horizonCost - minHorizonCost < 0.005), lowestRate: scenarios.map(s => s.annualRate - minRate < 0.00001), current: refinance ? calculateLoan(input.balance, input.currentRate, input.remaining) : null,
    refinanceResults: refinance ? scenarios.map(s => evaluateRefinance({ balance: input.balance, currentRate: input.currentRate, remainingMonths: input.remaining }, s)) : null };
}

export function extraPaymentPlan(scenario, extra) {
  numberIn(extra, 'extra monthly payment', 0, 10000);
  return samePaymentPlan(scenario, scenario.payment + extra);
}

export function monthlyContext(profile, scenario) {
  const supplied = value => value !== null && value !== undefined && value !== '';
  for (const key of ['gross', 'debt', 'takehome', 'living', 'running']) if (supplied(profile[key])) numberIn(profile[key], key, ['gross', 'takehome'].includes(key) ? 0.01 : 0, 10000000);
  const debtRatio = supplied(profile.gross) && supplied(profile.debt) ? (profile.debt + scenario.payment) / profile.gross * 100 : null;
  const missing = [['takehome', 'take-home income'], ['debt', 'other debt payments'], ['living', 'living costs and savings'], ['running', 'car running costs']].filter(([key]) => !supplied(profile[key])).map(([, label]) => label);
  const cents = n => Math.round((n + Number.EPSILON) * 100);
  const remaining = missing.length ? null : (cents(profile.takehome) - cents(profile.debt) - cents(profile.living) - cents(profile.running) - cents(scenario.payment)) / 100;
  return { debtRatio, remaining, missing };
}
