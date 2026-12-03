// Descriptive payment ratios only. No lender qualification rules or APR adjustments.
export function incomePaymentContext({gross,debt=null},scenarios) {
  if(gross===null||gross===undefined||gross==='')return null;
  if(!Number.isFinite(gross)||gross<=0||gross>10000000)throw new RangeError('Enter valid monthly income before tax.');
  const hasDebt=debt!==null&&debt!==undefined&&debt!=='';
  if(hasDebt&&(!Number.isFinite(debt)||debt<0||debt>10000000))throw new RangeError('Enter valid monthly debt payments.');
  if(!Array.isArray(scenarios)||scenarios.length===0)throw new RangeError('Compare a loan first.');
  return scenarios.map(scenario=>{
    if(!Number.isFinite(scenario.payment)||scenario.payment<0)throw new RangeError('A valid monthly payment is required.');
    return {paymentShare:scenario.payment/gross*100,combinedShare:hasDebt?(scenario.payment+debt)/gross*100:null};
  });
}
