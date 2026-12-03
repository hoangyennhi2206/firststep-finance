import test from 'node:test';
import assert from 'node:assert/strict';
import { incomePaymentContext } from '../public/income-context.mjs';

test('payment shares use monthly before-tax income and optional retained debts',()=>{
 assert.deepEqual(incomePaymentContext({gross:5000,debt:500},[{payment:500},{payment:600}]),[{paymentShare:10,combinedShare:20},{paymentShare:12,combinedShare:22}]);
});
test('blank debts stay unknown while an explicit zero is included',()=>{
 assert.equal(incomePaymentContext({gross:5000},[{payment:500}])[0].combinedShare,null);
 assert.equal(incomePaymentContext({gross:5000,debt:''},[{payment:500}])[0].combinedShare,null);
 assert.equal(incomePaymentContext({gross:5000,debt:0},[{payment:500}])[0].combinedShare,10);
});
test('missing income does not produce a fabricated ratio',()=>{
 for(const gross of [null,undefined,''])assert.equal(incomePaymentContext({gross,debt:0},[{payment:500}]),null);
});
test('invalid income, debt, or payment is rejected',()=>{
 for(const gross of [0,-100,NaN,Infinity,10000001])assert.throws(()=>incomePaymentContext({gross},[{payment:500}]),RangeError);
 for(const debt of [-1,NaN,Infinity,10000001])assert.throws(()=>incomePaymentContext({gross:5000,debt},[{payment:500}]),RangeError);
 assert.throws(()=>incomePaymentContext({gross:5000},[{payment:-1}]),RangeError);
});
test('ratios are descriptive, uncapped, and never change the loan rate or fees',()=>{
 const scenarios=[Object.freeze({payment:600,annualRate:8,fees:300})];
 const result=incomePaymentContext({gross:1000,debt:500},scenarios);
 assert.ok(Math.abs(result[0].combinedShare-110)<1e-10);assert.equal(scenarios[0].annualRate,8);assert.equal(scenarios[0].fees,300);
 assert.deepEqual(Object.keys(result[0]).sort(),['combinedShare','paymentShare']);
});
