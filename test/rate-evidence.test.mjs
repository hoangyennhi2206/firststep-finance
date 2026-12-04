import test from 'node:test';
import assert from 'node:assert/strict';
import {RATE_DATA} from '../public/auto-model.mjs';
import {buildBuyerComparison} from '../public/buyer-model.mjs';
import {calculateLoan} from '../public/calculator.mjs';
import {checkCaQuote,summarizeCaQuotes} from '../public/california-model.mjs';

test('credit-tier reference matches the original Q3 2026 report rather than a government approval schedule',()=>{
 assert.equal(RATE_DATA.period,'Q3 2026');assert.equal(RATE_DATA.scoreModel,'VantageScore 4.0');assert.equal(RATE_DATA.governmentSource,false);
 assert.deepEqual(Object.values(RATE_DATA.tiers).map(t=>[t.label,t.new,t.used]),[['781–850',4.37,6.36],['661–780',6.20,8.85],['601–660',9.87,13.95],['501–600',13.69,19.04],['300–500',16.31,21.54]]);
 assert.deepEqual(RATE_DATA.average,{new:6.36,used:11.16});assert.match(RATE_DATA.url,/experian-safm-q3-2026\.pdf#page=46$/);
});
test('payment calculations carry the reported loan-rate measure through to reports and exports',()=>{
 const profile={category:'new',credit:'good',year:2026,mileage:0,price:33000,down:3000,trade:0,term:60};
 const comparison=buildBuyerComparison({profile,mode:'terms',estimateBasis:'credit',secondTerm:48});
 for(const s of comparison.scenarios){assert.equal(s.annualRate,6.20);assert.equal(s.rateType,'Industry average loan rate');assert.equal(s.reference.rateMeasure,'Reported average loan rate');assert.equal(s.payment,calculateLoan(30000,6.20,s.months).payment);assert.equal(s.disclosedAPR,null);assert.equal(s.feesKnown,false);}
});
test('quote checks keep payment gaps but require an APR reference for APR-gap statistics',()=>{
 const now=new Date('2026-12-04T20:00:00Z'),forecast={capturedAt:now.toISOString(),channel:'direct',category:'new',method:'credit',rateMeasure:'loan-rate',principal:30000,months:60,apr:6.20,payment:calculateLoan(30000,6.20,60).payment};
 const quote={lender:'Example lender',date:'2026-12-03',state:'CA',channel:'direct',category:'new',principal:30000,months:60,monthly:calculateLoan(30000,7,60).payment,noteRate:7,apr:7.1,fees:0,sameVehicle:true};
 const credit=checkCaQuote(forecast,quote,now);assert.equal(credit.matched,true);assert.ok(credit.paymentGap>0);assert.equal(credit.aprGap,null);assert.equal(summarizeCaQuotes([credit],forecast).aprCount,0);
 const daily=checkCaQuote({...forecast,method:'daily',rateMeasure:'apr'},quote,now);assert.equal(daily.aprGap,.9);
});
