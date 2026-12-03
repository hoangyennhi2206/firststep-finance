import test from 'node:test';
import assert from 'node:assert/strict';
import {carRunningCosts,monthlyCarBudget} from '../public/monthly-car-budget.mjs';
import {evaluateScenario} from '../public/calculator.mjs';
const profile={takehome:4500,debt:300,living:2200,runningMode:'itemized',insurance:180,fuel:150,maintenance:75,registration:360,parking:25,other:0};
test('monthly car costs sum itemized amounts and convert annual registration exactly once',()=>{
  const c=carRunningCosts(profile);assert.equal(c.total,460);assert.equal(c.lines.find(l=>l.key==='registration').monthly,30);
  const b=monthlyCarBudget(profile,{payment:500});assert.equal(b.totalCarCost,960);assert.equal(b.remaining,1040);assert.equal(b.regularPayment,500);assert.equal(b.extraPayment,0);
  assert.ok(Math.abs(b.shareOfTakeHome-960/4500*100)<1e-9);
});
test('an annual reserve is rounded to the displayed monthly cents before summing the budget',()=>{
  const b=monthlyCarBudget({...profile,registration:365},{payment:500.004});assert.equal(b.lines.find(l=>l.key==='registration').monthly,30.42);assert.equal(b.totalCarCost,960.42);assert.equal(b.remaining,1039.58);
});
test('one entered running-cost total replaces itemized values instead of adding them twice',()=>{
  const b=monthlyCarBudget({...profile,runningMode:'total',running:400},{payment:500});assert.equal(b.running,400);assert.equal(b.totalCarCost,900);assert.equal(b.remaining,1100);assert.equal(b.lines.length,1);
});
test('missing car costs remain unknown while confirmed zero remains valid',()=>{
  const b=monthlyCarBudget({...profile,insurance:null},{payment:500});assert.equal(b.running,null);assert.equal(b.totalCarCost,null);assert.equal(b.remaining,null);assert.ok(b.missing.includes('Insurance'));
  const c=monthlyCarBudget({...profile,runningMode:'total',running:0},{payment:500});assert.equal(c.running,0);assert.equal(c.remaining,1500);
});
test('extra principal is included only when selected, and applies once to monthly car costs and money left',()=>{
  const ordinary=monthlyCarBudget(profile,{payment:500},{extra:123.45}),extra=monthlyCarBudget(profile,{payment:500},{extra:123.45,includeExtra:true});
  assert.equal(ordinary.totalCarCost,960);assert.equal(extra.totalCarCost,1083.45);assert.equal(extra.remaining,916.55);assert.equal(extra.extraPayment,123.45);
});
test('a shortfall stays negative and missing take-home income is never treated as zero',()=>{
  const b=monthlyCarBudget({...profile,takehome:1000},{payment:500});assert.equal(b.remaining,-2460);
  const unknown=monthlyCarBudget({...profile,takehome:null},{payment:500});assert.equal(unknown.remaining,null);assert.equal(unknown.shareOfTakeHome,null);
});
test('financed fees are already in the payment and are not added again to the monthly budget',()=>{
  const s=evaluateScenario({basePrincipal:20000,annualRate:6,months:60,fees:500,financeFees:true,horizonMonths:36}),before=JSON.stringify(s);
  const b=monthlyCarBudget({...profile,runningMode:'total',running:400},s);assert.equal(b.totalCarCost,796.32);assert.equal(JSON.stringify(s),before);
});
test('invalid costs, extra amounts, modes, and payments cannot produce a budget',()=>{
  for(const v of [-1,NaN,Infinity])assert.throws(()=>carRunningCosts({...profile,insurance:v}),RangeError);
  assert.throws(()=>carRunningCosts({...profile,runningMode:'other'}),RangeError);
  assert.throws(()=>monthlyCarBudget(profile,{payment:500},{extra:10001,includeExtra:true}),RangeError);
  assert.throws(()=>monthlyCarBudget(profile,{payment:NaN}),RangeError);
});
