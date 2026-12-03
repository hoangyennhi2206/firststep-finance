import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLoan, refinanceBreakEven } from '../public/calculator.mjs';
test('standard amortization agrees with an independently known loan payment', () => {
  const loan = calculateLoan(100000, 6, 360, 1000);
  assert.ok(Math.abs(loan.payment - 599.550525) < 0.00001);
  assert.ok(Math.abs(loan.totalCost - (loan.payment * 360 + 1000)) < 0.00001);
});
test('zero interest and an upfront fee do not change principal payments', () => {
  assert.deepEqual(calculateLoan(12000, 0, 12, 200), { payment: 1000, totalInterest: 0, totalCost: 12200, financingCost: 200 });
});
test('a lower payment over a longer term can cost more in total', () => {
  const shorter = calculateLoan(30000, 7, 36);
  const longer = calculateLoan(30000, 7, 72);
  assert.ok(longer.payment < shorter.payment);
  assert.ok(longer.totalInterest > shorter.totalInterest);
});
test('invalid input cannot produce misleading results', () => {
  for (const args of [[0, 5, 60], [1000, -1, 60], [1000, 5, 0], [1000, 5, 1.5], [NaN, 5, 60], [1000, 5, 60, -1]]) assert.throws(() => calculateLoan(...args), RangeError);
});
test('refinancing break-even handles fees and no monthly savings', () => {
  assert.equal(refinanceBreakEven(650, 600, 600), 12);
  assert.equal(refinanceBreakEven(650, 600, 0), 0);
  assert.equal(refinanceBreakEven(600, 650, 600), null);
  assert.equal(refinanceBreakEven(600, 600, 600), null);
});
