import test from 'node:test';
import assert from 'node:assert/strict';
import { RATE_DATA, referenceRate, buildAutoComparison, extraPaymentPlan, monthlyContext } from '../public/auto-model.mjs';

const close = (a,b) => assert.ok(Math.abs(a-b)<.00001,`${a} should equal ${b}`);
const base = changes => ({ category:'new', mode:'estimate', credit:'good', price:30000, down:3000, trade:0, costs:0, horizon:36,
  options:[48,60,72].map(months=>({months,rate:7,fees:500,buyRate:5,financeFees:false})), ...changes });

test('credit references reproduce the published new/used tier values and retain refinance provenance',()=>{
  assert.equal(referenceRate('excellent','new').rate,4.41);
  assert.equal(referenceRate('lower','used').rate,21.62);
  assert.equal(referenceRate('unknown','new').rate,RATE_DATA.average.new);
  assert.equal(referenceRate('fair','refinance').rate,13.93);
  assert.equal(referenceRate('fair','refinance').refinanceProxy,true);
  assert.throws(()=>referenceRate('made-up','new'),RangeError);
});
test('estimate mode never invents buy rates or stacks separate fees on its APR proxy',()=>{
  const c=buildAutoComparison(base());
  for(const s of c.scenarios){assert.equal(s.annualRate,6.15);assert.equal(s.fees,0);assert.equal(s.buyRate,null);assert.equal(s.markup,null);assert.equal(s.feesKnown,false);}
});
test('a shorter term costs less but requires a larger payment at the same reference rate',()=>{
  const c=buildAutoComparison(base());
  assert.ok(c.scenarios[0].payment>c.scenarios[2].payment);
  assert.ok(c.scenarios[0].totalInterest<c.scenarios[2].totalInterest);
  assert.deepEqual(c.lowestCost,[true,false,false]);
  assert.deepEqual(c.lowestRate,[true,true,true]);
});
test('quote mode counts financed fees once and calculates a disclosed buy-rate difference',()=>{
  const input=base({mode:'quotes'}); input.options[0].financeFees=true;
  const c=buildAutoComparison(input),s=c.scenarios[0];
  assert.equal(s.principal,27500);assert.equal(s.cashFees,0);assert.equal(s.markup,2);
  close(s.totalCost,s.basePrincipal+s.fees+s.totalInterest);
  close(s.financingCost,s.fees+s.totalInterest);
});
test('buy rate stays unknown when not disclosed; a disclosed zero rate remains valid',()=>{
  const input=base({mode:'quotes'});input.options[0].buyRate=null;input.options[1].buyRate=0;
  const c=buildAutoComparison(input);
  assert.equal(c.scenarios[0].buyRate,null);assert.equal(c.scenarios[1].buyRate,0);assert.equal(c.scenarios[1].markup,7);
});
test('refinancing compares new interest plus fees against the current schedule at the same horizon',()=>{
  const c=buildAutoComparison(base({category:'refinance',mode:'quotes',balance:20000,currentRate:11,remaining:48}));
  assert.equal(c.basePrincipal,20000);
  close(c.refinanceResults[0].horizonReduction,c.refinanceResults[0].current.horizonInterest-c.scenarios[0].horizonInterest-500);
  assert.ok(c.current.payment>0);
});
test('purchase costs and positive trade-in equity enter principal exactly once',()=>{
  const c=buildAutoComparison(base({costs:2000,trade:4000}));assert.equal(c.basePrincipal,25000);
  assert.throws(()=>buildAutoComparison(base({down:30000})),RangeError);
});
test('extra payments reconcile principal, cap the final payment, and reduce the payoff time',()=>{
  const c=buildAutoComparison(base({mode:'quotes'})),s=c.scenarios[1],plan=extraPaymentPlan(s,100);
  assert.ok(plan.months<s.months);assert.ok(plan.interestSaved>0);
  close(plan.totalPayments,s.principal+plan.interest);
  assert.equal(extraPaymentPlan(s,0).months,s.months);
});
test('missing budget expenses stay missing instead of silently becoming zero',()=>{
  const c=buildAutoComparison(base()),s=c.scenarios[0];
  const missing=monthlyContext({takehome:4000,debt:0,living:2000,running:null},s);
  assert.equal(missing.remaining,null);assert.deepEqual(missing.missing,['car running costs']);
  const present=monthlyContext({takehome:4000,debt:0,living:2000,running:0},s);
  assert.notEqual(present.remaining,null);
});
test('the cash budget sums its displayed cent amounts and does not change rate pricing',()=>{
  const s={payment:601.70891};
  const result=monthlyContext({gross:6000,takehome:4234.56,debt:250,living:2200,running:300},s);
  assert.equal(result.remaining,882.85);close(result.debtRatio,(250+601.70891)/6000*100);
  const one=buildAutoComparison(base({profile:{gross:2000}}));
  const two=buildAutoComparison(base({profile:{gross:20000}}));
  assert.equal(one.scenarios[0].annualRate,two.scenarios[0].annualRate);
});
test('zero-interest quotes and fee-only borrowing costs stay accurate',()=>{
  const input=base({mode:'quotes'});input.options=input.options.map(o=>({...o,rate:0,fees:120,buyRate:0}));
  const c=buildAutoComparison(input);assert.equal(c.scenarios[0].totalInterest,0);assert.equal(c.scenarios[0].financingCost,120);close(c.scenarios[1].payment,450);
});

test('two real quotes can be compared without fabricating a third option',()=>{
  const input=base({mode:'quotes'});input.options=input.options.slice(0,2);
  const result=buildAutoComparison(input);
  assert.equal(result.scenarios.length,2);assert.equal(result.lowestRate.length,2);
  assert.throws(()=>buildAutoComparison({...input,options:input.options.slice(0,1)}),RangeError);
  assert.throws(()=>buildAutoComparison({...input,options:[...input.options,...input.options]}),RangeError);
});
test('an unknown quoted fee is rejected while an explicitly confirmed zero is preserved',()=>{
  const input=base({mode:'quotes'});input.options[0].fees=null;
  assert.throws(()=>buildAutoComparison(input),RangeError);
  input.options[0].fees=0;
  const result=buildAutoComparison(input);
  assert.equal(result.scenarios[0].fees,0);assert.equal(result.scenarios[0].feesKnown,true);
});
test('a lower rate with higher fees can win over a full term but lose over the selected short horizon',()=>{
  const input=base({mode:'quotes',horizon:6});
  input.options=[{months:60,rate:8,fees:0,financeFees:false},{months:60,rate:5,fees:1000,financeFees:false}];
  const short=buildAutoComparison(input),long=buildAutoComparison({...input,horizon:60});
  assert.deepEqual(short.lowestCost,[false,true]);assert.deepEqual(short.lowestAtHorizon,[true,false]);
  assert.deepEqual(long.lowestAtHorizon,[false,true]);
});
test('a custom refinance horizon reconciles new fees and stops accruing after either loan is repaid',()=>{
  const input=base({category:'refinance',mode:'quotes',balance:12000,currentRate:9,remaining:24,horizon:84});
  const result=buildAutoComparison(input);
  for(let i=0;i<result.scenarios.length;i++){
    const scenario=result.scenarios[i];assert.equal(scenario.horizonBalance,0);
    close(scenario.horizonCost,scenario.totalInterest+scenario.fees);
    close(result.refinanceResults[i].horizonReduction,result.current.totalInterest-scenario.financingCost);
  }
});
