import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateScenario } from '../public/calculator.mjs';
import { costAtMonth, costTimeline, samePaymentPlan, budgetRoom, lenderQuestions } from '../public/decision-math.mjs';
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.00001, `${actual} should equal ${expected}`);
const scenario = input => ({ ...evaluateScenario({ basePrincipal: 30000, annualRate: 7, months: 60, ...input }), mortgageInsurance: 0 });

test('timeline cost equals payments plus payoff balance and cash fees less original principal', () => {
  for (const financeFees of [false, true]) {
    const s = scenario({ fees: 700, financeFees });
    const at = costAtMonth(s, 24);
    close(at.total, s.payment * 24 + at.balance + s.cashFees - s.basePrincipal);
    close(costAtMonth(s, 0).total, 700);
    assert.equal(costAtMonth(s, 84).balance, 0);
    close(costAtMonth(s, 84).interest, s.totalInterest);
  }
});
test('timeline adds entered mortgage insurance only until the loan is paid off', () => {
  const s = { ...scenario({ months: 36 }), mortgageInsurance: 80 };
  close(costAtMonth(s, 24, true).total - costAtMonth(s, 24, false).total, 1920);
  close(costAtMonth(s, 60, true).insurance, 2880);
});
test('cost comparison detects a lower-rate, higher-fee option crossing over', () => {
  const a = scenario({ annualRate: 8, fees: 0 });
  const b = scenario({ annualRate: 5, fees: 1000 });
  const timeline = costTimeline(a, b);
  assert.equal(timeline.points[0].winner, 'A');
  assert.equal(timeline.points.at(-1).winner, 'B');
  assert.equal(timeline.changes.length, 1);
  const change = timeline.changes[0];
  assert.equal(change.to, 'B');
  assert.ok(timeline.points[change.month].b < timeline.points[change.month].a);
  assert.notEqual(timeline.points[change.month - 1].winner, 'B');
});
test('identical options are equal throughout the timeline', () => {
  const s = scenario({ fees: 400 });
  const timeline = costTimeline(s, s);
  assert.equal(timeline.allEqual, true);
  assert.equal(timeline.changes.length, 0);
});
test('same-budget comparison repays earlier and reconciles the financed fee once', () => {
  const s = scenario({ fees: 600, financeFees: true });
  const accelerated = samePaymentPlan(s, s.payment + 100);
  assert.ok(accelerated.months < s.months);
  assert.ok(accelerated.interest < s.totalInterest);
  close(accelerated.totalPayments, s.principal + accelerated.interest);
  close(accelerated.totalCost, s.basePrincipal + 600 + accelerated.interest);
});
test('same-budget handles 0% and caps the final payment at the amount owed', () => {
  const s = scenario({ basePrincipal: 1000, annualRate: 0, months: 12, fees: 50 });
  const plan = samePaymentPlan(s, 300);
  assert.equal(plan.months, 4);
  assert.equal(plan.totalPayments, 1000);
  assert.equal(plan.totalCost, 1050);
  assert.equal(plan.interest, 0);
});
test('same-budget rejects amounts below the contractual scheduled payment', () => {
  const s = scenario({});
  assert.throws(() => samePaymentPlan(s, s.payment - 1), RangeError);
});
test('budget sketch protects entered savings and applies shocks to take-home income', () => {
  const room = budgetRoom({ income: 5000, otherCosts: 2200, savings: 400, loanPayment: 800, ownership: 300, incomeDrop: 10, extraCosts: 150 });
  assert.equal(room.now, 1300);
  assert.equal(room.incomeAfterDrop, 4500);
  assert.equal(room.whatIf, 650);
  assert.throws(() => budgetRoom({ income: 0, otherCosts: 0, loanPayment: 1 }), RangeError);
});
test('lender questions use actual missing information instead of inventing approval claims', () => {
  const c = { benchmark: false, type: 'home', refinance: true, ownership: [{ provided: false }], options: [{ fees: 0, months: 360, financedFees: 0, insuranceProvided: false }, { fees: 1000, months: 180, financedFees: 1000, insuranceProvided: true }] };
  const questions = lenderQuestions(c, { samePaymentUsed: true });
  assert.ok(questions.some(q => q.includes('mortgage insurance')));
  assert.ok(questions.some(q => q.includes('principal')));
  assert.ok(questions.some(q => q.includes('payoff amount')));
});
test('cash-budget arithmetic reconciles the cent amounts shown in its receipt', () => {
  const result = budgetRoom({ income: 6234.56, otherCosts: 2200, savings: 400, loanPayment: 601.70891, ownership: 0, incomeDrop: 10, extraCosts: 150 });
  assert.equal(result.incomeAfterDrop, 5611.10);
  assert.equal(result.whatIf, 2259.39);
  close(result.whatIf, result.incomeAfterDrop - 2200 - 400 - 601.71 - 150);
});
