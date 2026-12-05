import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {BASELINE_RATE_DATA} from '../public/auto-model.mjs';import {buildCaliforniaComparison} from '../public/california-model.mjs';import {monthlyCarBudget} from '../public/monthly-car-budget.mjs';
import {createDeviceStore,cleanDeviceState,cleanSavedComparison,lenderPricingKey,DEVICE_STATE_KEY,DEVICE_PREFERENCE_KEY} from '../public/device-state.mjs';
const now=new Date('2026-12-05T08:00:00Z');
const profile={state:'CA',channel:'direct',navyMembership:'yes',category:'new',credit:'good',year:2026,mileage:0,price:30000,down:4500,trade:0,term:72};
function state(){return {schemaVersion:1,savedAt:now.toISOString(),category:'new',current:{mode:'terms',basis:'credit',fields:{'ca-state':'CA','ca-cost-mode':'entered',credit:'good',price:'30000',down:'4500','loan-term':'72',takehome:'5310',debt:'300',living:'2400',running:'390','running-mode':'total','budget-include-extra':true,'extra-payment':'150'},example:false,budgetSubmitted:true,priceEstimate:null},drafts:{},step:3,activeTool:'budget',dirty:false,lastComparison:{calculatedAt:now.toISOString(),input:{profile:structuredClone(profile),mode:'terms',estimateBasis:'credit',secondTerm:48,horizon:36,quotes:[],creditData:structuredClone(BASELINE_RATE_DATA)}}};}
function memory(){const entries=new Map();return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,String(value)),removeItem:key=>entries.delete(key),entries};}
test('saved loan and budget numbers round-trip without trusting stored payment totals',()=>{
 const storage=memory(),store=createDeviceStore(storage,{clock:()=>now});const saved=state();saved.lastComparison.input.monthlyPayment=1;assert.equal(store.save(saved),true);
 const restored=createDeviceStore(storage,{clock:()=>now}).load();const before=buildCaliforniaComparison(saved.lastComparison.input,now),after=buildCaliforniaComparison(restored.lastComparison.input,now);assert.deepEqual(after.scenarios.map(s=>s.payment),before.scenarios.map(s=>s.payment));assert.equal(after.scenarios[0].principal,25500);
 const budget={takehome:5310,debt:300,living:2400,running:390,runningMode:'total'},a=monthlyCarBudget(budget,before.scenarios[0],{extra:150,includeExtra:true}),b=monthlyCarBudget(budget,after.scenarios[0],{extra:150,includeExtra:true});assert.deepEqual(b,a);assert.equal(b.totalCarCost,965.02);assert.equal(b.remaining,1644.98);assert.equal(restored.activeTool,'budget');assert.equal(restored.current.budgetSubmitted,true);assert.equal(restored.lastComparison.input.monthlyPayment,undefined);
});
test('street address, city, ZIP, lookup consent, raw lookup results and arbitrary fields never enter device storage',()=>{
 const raw=state();Object.assign(raw.current.fields,{'ca-address':'SECRET-STREET','ca-city':'SECRET-CITY','ca-zip':'SECRET-ZIP','ca-tax-consent':true,'ca-tax-confirm':true,html:'SECRET-HTML'});raw.current.taxLookup={formattedAddress:'SECRET-LOOKUP'};raw.lastComparison.input.profile.address='SECRET-PROFILE';raw.drafts.used={...raw.current,ca:{taxLookup:{formattedAddress:'SECRET-DRAFT'}}};
 const serialized=JSON.stringify(cleanDeviceState(raw,now));assert.ok(!serialized.includes('SECRET'));assert.ok(!serialized.includes('ca-tax-consent'));assert.ok(!serialized.includes('ca-tax-confirm'));assert.ok(!serialized.includes('taxLookup'));
});
test('an edited input keeps the original comparison separate and marked stale',()=>{
 const raw=state();raw.current.fields.down='5000';raw.dirty=true;const saved=cleanDeviceState(raw,now);assert.equal(saved.current.fields.down,'5000');assert.equal(saved.lastComparison.input.profile.down,4500);assert.equal(saved.dirty,true);
});
test('saved credit references retain their original source period and never change global reference data',()=>{
 const saved=cleanDeviceState(state(),now);assert.equal(saved.lastComparison.input.creditData.period,'Q3 2026');assert.equal(saved.lastComparison.input.creditData.url,BASELINE_RATE_DATA.url);assert.equal(saved.lastComparison.calculatedAt,now.toISOString());assert.equal(BASELINE_RATE_DATA.tiers.good.new,6.2);
});
test('actual written offers and refinance balances restore with the same payment math',()=>{
 const raw=state();raw.category='refinance';raw.current.mode='offers';raw.lastComparison.input={profile:{...profile,category:'refinance',balance:22000,currentRate:9,remaining:42,mileage:45000},mode:'offers',estimateBasis:'credit',horizon:36,secondTerm:48,quotes:[{months:48,rate:6.1,fees:100,financeFees:true,channel:'direct',quoteDate:'2026-12-04'},{months:60,rate:6.8,fees:0,financeFees:false,channel:'direct',quoteDate:'2026-12-04'}]};
 const clean=cleanDeviceState(raw,now);assert.deepEqual(buildCaliforniaComparison(clean.lastComparison.input,now),buildCaliforniaComparison(raw.lastComparison.input,now));
});
test('daily lender references restore their original checked date and do not become current through a new save',async()=>{
 const snapshot=JSON.parse(await readFile(new URL('../public/current-auto-rates.json',import.meta.url)));snapshot.checkedAt=now.toISOString();for(const p of Object.values(snapshot.products))p.asOf='2026-12-04';
 const raw=state();raw.current.basis='daily';raw.lastComparison.input.estimateBasis='daily';raw.lastComparison.input.snapshot=snapshot;delete raw.lastComparison.input.creditData;
 const clean=cleanDeviceState(raw,new Date(+now+2*86400000));assert.equal(clean.lastComparison.input.snapshot.checkedAt,now.toISOString());assert.equal(clean.lastComparison.calculatedAt,now.toISOString());assert.equal(buildCaliforniaComparison(clean.lastComparison.input,now).scenarios[0].annualRate,buildCaliforniaComparison(raw.lastComparison.input,now).scenarios[0].annualRate);
 const next={...structuredClone(snapshot),checkedAt:new Date(+now+1000).toISOString()};assert.equal(lenderPricingKey(next),lenderPricingKey(snapshot));next.products.new.rates[2].apr+=1;assert.notEqual(lenderPricingKey(next),lenderPricingKey(snapshot));
});
test('device saving can be disabled and does not write again until enabled',()=>{
 const storage=memory(),store=createDeviceStore(storage,{clock:()=>now});store.save(state());assert.equal(store.setEnabled(false),true);assert.equal(storage.getItem(DEVICE_STATE_KEY),null);assert.equal(storage.getItem(DEVICE_PREFERENCE_KEY),'off');assert.equal(store.save(state()),false);assert.equal(createDeviceStore(storage,{clock:()=>now}).load(),null);store.setEnabled(true);assert.equal(store.save(state()),true);
});
test('clear removes only FirstStep numbers and leaves unrelated browser data untouched',()=>{
 const storage=memory();storage.setItem('another-site-setting','KEEP');const store=createDeviceStore(storage,{clock:()=>now});store.save(state());assert.equal(store.clear(),true);assert.equal(storage.getItem(DEVICE_STATE_KEY),null);assert.equal(storage.getItem('another-site-setting'),'KEEP');assert.equal(store.load(),null);
});
test('blocked and full browser storage report failures without breaking calculations',()=>{
 const blocked={getItem(){throw Error('blocked');}},store=createDeviceStore(blocked,{clock:()=>now});assert.equal(store.load(),null);assert.equal(store.save(state()),false);assert.equal(store.status().available,false);
 const full=memory();full.setItem=()=>{throw Error('quota');};const quota=createDeviceStore(full,{clock:()=>now});assert.equal(quota.save(state()),false);assert.match(quota.status().error,/could not be saved/);
});
test('corrupt, oversized and unsupported saved records never restore a fabricated comparison',()=>{
 for(const data of ['{bad json',JSON.stringify({schemaVersion:99}),'x'.repeat(180001)]){const storage=memory();storage.setItem(DEVICE_STATE_KEY,data);const store=createDeviceStore(storage,{clock:()=>now});assert.equal(store.load(),null);assert.match(store.status().error,/could not be restored/);}
 for(const modify of [s=>s.lastComparison.input.profile.price=-1,s=>s.lastComparison.input.creditData={period:'Q3 2026',tiers:{},average:{new:1,used:1}},s=>s.lastComparison.calculatedAt='2099-01-01',s=>s.category='used']){const raw=state();modify(raw);assert.throws(()=>cleanDeviceState(raw,now));}
});
test('purchase estimates preserve only the final amount and original calculation time',()=>{
 const raw=state();raw.current.priceEstimate={total:33600.25,calculatedAt:now.toISOString(),address:'SECRET',receipt:{address:'SECRET'}};const saved=cleanDeviceState(raw,now);assert.deepEqual(saved.current.priceEstimate,{total:33600.25,calculatedAt:now.toISOString()});
});
test('a stored snapshot cannot supply script URLs or overwrite results with stored markup',()=>{
 const raw=state();raw.lastComparison.input.creditData={...structuredClone(BASELINE_RATE_DATA),url:'javascript:alert(1)',source:'<img src=x onerror=alert(1)>'};const clean=cleanSavedComparison(raw.lastComparison,now);assert.equal(clean.input.creditData.url,BASELINE_RATE_DATA.url);assert.equal(clean.input.creditData.source,'Experian');
});
