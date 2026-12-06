import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {TIER_SOURCE,tierReference,validateTierSnapshot} from '../public/lender-tier.mjs';
import {parseTierPage,createTierService} from '../lib/lender-tier-feed.mjs';
import {buildCaliforniaComparison} from '../public/california-model.mjs';
import {creditEstimate} from '../public/buyer-model.mjs';
import {cleanSavedComparison,cleanSavedFields} from '../public/device-state.mjs';
import {createComparisonReport} from '../public/comparison-report.mjs';
const now=new Date('2026-12-06T20:00:00Z');
const table=()=>({schemaVersion:1,provider:'scccu',url:TIER_SOURCE.url,rulesVersion:1,checkedAt:now.toISOString(),rows:[
 {minScore:740,maxLtv:135,aprs:[4.74,5.24,5.74,6.24]},
 {minScore:700,maxLtv:125,aprs:[5.74,5.99,6.74,7.24]},
 {minScore:655,maxLtv:120,aprs:[6.74,7.24,7.74,8.24]},
 {minScore:625,maxLtv:115,aprs:[7.99,8.24,8.99,9.74]},
 {minScore:570,maxLtv:100,aprs:[10.99,11.49,12.99,null]},
 {minScore:300,maxLtv:90,aprs:[13.49,13.99,15.49,null]}
]});
const profile=(extra={})=>({state:'CA',channel:'direct',category:'new',credit:'unknown',price:33000,down:3000,trade:0,term:60,year:2026,mileage:0,tierScoreModel:'fico',tierScore:720,tierVehicleValue:30000,tierMembership:'yes',tierAutopay:false,...extra});
const ref=(extra={},months=60)=>tierReference(profile(extra),months,table(),now);
const comparison=(extra={},secondTerm=48)=>buildCaliforniaComparison({profile:profile(extra),mode:'terms',estimateBasis:'tier',tierSnapshot:table(),secondTerm,horizon:36},now);
test('a lender table uses its actual FICO boundaries and separate published term rates',()=>{
 assert.deepEqual([ref().rate,ref({},48).rate,ref({},72).rate],[5.99,5.74,6.74]);
 assert.equal(ref({tierScore:740}).rate,5.24);assert.equal(ref({tierScore:739}).rate,5.99);
 assert.equal(ref({tierScore:700}).rate,5.99);assert.equal(ref({tierScore:699}).rate,7.24);
});
test('published age and mileage surcharges are independent, and an opt-in discount applies once',()=>{
 assert.equal(ref({category:'used',year:2020,mileage:99999}).rate,5.99);
 assert.equal(ref({category:'used',year:2019,mileage:99999}).rate,6.99);
 assert.equal(ref({category:'used',year:2020,mileage:100000}).rate,6.99);
 assert.equal(ref({category:'used',year:2019,mileage:100000,tierAutopay:true}).rate,7.74);
 assert.equal(ref({tierAutopay:true}).rate,5.74);
});
test('financing limits use the unchanged out-the-door balance and a separate vehicle valuation',()=>{
 assert.equal(ref({tierVehicleValue:24000}).available,true);
 assert.equal(ref({tierVehicleValue:23999}).available,false);
 assert.equal(ref({tierVehicleValue:23999,down:4000}).available,true);
 const p=profile(),c=comparison();assert.equal(p.price,33000);assert.equal(c.profile.price,33000);assert.equal(c.basePrincipal,30000);
 assert.equal(c.scenarios[0].principal,30000);assert.equal(c.scenarios[0].feesKnown,false);assert.equal(c.scenarios[0].buyRate,null);
});
test('unmatched scores, programs, channels, vehicles and terms do not get an invented APR',()=>{
 for(const extra of [{state:'NV'},{channel:'dealer'},{category:'refinance'},{tierMembership:'unknown'},{tierMembership:'no'},{tierScoreModel:'vantage'},{tierScoreModel:'unknown'},{tierScoreModel:'no-history'},{tierScore:null},{tierScore:720.1},{tierScore:851},{tierVehicleValue:null},{year:null},{mileage:null}])assert.equal(ref(extra).available,false,JSON.stringify(extra));
 assert.match(ref({tierScoreModel:'no-history'}).reason,/not poor credit/);
 assert.equal(ref({},36).available,false);assert.equal(ref({},84).available,false);
 assert.equal(ref({price:16999,down:2000},72).available,false);
 assert.equal(ref({price:17000,down:2000},72).available,true);
 assert.throws(()=>comparison({tierScoreModel:'vantage'}),/FICO/);
 assert.throws(()=>comparison({},36),/48, 60, and 72/);
});
test('unknown or new credit is market context, never silently mapped to a poor-credit tier',()=>{
 const r=creditEstimate(profile({credit:'no-history'}));assert.equal(r.noHistory,true);assert.equal(r.scoreRange,'all credit scores');assert.equal(r.rate,6.36);
});
test('source freshness, provenance, and tier completeness fail closed',()=>{
 for(const mutate of [s=>s.url='https://example.com',s=>s.checkedAt='2099-01-01',s=>s.rows.pop(),s=>s.rows[0].maxLtv=999,s=>s.rows[1].aprs[0]=NaN,s=>s.rulesVersion=2]){const s=table();mutate(s);assert.throws(()=>validateTierSnapshot(s,now));assert.equal(tierReference(profile(),60,s,now).available,false);}
 assert.equal(tierReference(profile(),60,table(),new Date(+now+8*86400000)).available,false);
});
function html(){const labels=['740+','700-739','655-699','625-654','570-624','&lt;570'];return `<h1>Santa Cruz Community Credit Union</h1><p>Members who automatically repay their loans can get a .25% discount off the listed loan rate</p><h2>Auto Loans</h2><table><tr><th>FICO Range</th><th>48 Months</th><th>60 Months</th><th>72 Months*</th><th>84 Months**</th><th>LTV</th></tr>${table().rows.map((r,i)=>'<tr><td>'+labels[i]+'</td>'+r.aprs.map(a=>'<td>'+(a===null?'-':a.toFixed(2)+'%')+'</td>').join('')+'<td>'+r.maxLtv+'%</td></tr>').join('')}</table><p>Used Auto Loan Rates: add 1% for vehicles 7+ years old and 1% for vehicles with 100,000 miles or more. *Minimum loan amount of $15,000 required. **Minimum loan amount of $25,000 required. Manufacturer’s Suggested Retail Price (MSRP) or Retail Kelley Blue Book.</p><h2>Solar Loans</h2>`;}
test('the official-source parser separates the auto table from other products and detects rule changes',()=>{
 assert.deepEqual(parseTierPage(html(),now).rows,table().rows);
 for(const source of [html().replace('and 1% for vehicles','or for vehicles'),html().replace('get a .25%','get a .50%'),html().replace('125%','150%'),html().replace('5.99%','5.xx%'),html().replace('700-739','701-739'),html()+html()])assert.throws(()=>parseTierPage(source,now));
});
test('saved comparisons retain the original lender table, factors and amounts',()=>{
 const c=comparison({category:'used',year:2019,mileage:100000,tierAutopay:true});
 const input={profile:c.profile,mode:'terms',estimateBasis:'tier',tierSnapshot:table(),secondTerm:48,horizon:36,quotes:[]};
 const saved=cleanSavedComparison({calculatedAt:now.toISOString(),input},now);
 const restored=buildCaliforniaComparison(saved.input,now);
 assert.equal(restored.profile.tierScore,720);assert.equal(restored.scenarios[0].annualRate,7.74);assert.equal(restored.profile.price,33000);
 assert.equal(cleanSavedFields({'tier-score':'720','tier-autopay':false,address:'secret'})['tier-score'],'720');
 assert.match(createComparisonReport(restored,{createdAt:now}),/Santa Cruz Community Credit Union published credit-tier APR/);
 assert.doesNotMatch(createComparisonReport(restored,{createdAt:now}),/Navy Federal advertised minimum/);
});
test('daily refreshes share one request and preserve the last successful source date after failure',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'firststep-tier-'));try{
  const cacheFile=path.join(dir,'rates.json'),old=table();old.checkedAt=new Date(+now-86400000).toISOString();await writeFile(cacheFile,JSON.stringify(old));let calls=0;
  const service=createTierService({cacheFile,clock:()=>now,fetchSnapshot:async()=>{calls++;return table();}});
  const [a,b]=await Promise.all([service.get(),service.get()]);assert.equal(calls,1);assert.equal(a.status,'fresh');assert.equal(b.snapshot.checkedAt,now.toISOString());
  const later=new Date(+now+86400000),failed=createTierService({cacheFile,clock:()=>later,fetchSnapshot:async()=>{throw Error('offline');}});
  const result=await failed.get();assert.equal(result.status,'stale');assert.equal(result.snapshot.checkedAt,now.toISOString());assert.ok(result.lastError);assert.equal(JSON.parse(await readFile(cacheFile,'utf8')).checkedAt,now.toISOString());
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('the tier service accepts a verified current-day fallback and rejects a previous-day copy',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'firststep-tier-fallback-'));try{
  const cacheFile=path.join(dir,'rates.json');let calls=0;
  const service=createTierService({cacheFile,clock:()=>now,fetchSnapshot:async()=>{throw Error('official source offline');},fetchFallback:async()=>{calls++;return table();}});
  const result=await service.get();assert.equal(calls,1);assert.equal(result.status,'fresh');assert.equal(result.snapshot.checkedAt,now.toISOString());
  const later=new Date(+now+86400000),stale=createTierService({cacheFile,clock:()=>later,fetchSnapshot:async()=>{throw Error('offline');},fetchFallback:async()=>table()});
  const failed=await stale.get();assert.equal(failed.status,'stale');assert.equal(failed.snapshot.checkedAt,now.toISOString());assert.ok(failed.lastError);
 }finally{await rm(dir,{recursive:true,force:true});}
});
