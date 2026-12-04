import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCaliforniaComparison} from '../public/california-model.mjs';
import {createComparisonReport} from '../public/comparison-report.mjs';
const createdAt=new Date('2026-12-03T20:00:00Z');
const profile={state:'CA',channel:'direct',navyMembership:'unknown',category:'new',credit:'good',year:2026,mileage:0,price:33000,down:3000,trade:0,term:60,vehicleName:'Sample car'};
const build=(overrides={})=>buildCaliforniaComparison({profile:{...profile,...overrides},mode:'terms',estimateBasis:'credit',secondTerm:48,horizon:36});

test('printable comparison reconciles the same payments, rates and totals as the calculator',()=>{
  const c=build(),report=createComparisonReport(c,{createdAt});
  for(const s of c.scenarios){
    assert.ok(report.includes(s.payment.toLocaleString('en-US',{style:'currency',currency:'USD'})));
    assert.ok(report.includes(s.totalInterest.toLocaleString('en-US',{style:'currency',currency:'USD'})));
    assert.ok(report.includes(s.annualRate.toFixed(2)+'% Industry average loan rate'));
  }
  assert.match(report,/Unknown — not added separately/);assert.match(report,/Experian/);assert.match(report,/Q3 2026/);
});

test('print report excludes private address and household inputs even when present on the comparison',()=>{
  const c=build();Object.assign(c.profile,{address:'PRIVATE STREET 987654',income:918273.64,debt:819273.54,takehome:718273.44});
  c.budget={takehome:618273.34};c.receipt={formattedAddress:'PRIVATE STREET 987654'};
  const html=createComparisonReport(c,{createdAt});
  for(const secret of ['PRIVATE STREET','918273','819273','718273','618273'])assert.ok(!html.includes(secret));
});

test('untrusted offer and vehicle labels print as text rather than HTML',()=>{
  const c=build({vehicleName:'<img src=x onerror=alert(1)>'});c.scenarios[0].name='<script>alert(1)</script>';
  const html=createComparisonReport(c,{createdAt});
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;img/);
});

test('current lender reports retain the actual effective and verification dates without restamping',()=>{
  const c=build();for(const s of c.scenarios){s.basis='daily';s.reference={asOf:'2026-12-01',checkedAt:'2026-12-02T18:30:00Z',status:'stale',termMin:37,termMax:60,url:'https://www.navyfederal.org/loans-cards/auto-loans/auto-rates.html'};}
  const html=createComparisonReport(c,{createdAt});assert.match(html,/Effective 2026-12-01/);assert.match(html,/Last successfully checked 2026-12-02T18:30:00Z/);assert.match(html,/Saved data/);
});

test('refinance reports use the existing balance and preserve explicit zero fees and disclosed rates',()=>{
  const c=build({category:'refinance',balance:20000,currentRate:11,remaining:48,mileage:50000});
  Object.assign(c.scenarios[0],{basis:'quote',feesKnown:true,fees:0,disclosedAPR:0,buyRate:0,quoteDate:'2026-12-03',channel:'direct'});
  const html=createComparisonReport(c,{createdAt});assert.match(html,/Current principal: \$20,000.00/);assert.match(html,/\$0.00 paid upfront/);assert.match(html,/0.00%/);assert.match(html,/Keeping your existing loan/);assert.ok(!html.includes('Out-the-door price:'));
});

test('printing cannot produce an empty or invalidly dated comparison report',()=>{
  assert.throws(()=>createComparisonReport(null));assert.throws(()=>createComparisonReport(build(),{createdAt:'invalid'}));
});
