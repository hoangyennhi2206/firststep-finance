import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {BANK_SOURCE,bankRateStatus,bankRuleChecks,bankReference,validateBankSnapshot} from '../public/bank-reference.mjs';
import {parseBankRates,createBankService} from '../lib/bank-rate-feed.mjs';
import {buildCaliforniaComparison} from '../public/california-model.mjs';
import {cleanSavedComparison} from '../public/device-state.mjs';
import {createComparisonReport} from '../public/comparison-report.mjs';
const now=new Date('2026-12-06T22:00:00Z');
const raw=()=>({displayName:'Automobile Loan',productCode:'FSTC0000V0KWSC6XL1',state:'CA',eProdResponseParsingStatus:'SUCCESS',ratesEffectivePercentage:{'Dealer New':'5.74','Dealer Used':'5.94','Refinance':'6.59'}});
const html='60-month auto loan options. Advertised rates assume excellent borrower credit history. Rates displayed do not include Rewards discounts.';
const snapshot=()=>parseBankRates(raw(),html,now);
const profile=()=>({state:'CA',channel:'direct',category:'new',credit:'unknown',year:2026,mileage:0,price:33000,down:3000,trade:0,term:60});
const input=()=>({profile:profile(),mode:'terms',estimateBasis:'bank',bankSnapshot:snapshot(),secondTerm:48,horizon:36});
test('bank parser accepts only the official California product and never maps refinance or a Rewards discount',()=>{
 const s=snapshot();assert.deepEqual(s.products,{new:{apr:5.74},used:{apr:5.94}});assert.equal(s.asOf,null);assert.equal(s.membershipRequired,false);assert.equal(s.rewardsDiscountIncluded,false);assert.equal(s.referenceMonths,60);
 for(const change of [r=>r.state='VA',r=>r.productCode='other',r=>r.eProdResponseParsingStatus='FAILED',r=>r.ratesEffectivePercentage['Dealer New']='5.7x',r=>delete r.ratesEffectivePercentage['Dealer Used']]){const r=raw();change(r);assert.throws(()=>parseBankRates(r,html,now));}
 assert.throws(()=>parseBankRates(raw(),html.replace('60-month','72-month'),now));
});
test('bank freshness uses Pacific days and rejects unavailable or future references',()=>{
 assert.equal(bankRateStatus(snapshot(),now),'fresh');assert.equal(bankRateStatus(snapshot(),new Date('2026-12-07T08:01:00Z')),'stale');assert.equal(bankRateStatus(snapshot(),new Date(+now+8*86400000)),'unavailable');assert.equal(bankRateStatus(snapshot(),new Date(+now-120000)),'unavailable');
 assert.throws(()=>validateBankSnapshot({...snapshot(),source:'javascript:evil'},now));
});
test('bank prices stay independent of guessed credit, income, and membership discounts',()=>{
 for(const credit of ['unknown','poor','good','excellent']){const ref=bankReference({...profile(),credit,monthlyIncome:1000,navyMembership:'no'},60,snapshot(),now);assert.equal(ref.rate,5.74);assert.equal(ref.membershipRequired,false);assert.match(ref.reason,/no numeric FICO threshold/i);}
});
test('other loan lengths explicitly hold the published sixty-month rate fixed instead of inventing term prices',()=>{
 const sixty=bankReference(profile(),60,snapshot(),now),fortyEight=bankReference(profile(),48,snapshot(),now);
 assert.equal(sixty.termIllustration,false);assert.equal(fortyEight.termIllustration,true);assert.equal(fortyEight.rate,sixty.rate);assert.match(fortyEight.reason,/not a published or quoted APR/);
 const c=buildCaliforniaComparison(input(),now);assert.equal(c.basePrincipal,30000);assert.ok(c.scenarios[1].payment>c.scenarios[0].payment);assert.equal(c.scenarios[0].feesKnown,false);assert.equal(c.scenarios[1].rateType,'Same-rate term illustration');
});
test('a bank minimum cannot be used as dealer, refinance, unsupported vehicle or small-loan pricing',()=>{
 for(const extra of [{state:'NV'},{channel:'dealer'},{category:'refinance'},{year:2015},{mileage:125000},{price:10000,down:2501}])assert.equal(bankReference({...profile(),...extra},60,snapshot(),now).available,false,JSON.stringify(extra));
 assert.equal(bankReference({...profile(),price:10000,down:2500},60,snapshot(),now).available,true);
 assert.equal(bankReference({...profile(),year:2025},60,snapshot(),now).rate,5.94);assert.equal(bankReference({...profile(),mileage:10000},60,snapshot(),now).kind,'used');
});
test('bank rule checks are a partial checklist rather than an approval or fabricated rate',()=>{
 const b=bankRuleChecks({...profile(),year:null,mileage:null});assert.equal(b.rows.find(r=>r.label==='Model year').state,'review');assert.match(b.rows.find(r=>r.label==='Your rate').text,/Get a quote/);assert.equal(b.rate,undefined);
 const c=bankRuleChecks({...profile(),mileage:120000,year:2016},'capital-one',now);assert.equal(c.rows.find(r=>r.label==='Mileage').state,'outside');assert.match(c.rows.find(r=>r.label==='Membership').text,/No credit-union membership/);assert.match(c.quoteUrl,/capitalone\.com/);
 assert.match(bankRuleChecks({...profile(),category:'refinance'},'capital-one').quoteUrl,/refinance/);
});
test('saved bank comparisons retain their original validated prices and recompute the same payment',()=>{
 const original=buildCaliforniaComparison(input(),now),saved=cleanSavedComparison({calculatedAt:now.toISOString(),input:input()},now),restored=buildCaliforniaComparison(saved.input,now);
 assert.equal(restored.scenarios[0].payment,original.scenarios[0].payment);assert.equal(restored.scenarios[0].reference.checkedAt,now.toISOString());assert.throws(()=>cleanSavedComparison({calculatedAt:now.toISOString(),input:{...input(),bankSnapshot:{...snapshot(),state:'NY'}}},now));
 const report=createComparisonReport(restored,{createdAt:now});assert.match(report,/Bank of America California advertisement/);assert.match(report,/not a published or quoted APR/);assert.doesNotMatch(report,/Navy Federal advertised minimum/);
});
test('daily bank requests share one refresh and a failed refresh keeps the real last successful timestamp',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'firststep-bank-'));try{const file=path.join(dir,'rates.json'),old=snapshot();old.checkedAt=new Date(+now-86400000).toISOString();await writeFile(file,JSON.stringify(old));let calls=0;
 const service=createBankService({cacheFile:file,clock:()=>now,fetchSnapshot:async()=>{calls++;return snapshot();}});const [a,b]=await Promise.all([service.get(),service.get()]);assert.equal(calls,1);assert.equal(a.status,'fresh');assert.equal(b.snapshot.checkedAt,now.toISOString());
 const failed=createBankService({cacheFile:file,clock:()=>new Date(+now+86400000),fetchSnapshot:async()=>{throw Error('offline');}});const f=await failed.get();assert.equal(f.status,'stale');assert.equal(f.snapshot.checkedAt,now.toISOString());assert.ok(f.lastError);assert.equal(JSON.parse(await readFile(file,'utf8')).checkedAt,now.toISOString());
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('historical averages and bank examples are both sourced comparison choices',async()=>{
 const source=await readFile(new URL('../public/compare.html',import.meta.url),'utf8');assert.match(source,/name="estimate-basis" value="credit"/);assert.match(source,/EXPERIAN · QUARTERLY REPORT · CHECKED DAILY/);assert.equal((source.match(/id="estimated-rate"/g)||[]).length,1);assert.match(source,/name="estimate-basis" value="bank" checked/);assert.match(source,/bank-rules-lender/);
});
test('refinance written offers work without a purchase bank snapshot or membership',()=>{
 const p={...profile(),category:'refinance',balance:18000,currentRate:9.5,remaining:48,mileage:30000};
 const quotes=[{months:36,rate:6,fees:100,financeFees:false,channel:'direct'},{months:48,rate:7,fees:0,financeFees:false,channel:'direct'}];
 const c=buildCaliforniaComparison({profile:p,mode:'offers',estimateBasis:'bank',quotes,horizon:36},now);
 assert.equal(c.basePrincipal,18000);assert.equal(c.refinance,true);assert.equal(c.scenarios[0].annualRate,6);assert.equal(c.scenarios[1].annualRate,7);assert.equal(c.scenarios[0].reference,null);
});
