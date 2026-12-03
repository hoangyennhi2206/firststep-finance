import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLoan, evaluateScenario } from '../public/calculator.mjs';
import { rateImpact } from '../public/rate-impact.mjs';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<0.000001,`${actual} should equal ${expected}`);
const scenario=(changes={})=>evaluateScenario({basePrincipal:27000,annualRate:5,months:60,fees:0,financeFees:false,...changes});

test('one percentage point means 5% to 6%, holding principal and term fixed',()=>{
 const original=scenario(),impact=rateImpact(original,1),expected=calculateLoan(27000,6,60);
 assert.equal(impact.annualRate,6);close(impact.payment,expected.payment);
 close(impact.monthlyIncrease,expected.payment-original.payment);
 close(impact.extraInterest,impact.monthlyIncrease*60);
});
test('financed fees are included in the fixed principal exactly once',()=>{
 const original=scenario({basePrincipal:20000,fees:1000,financeFees:true}),impact=rateImpact(original,1);
 assert.equal(original.principal,21000);close(impact.payment,calculateLoan(21000,6,60).payment);
 close(impact.extraInterest,calculateLoan(21000,6,60).totalInterest-original.totalInterest);
});
test('cash fees do not change the rate-impact principal or get added again',()=>{
 const original=scenario({fees:750}),impact=rateImpact(original,2);
 close(impact.payment,calculateLoan(27000,7,60).payment);
 assert.equal(original.cashFees,750);
});
test('a zero-interest original loan and a fractional-point increase calculate correctly',()=>{
 const original=scenario({annualRate:0,months:36}),impact=rateImpact(original,0.5);
 close(impact.originalPayment,750);close(impact.payment,calculateLoan(27000,0.5,36).payment);
 assert.ok(impact.extraInterest>0);
});
test('illustrating a new rate never changes the comparison or its saved rate',()=>{
 const original=scenario(),before=JSON.stringify(original);
 const one=rateImpact(original,1),two=rateImpact(original,2);
 assert.ok(two.monthlyIncrease>one.monthlyIncrease);assert.equal(JSON.stringify(original),before);
});
test('invalid increases fail clearly, and rates above the supported maximum have no illustration',()=>{
 for(const delta of [0,-1,NaN,11])assert.throws(()=>rateImpact(scenario(),delta),RangeError);
 assert.equal(rateImpact(scenario({annualRate:100}),1),null);
 assert.throws(()=>rateImpact({...scenario(),annualRate:undefined},1),RangeError);
});
test('every increase from one through five points matches direct amortization without changing the base loan',()=>{
 const original=scenario(),before=JSON.stringify(original);
 for(const points of [1,2,3,4,5]){const result=rateImpact(original,points),expected=calculateLoan(original.principal,5+points,original.months);close(result.payment,expected.payment);close(result.extraInterest,expected.totalInterest-original.totalInterest);}
 assert.equal(JSON.stringify(original),before);
});
