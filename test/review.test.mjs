import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStore } from '../public/drafts.mjs';
import { evaluateScenario, evaluateRefinance } from '../public/calculator.mjs';
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.00001);

test('category drafts preserve blank values and are isolated from other categories', () => {
  const store = createDraftStore();
  store.saveCategory('home', { fields: { price: '380000', 'rate-method': 'quote', 'home-insurance': '' }, ownershipOpen: true });
  store.saveCategory('new-car', { fields: { price: '42000' }, ownershipOpen: false });
  assert.equal(store.readCategory('home').fields.price, '380000');
  assert.equal(store.readCategory('home').fields['home-insurance'], '');
  assert.equal(store.readCategory('home').ownershipOpen, true);
  assert.equal(store.readCategory('new-car').fields.price, '42000');
});

test('benchmark drafts cannot overwrite quoted rates and financed fees', () => {
  const store = createDraftStore();
  store.savePricing('new-car', 'quote', { rate: '6.875', fees: '500', method: 'financed' });
  store.savePricing('new-car', 'benchmark', { rate: '7.54', fees: '0', method: 'upfront' });
  assert.deepEqual(store.readPricing('new-car', 'quote'), { rate: '6.875', fees: '500', method: 'financed' });
  const draft = store.readPricing('new-car', 'quote');
  draft.fees = '99999';
  assert.equal(store.readPricing('new-car', 'quote').fees, '500');
});

test('reset clears only the selected category and both of its pricing modes', () => {
  const store = createDraftStore();
  for (const category of ['home', 'refinance-home']) {
    store.saveCategory(category, { price: '1000' });
    store.savePricing(category, 'quote', { rate: '7' });
    store.savePricing(category, 'benchmark', { rate: '7.24' });
  }
  store.clearCategory('home');
  assert.equal(store.readCategory('home'), undefined);
  assert.equal(store.readPricing('home', 'quote'), undefined);
  assert.equal(store.readPricing('home', 'benchmark'), undefined);
  assert.equal(store.readPricing('refinance-home', 'quote').rate, '7');
});

test('refinance horizon compares accrued interest plus all new fees, including financed fees', () => {
  for (const financeFees of [false, true]) {
    const next = evaluateScenario({ basePrincipal: 25000, annualRate: 7.5, months: 84, fees: 500, financeFees, horizonMonths: 24 });
    const result = evaluateRefinance({ balance: 25000, currentRate: 8.5, remainingMonths: 36 }, next);
    const oldInterestByCashFlow = result.current.payment * 24 + result.current.horizonBalance - 25000;
    close(result.current.horizonInterest, oldInterestByCashFlow);
    close(result.horizonReduction, oldInterestByCashFlow - next.horizonCost);
    assert.ok(result.monthlyReduction > 0);
  }
});

test('refinance horizon stops accruing interest on a loan that is already paid off', () => {
  const next = evaluateScenario({ basePrincipal: 10000, annualRate: 6, months: 60, horizonMonths: 48 });
  const result = evaluateRefinance({ balance: 10000, currentRate: 8, remainingMonths: 24 }, next);
  assert.equal(result.current.horizonBalance, 0);
  close(result.current.horizonInterest, result.current.totalInterest);
  close(result.horizonReduction, result.current.totalInterest - next.horizonCost);
});
