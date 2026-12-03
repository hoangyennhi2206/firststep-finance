export function calculateLoan(principal, annualRate, months, upfrontFee = 0) {
  if (![principal, annualRate, months, upfrontFee].every(Number.isFinite) || principal <= 0 || annualRate < 0 || annualRate > 100 || months < 1 || !Number.isInteger(months) || upfrontFee < 0) throw new RangeError('Please enter valid loan details.');
  const r = annualRate / 1200;
  const payment = r === 0 ? principal / months : principal * r / -Math.expm1(-months * Math.log1p(r));
  const totalInterest = Math.max(0, payment * months - principal);
  return { payment, totalInterest, totalCost: payment * months + upfrontFee, financingCost: totalInterest + upfrontFee };
}
export function refinanceBreakEven(currentPayment, newPayment, fee) {
  return currentPayment > newPayment ? Math.ceil(fee / (currentPayment - newPayment)) : null;
}

export function amortizationSchedule(principal, annualRate, months) {
  const { payment } = calculateLoan(principal, annualRate, months);
  let balance = principal;
  let cumulativeInterest = 0;
  const schedule = [];
  for (let month = 1; month <= months; month++) {
    const openingBalance = balance;
    const interest = openingBalance * annualRate / 1200;
    const paid = month === months ? openingBalance + interest : Math.min(payment, openingBalance + interest);
    const principalPaid = paid - interest;
    balance = Math.max(0, openingBalance - principalPaid);
    cumulativeInterest += interest;
    schedule.push({ month, openingBalance, payment: paid, interest, principalPaid, balance, cumulativeInterest });
  }
  return schedule;
}

export function purchasePrincipal({ price, down = 0, trade = 0, financedPurchaseCosts = 0 }) {
  if (![price, down, trade, financedPurchaseCosts].every(Number.isFinite) || price <= 0 || [down, trade, financedPurchaseCosts].some(n => n < 0)) throw new RangeError('Enter valid purchase amounts.');
  if (down + trade >= price + financedPurchaseCosts) throw new RangeError('Your down payment and trade-in must be less than the price plus financed purchase costs.');
  return price + financedPurchaseCosts - down - trade;
}

export function evaluateScenario({ basePrincipal, annualRate, months, fees = 0, financeFees = false, monthlyOwnership = 0, horizonMonths = 36, down = 0 }) {
  if (![fees, monthlyOwnership, down, horizonMonths].every(Number.isFinite) || fees < 0 || monthlyOwnership < 0 || down < 0 || !Number.isInteger(horizonMonths) || horizonMonths < 1 || horizonMonths > 600) throw new RangeError('Enter valid fees, ownership costs, and comparison period.');
  if (!Number.isFinite(basePrincipal) || basePrincipal <= 0) throw new RangeError('The loan amount must be greater than zero.');
  const financedFees = financeFees ? fees : 0;
  const cashFees = financeFees ? 0 : fees;
  const principal = basePrincipal + financedFees;
  const loan = calculateLoan(principal, annualRate, months, cashFees);
  const schedule = amortizationSchedule(principal, annualRate, months);
  const atHorizon = schedule[Math.min(horizonMonths, months) - 1];
  return {
    ...loan, principal, basePrincipal, financedFees, cashFees, fees, annualRate, months, schedule,
    financingCost: loan.totalInterest + fees,
    monthlyOwnership,
    monthlyBudget: loan.payment + monthlyOwnership,
    cashAtStart: down + cashFees,
    horizonMonths,
    horizonInterest: atHorizon.cumulativeInterest,
    horizonCost: atHorizon.cumulativeInterest + fees,
    horizonBalance: atHorizon.balance,
    firstMonthInterest: schedule[0].interest,
    firstMonthPrincipal: schedule[0].principalPaid
  };
}

export function evaluateRefinance({ balance, currentRate, remainingMonths }, next) {
  const loan = calculateLoan(balance, currentRate, remainingMonths);
  const horizon = next.horizonMonths ?? remainingMonths;
  const schedule = amortizationSchedule(balance, currentRate, remainingMonths);
  const atHorizon = schedule[Math.min(horizon, remainingMonths) - 1];
  const current = { ...loan, horizonInterest: atHorizon.cumulativeInterest, horizonBalance: atHorizon.balance };
  const monthlyReduction = current.payment - next.payment;
  return {
    current,
    monthlyReduction,
    lifetimeReduction: current.totalCost - next.totalCost,
    horizonReduction: current.horizonInterest - next.horizonCost,
    simpleBreakEvenMonths: refinanceBreakEven(current.payment, next.payment, next.fees)
  };
}
