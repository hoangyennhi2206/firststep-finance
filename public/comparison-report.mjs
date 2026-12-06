import {RATE_EVIDENCE,rateKindLabel} from './rate-evidence.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value);
const percent=value=>Number(value).toFixed(2)+'%';
const names={new:'New car',used:'Used car',refinance:'Refinance'};
const channel=value=>value==='dealer'?'Dealer-arranged':'Direct lender';

// Reports deliberately whitelist loan fields. Household budgets and street addresses never enter the output.
export function createComparisonReport(comparison,{createdAt=new Date()}={}){
  if(!comparison?.profile||comparison.scenarios?.length!==2)throw new Error('Create a comparison before printing.');
  const c=comparison,p=c.profile;
  const row=(label,values)=>`<tr><th scope="row">${escape(label)}</th>${values.map(value=>`<td>${escape(value)}</td>`).join('')}</tr>`;
  const rows=[
    ['Starting loan balance',s=>money(s.principal)],
    ['Loan length',s=>s.months+' months'],
    ['Rate used',s=>(s.basis==='quote'?'':'Approx. ')+percent(s.annualRate)+(' '+(s.basis==='bank'?s.reference.rateType:rateKindLabel(s.basis)))],
    ['Monthly loan payment',s=>money(s.payment)],
    ['Total loan payments',s=>money(s.totalPayments)],
    ['Total interest',s=>money(s.totalInterest)],
    ['Lender loan fees',s=>s.feesKnown?money(s.fees)+(s.financedFees?' financed':' paid upfront'):'Unknown — not added separately'],
    ['Financed loan fees',s=>money(s.financedFees)],
    ['Upfront loan fees',s=>money(s.cashFees)],
    ['Disclosed APR',s=>s.disclosedAPR==null?'Not supplied':percent(s.disclosedAPR)],
    ['Disclosed dealer buy rate',s=>s.buyRate==null?'Not supplied':percent(s.buyRate)]
  ];
  const sources=c.scenarios.map(s=>{
    const r=s.reference||{};
    const description=s.basis==='quote'
      ?`Your written offer · ${channel(s.channel)} · quote dated ${s.quoteDate||'not supplied'}. Figures entered by you; not independently verified.`
      :s.basis==='bank'?`Bank of America California advertisement · no membership · no Rewards discount. Published example: 60 months. ${r.reason} Checked ${r.checkedAt}. APR is an approximate payment rate; unquoted fees remain unknown.`:s.basis==='tier'?`Santa Cruz Community Credit Union published credit-tier APR · direct purchase schedule · FICO ${r.scoreRange} · ${s.months} months · borrowing-to-value ${r.ltv.toFixed(1)}% (limit ${r.maxLtv}%). Source checked ${r.checkedAt}. Conditional standard schedule; payments use APR as an approximation and fees are unknown.`:s.basis==='credit'
        ?`Industry report · Experian · ${r.period||'quarterly reference'} · ${r.scoreModel||'see report'}. Reported average loan rate; fee-inclusive APR not supplied. Not a personalized California rate.${p.category==='refinance'?' Used-car purchase data is a refinance planning proxy.':''}`
        :`Navy Federal advertised minimum · direct application · ${r.termMin}–${r.termMax} months. Effective ${r.asOf||'not supplied'}. Last successfully checked ${r.checkedAt||'not supplied'}. ${r.status==='stale'?'Saved data; a current-day check has not succeeded. ':''}Membership eligibility, excellent credit, and vehicle rules apply.`;
    return `<li><strong>${escape(s.name)}:</strong> ${escape(description)}${r.url?`<br>Source: ${escape(r.url)}`:''}</li>`;
  }).join('');
  const generated=new Date(createdAt);
  if(!Number.isFinite(generated.getTime()))throw new Error('Invalid report date.');
  return `<header class="report-heading"><p>FIRSTSTEP FINANCE · CALIFORNIA</p><h1>Your car-loan comparison</h1><p>Prepared ${escape(generated.toLocaleString('en-US',{timeZone:'America/Los_Angeles'}))} Pacific · Educational planning, not a loan offer.</p></header>
  <p><strong>${escape(names[p.category]||'Car loan')}</strong>${p.vehicleName?' · '+escape(p.vehicleName):''} · ${escape(channel(p.channel))}</p>
  <p>${c.refinance?`Current principal: ${money(p.balance)} · Current note rate: ${percent(p.currentRate)} · ${p.remaining} payments remaining.`:`Out-the-door price: ${money(p.price)} · Down payment: ${money(p.down)} · Positive trade equity: ${money(p.trade)}.`}</p>
  <p>Base amount before new lender loan fees: <strong>${money(c.basePrincipal)}</strong>.</p>
  <table><caption>Payment, interest, and fees for each option</caption><thead><tr><th scope="col">Compare the whole loan</th>${c.scenarios.map(s=>`<th scope="col">${escape(s.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,get])=>row(label,c.scenarios.map(get))).join('')}</tbody></table>
  ${c.refinance?`<p>Keeping your existing loan: approximately ${money(c.current.payment)} per month and ${money(c.current.totalInterest)} remaining interest. Compare new fees and the remaining term before refinancing.</p>`:''}
  <h2>Where the rates came from</h2><ul>${sources}</ul>
  <p>Government guidance: <a href="${RATE_EVIDENCE.credit}">CFPB credit scores</a> · <a href="${RATE_EVIDENCE.advertised}">CFPB published rates and quotes</a>. The government guidance is separate from industry data and lender advertisements; it does not endorse this comparison.</p>
  <h2>Before you sign</h2><ol><li>Ask for the itemized out-the-door total and check optional add-ons.</li><li>Confirm the note rate, disclosed APR, fees, amount financed, term, and total payments in writing.</li><li>Compare a bank or credit union offer and ask about prepayment charges.</li></ol>
  <p class="report-notes">Fixed-rate monthly amortization. APR-based payments are approximate. Loan payments exclude down payment, upfront loan fees, insurance, fuel, maintenance, and other ownership costs. Unknown charges are not assumed free; they can change the comparison. Actual lender disclosures and daily-interest rounding may differ.</p>
  <p class="report-notes">Street address, income, debt, and household-budget entries are excluded. This report contains loan information; share it only as you choose. firststep-finance-california.onrender.com</p>`;
}
