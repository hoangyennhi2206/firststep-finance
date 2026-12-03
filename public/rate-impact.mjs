import { calculateLoan } from './calculator.mjs';

// Keep the original principal (including financed fees) and term fixed.
export function rateImpact(scenario, percentagePoints) {
  if (!Number.isFinite(percentagePoints) || percentagePoints <= 0 || percentagePoints > 10) throw new RangeError('Choose a rate increase between 0 and 10 percentage points.');
  if (!Number.isFinite(scenario?.annualRate) || scenario.annualRate < 0 || scenario.annualRate > 100) throw new RangeError('A valid original rate is required.');
  const annualRate = scenario.annualRate + percentagePoints;
  if (annualRate > 100) return null;
  const original = calculateLoan(scenario.principal, scenario.annualRate, scenario.months);
  const changed = calculateLoan(scenario.principal, annualRate, scenario.months);
  return {
    originalRate: scenario.annualRate, annualRate, percentagePoints,
    originalPayment: original.payment, payment: changed.payment,
    monthlyIncrease: changed.payment - original.payment,
    extraInterest: changed.totalInterest - original.totalInterest,
    months: scenario.months
  };
}
