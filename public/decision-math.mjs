import { calculateLoan } from './calculator.mjs';

export function costAtMonth(option, month, includeMortgageInsurance = false) {
  if (!Number.isInteger(month) || month < 0 || month > 600) throw new RangeError('Choose a whole month from 0 to 600.');
  const paidMonths = Math.min(month, option.months);
  const row = paidMonths ? option.schedule[paidMonths - 1] : null;
  const interest = row?.cumulativeInterest ?? 0;
  const insurance = includeMortgageInsurance ? (option.mortgageInsurance || 0) * paidMonths : 0;
  return { month, paidMonths, interest, fees: option.fees, insurance, total: interest + option.fees + insurance, balance: row?.balance ?? option.principal };
}

export function costTimeline(a, b, includeMortgageInsurance = false, maxMonths = Math.max(a.months, b.months)) {
  if (!Number.isInteger(maxMonths) || maxMonths < 1 || maxMonths > 600) throw new RangeError('Invalid timeline length.');
  const points = [];
  const changes = [];
  let lastWinner = null;
  for (let month = 0; month <= maxMonths; month++) {
    const costA = costAtMonth(a, month, includeMortgageInsurance);
    const costB = costAtMonth(b, month, includeMortgageInsurance);
    const difference = costA.total - costB.total;
    const winner = Math.abs(difference) < 0.005 ? null : difference < 0 ? 'A' : 'B';
    if (winner && lastWinner && winner !== lastWinner) changes.push({ month, from: lastWinner, to: winner });
    if (winner) lastWinner = winner;
    points.push({ month, a: costA.total, b: costB.total, winner });
  }
  return { points, changes, allEqual: points.every(point => point.winner === null), maxMonths };
}

export function samePaymentPlan(option, monthlyPayment) {
  const standard = calculateLoan(option.principal, option.annualRate, option.months);
  if (!Number.isFinite(monthlyPayment) || monthlyPayment + 1e-8 < standard.payment) throw new RangeError('Use a payment at least as large as both scheduled principal-and-interest payments.');
  const r = option.annualRate / 1200;
  let balance = option.principal;
  let interest = 0;
  let totalPayments = 0;
  let months = 0;
  while (balance > 1e-8 && months < option.months) {
    const monthlyInterest = balance * r;
    const paid = Math.min(monthlyPayment, balance + monthlyInterest);
    balance = Math.max(0, balance + monthlyInterest - paid);
    interest += monthlyInterest;
    totalPayments += paid;
    months++;
  }
  if (balance > 0.00001) throw new RangeError('This payment does not repay the loan within its original term.');
  return { months, monthsSaved: option.months - months, interest, interestSaved: Math.max(0, option.totalInterest - interest), totalPayments, totalCost: totalPayments + option.cashFees, monthlyPayment };
}

export function budgetRoom({ income, otherCosts, savings = 0, loanPayment, ownership = 0, incomeDrop = 10, extraCosts = 0 }) {
  const values = [income, otherCosts, savings, loanPayment, ownership, incomeDrop, extraCosts];
  if (!values.every(Number.isFinite) || income <= 0 || [otherCosts, savings, loanPayment, ownership, extraCosts].some(n => n < 0) || incomeDrop < 0 || incomeDrop > 100) throw new RangeError('Use a positive take-home income and non-negative costs. Income change must be 0–100%.');
  // A cash-budget receipt should add up using the cent amounts displayed to the user.
  const cents = value => Math.round((value + Number.EPSILON) * 100);
  const incomeAfterDropCents = Math.round(cents(income) * (1 - incomeDrop / 100));
  const commitmentsCents = cents(otherCosts) + cents(savings) + cents(loanPayment) + cents(ownership);
  return { commitments: commitmentsCents / 100, incomeAfterDrop: incomeAfterDropCents / 100, now: (cents(income) - commitmentsCents) / 100, whatIf: (incomeAfterDropCents - commitmentsCents - cents(extraCosts)) / 100 };
}

export function lenderQuestions(comparison, { samePaymentUsed = false, horizonMonths = comparison.horizon } = {}) {
  const c = comparison;
  const questions = [];
  if (c.benchmark) questions.push('Can you provide a written quote with my actual note rate, APR, term, and itemized costs? This comparison currently uses a dated benchmark.');
  if (c.options.some(option => option.fees === 0)) questions.push('Are the zero fees I entered complete? Please itemize loan costs, points, and any lender credits.');
  if (c.type === 'home' && c.options.some(option => !option.insuranceProvided)) questions.push('Does either loan require mortgage insurance? What is its monthly cost, and when can it end?');
  else if (c.type === 'home') questions.push('When could mortgage insurance end for each option? My timeline currently holds the entered monthly amounts constant until payoff.');
  if (c.options[0].months !== c.options[1].months) questions.push('Can you quote the same repayment term for both options so I can separate rate differences from term differences?');
  if (c.options.some(option => option.financedFees > 0)) questions.push('Which fees are being added to my loan balance, and how much additional interest will they generate?');
  if (samePaymentUsed) questions.push('Will extra payments go directly to principal? Are there prepayment penalties or special instructions?');
  else if (Number.isInteger(horizonMonths) && horizonMonths < Math.max(...c.options.map(option => option.months))) questions.push(`Would any payoff charges apply if I sell, refinance, or repay this loan at month ${horizonMonths}?`);
  if (c.refinance) questions.push('What is the exact payoff amount on my current loan, including any penalties, and which costs apply to switching?');
  if (c.ownership.some(item => !item.provided)) questions.push('Which taxes, insurance, or other ownership expenses are missing from this budget? Help me replace the blanks with actual estimates.');
  if (questions.length < 3) questions.push('How long is this rate quote valid, and which terms or costs could change before signing?');
  return questions;
}
