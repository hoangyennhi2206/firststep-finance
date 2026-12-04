import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBuyerComparison,validateBuyerProfile,publishedBenchmark,creditEstimate } from '../public/buyer-model.mjs';
import { calculateLoan } from '../public/calculator.mjs';
import { easternDay } from '../public/current-reference.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.000001,`${a} should equal ${b}`);
const profile=extra=>({category:'new',credit:'good',vehicleName:'Example car',year:2026,mileage:0,price:33000,down:3000,trade:0,term:60,balance:20000,currentRate:11,remaining:48,...extra});
const quote=extra=>({months:60,rate:7,fees:300,financeFees:false,...extra});
function snapshot(){const now=new Date(),asOf=easternDay(now);const bands=[[12,36],[37,60],[61,72],[73,84]];const row=rates=>({asOf,rates:rates.map((apr,i)=>({minMonths:bands[i][0],maxMonths:bands[i][1],apr}))});const rules={newMinYear:2025,usedMaxYear:2024,newMileageExclusive:7500,lateModelMileageMax:30000,classicAgeYears:20};return {schemaVersion:1,provider:'navy-federal',checkedAt:now.toISOString(),vehicleRules:{purchase:rules,refinance:rules},products:{new:row([4.19,5.19,5.49,6.89]),used:row([5.09,6.19,6.29,7.88]),refinanceNew:row([4.19,5.19,5.49,6.89]),refinanceUsed:row([5.09,6.19,6.29,7.88])}};}
test('the all-in price is counted once, less down payment and positive equity',()=>{
 const p=profile({price:37000,down:10000,trade:12000});assert.equal(validateBuyerProfile(p),15000);
 assert.throws(()=>validateBuyerProfile(profile({down:33000})),RangeError);
});
test('used and refinance profiles require real mileage; zero is a valid reading',()=>{
 for(const category of ['used','refinance']){assert.throws(()=>validateBuyerProfile(profile({category,mileage:null})),RangeError);assert.ok(validateBuyerProfile(profile({category,mileage:0}))>0);}
 assert.ok(validateBuyerProfile(profile({mileage:null}))>0);
});
test('only the requested loan terms are supported',()=>{
 for(const term of [36,48,60,72])assert.ok(validateBuyerProfile(profile({term}))>0);
 for(const term of [12,24,84])assert.throws(()=>validateBuyerProfile(profile({term})),RangeError);
 assert.throws(()=>buildBuyerComparison({profile:profile(),mode:'terms',secondTerm:60}),RangeError);
});
test('credit-tier estimate uses published category data and no private-income adders',()=>{
 const p=profile();assert.equal(creditEstimate(p).rate,6.20);assert.equal(creditEstimate({...p,category:'used'}).rate,8.85);
 const first=buildBuyerComparison({profile:p,mode:'terms',secondTerm:36});
 const second=buildBuyerComparison({profile:{...p,gross:1000,debt:900,vehicleValue:10000},mode:'terms',secondTerm:36});
 assert.deepEqual(first.scenarios.map(s=>s.annualRate),second.scenarios.map(s=>s.annualRate));assert.ok(first.scenarios.every(s=>s.buyRate===null&&!s.feesKnown));
});
test('principal, monthly payment, full-term payments, and interest reconcile',()=>{
 const c=buildBuyerComparison({profile:profile(),mode:'terms',secondTerm:36});
 for(const s of c.scenarios){close(s.totalPayments,s.payment*s.months);close(s.totalInterest,s.totalPayments-s.principal);close(s.payment,calculateLoan(s.principal,s.annualRate,s.months).payment);}
});
test('estimate versus an offer uses the offer term for both columns',()=>{
 const c=buildBuyerComparison({profile:profile({term:60}),mode:'estimate-offer',quotes:[null,quote({months:48})]});
 assert.deepEqual(c.scenarios.map(s=>s.months),[48,48]);assert.deepEqual(c.scenarios.map(s=>s.annualRate),[6.20,7]);assert.equal(c.scenarios[1].name,'Your lender offer');
});
test('two offers preserve their actual independent terms and zero-rate quotes',()=>{
 const c=buildBuyerComparison({profile:profile(),mode:'offers',quotes:[quote({months:36,rate:0,fees:0}),quote({months:72,rate:8,fees:500})]});
 assert.equal(c.scenarios[0].annualRate,0);assert.equal(c.scenarios[0].fees,0);assert.equal(c.scenarios[1].months,72);close(c.scenarios[0].totalInterest,0);
});
test('blank offer rates and fees are never replaced with a guessed zero',()=>{
 for(const invalid of [quote({rate:null}),quote({fees:null})])assert.throws(()=>buildBuyerComparison({profile:profile(),mode:'estimate-offer',quotes:[null,invalid]}),RangeError);
});
test('financed and cash loan fees count once and disclosed APR is not used as the note rate',()=>{
 const c=buildBuyerComparison({profile:profile(),mode:'offers',quotes:[quote({fees:1000,financeFees:true,buyRate:5,disclosedAPR:7.8}),quote({fees:1000,financeFees:false})]});
 const a=c.scenarios[0],b=c.scenarios[1];assert.equal(a.principal,31000);assert.equal(b.principal,30000);assert.equal(a.annualRate,7);assert.equal(a.disclosedAPR,7.8);assert.equal(a.markup,2);
 close(a.financingCost,a.totalInterest+1000);close(b.totalCost,b.totalPayments+1000);close(a.totalCost,a.totalPayments);
});
test('refinance borrowing starts at current principal and compares the existing schedule',()=>{
 const c=buildBuyerComparison({profile:profile({category:'refinance',mileage:50000}),mode:'estimate-offer',horizon:24,quotes:[null,quote({fees:500,financeFees:true})]});
 assert.equal(c.basePrincipal,20000);assert.equal(c.scenarios[1].principal,20500);assert.ok(c.current.payment>0);
 close(c.refinanceResults[1].horizonReduction,c.refinanceResults[1].current.horizonInterest-c.scenarios[1].horizonCost);
 assert.equal(c.scenarios[0].reference.refinanceProxy,true);
});
test('published vehicle definitions distinguish lightly used, late-model, and older vehicles',()=>{
 const s=snapshot();const light=publishedBenchmark(profile({category:'used',mileage:5000,year:2026}),60,s);
 assert.equal(light.kind,'new');assert.equal(light.rate,5.19);assert.equal(light.classified,true);
 assert.equal(publishedBenchmark(profile({category:'used',mileage:7500,year:2026}),60,s).lateModel,true);
 assert.equal(publishedBenchmark(profile({category:'used',mileage:30001,year:2026}),60,s).kind,'used');
 assert.equal(publishedBenchmark(profile({category:'used',mileage:5000,year:2024}),60,s).kind,'used');
});
test('classic vehicles never get a modern advertised minimum applied automatically',()=>{
 const s=snapshot(),year=Number(s.products.new.asOf.slice(0,4))-20,p=profile({category:'used',year,mileage:50000});
 assert.equal(publishedBenchmark(p,60,s).available,false);
 assert.throws(()=>buildBuyerComparison({profile:p,mode:'terms',estimateBasis:'daily',snapshot:s,secondTerm:36}),RangeError);
 assert.ok(buildBuyerComparison({profile:p,mode:'terms',estimateBasis:'credit',secondTerm:36}).scenarios.length===2);
});
test('unknown vehicle year keeps the daily reference explicitly unclassified',()=>{
 const live=publishedBenchmark(profile({category:'used',year:null,mileage:50000}),60,snapshot());assert.equal(live.available,true);assert.equal(live.classified,false);
});
test('daily term comparisons use the real published term bands',()=>{
 const c=buildBuyerComparison({profile:profile({term:36}),mode:'terms',estimateBasis:'daily',snapshot:snapshot(),secondTerm:72});assert.deepEqual(c.scenarios.map(s=>s.annualRate),[4.19,5.49]);
});
test('expired live data cannot silently become a current advertised rate',()=>{
 const s=snapshot();s.checkedAt=new Date(Date.now()-8*86400000).toISOString();
 assert.equal(publishedBenchmark(profile(),60,s).available,false);
 assert.throws(()=>buildBuyerComparison({profile:profile(),mode:'terms',estimateBasis:'daily',snapshot:s,secondTerm:36}),RangeError);
});
