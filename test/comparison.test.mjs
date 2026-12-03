import test from 'node:test';
import assert from 'node:assert/strict';
import { amortizationSchedule, purchasePrincipal, evaluateScenario, evaluateRefinance, calculateLoan } from '../public/calculator.mjs';
import { benchmarkFor, snapshotAgeDays } from '../public/rates.mjs';
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} should equal ${b}`);

test('purchase principal accounts for trade-in equity and financed purchase taxes exactly once', () => {
  assert.equal(purchasePrincipal({ price: 35000, down: 5000, trade: 3000, financedPurchaseCosts: 2100 }), 29100);
  assert.throws(() => purchasePrincipal({ price: 10000, down: 8000, trade: 2000 }), RangeError);
  assert.throws(() => purchasePrincipal({ price: 10000, trade: -1000 }), RangeError);
});

test('amortization repays principal completely and reconciles with loan totals', () => {
  const schedule = amortizationSchedule(280000, 7.24, 360);
  const loan = calculateLoan(280000, 7.24, 360);
  assert.equal(schedule.length, 360);
  assert.equal(schedule.at(-1).balance, 0);
  close(schedule.reduce((sum, row) => sum + row.principalPaid, 0), 280000);
  close(schedule.reduce((sum, row) => sum + row.interest, 0), loan.totalInterest);
  close(schedule.reduce((sum, row) => sum + row.payment, 0), loan.totalCost);
  close(schedule[0].interest, 280000 * 0.0724 / 12);
});

test('zero-rate schedules and fees paid upfront versus financed do not double-count fees', () => {
  const common = { basePrincipal: 12000, annualRate: 0, months: 12, fees: 600, horizonMonths: 6, down: 2000 };
  const cash = evaluateScenario(common);
  const financed = evaluateScenario({ ...common, financeFees: true });
  assert.equal(cash.payment, 1000);
  assert.equal(financed.payment, 1050);
  assert.equal(cash.totalCost, 12600);
  assert.equal(financed.totalCost, 12600);
  assert.equal(cash.cashAtStart, 2600);
  assert.equal(financed.cashAtStart, 2000);
  assert.equal(cash.horizonCost, 600);
  assert.equal(financed.horizonCost, 600);
});

test('horizon cost includes payoff balance so a longer term cannot hide outstanding principal', () => {
  for (const financeFees of [false, true]) {
    const scenario = evaluateScenario({ basePrincipal: 30000, annualRate: 7.54, months: 60, fees: 750, financeFees, horizonMonths: 24 });
    const payments = scenario.schedule.slice(0, 24).reduce((sum, row) => sum + row.payment, 0);
    close(scenario.horizonCost, payments + scenario.horizonBalance + scenario.cashFees - 30000);
    const afterPayoff = evaluateScenario({ basePrincipal: 30000, annualRate: 7.54, months: 60, fees: 750, financeFees, horizonMonths: 84 });
    assert.equal(afterPayoff.horizonBalance, 0);
    close(afterPayoff.horizonCost, afterPayoff.totalInterest + 750);
  }
});

test('financing fees increases both principal and interest; ownership costs affect budget only', () => {
  const common = { basePrincipal: 30000, annualRate: 7, months: 60, fees: 1000, horizonMonths: 36 };
  const cash = evaluateScenario(common);
  const financed = evaluateScenario({ ...common, financeFees: true, monthlyOwnership: 250 });
  assert.equal(financed.principal, 31000);
  assert.ok(financed.totalInterest > cash.totalInterest);
  close(financed.monthlyBudget, financed.payment + 250);
  close(financed.totalCost, financed.payment * 60);
});

test('refinancing may reduce the payment while increasing full remaining loan outlay', () => {
  const next = evaluateScenario({ basePrincipal: 25000, annualRate: 7.5, months: 84, fees: 500, horizonMonths: 36 });
  const comparison = evaluateRefinance({ balance: 25000, currentRate: 8.5, remainingMonths: 36 }, next);
  assert.ok(comparison.monthlyReduction > 0);
  assert.ok(comparison.lifetimeReduction < 0);
  close(comparison.lifetimeReduction, comparison.current.totalCost - next.totalCost);
  assert.equal(comparison.simpleBreakEvenMonths, Math.ceil(500 / comparison.monthlyReduction));
});

test('unverified terms do not silently receive a made-up market rate', () => {
  assert.throws(() => benchmarkFor('home', 240), RangeError);
  assert.throws(() => benchmarkFor('car', 36), RangeError);
  assert.equal(benchmarkFor('car', 60).kind, 'APR');
  assert.equal(benchmarkFor('home', 180).kind, 'interest rate');
  assert.equal(snapshotAgeDays('2026-11-11'), 8);
});
