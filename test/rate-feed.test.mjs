import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {parseLenderPage,fetchCurrentSnapshot,createRateService} from '../lib/rate-feed.mjs';
import {currentReference,currentRateStatus,easternDay} from '../public/current-reference.mjs';
import {buildAutoComparison} from '../public/auto-model.mjs';

// Mirrors the public lender table's term labels, nested mobile labels, and effective-date line.
const table=(day='Nov 19, 2026',rates=[4.19,5.19,5.49,6.89])=>`<table><tr><th>Loan Term</th>${['12-36','37-60','61-72','73-84','85-96'].map(s=>`<th>${s} Months</th>`).join('')}</tr>${['New','Used'].map((kind,k)=>`<tr><th>${kind} Auto Loan APR as low as</th>${[...rates.map(n=>n+k),null].map((n,i)=>`<td><div>${['12-36','37-60','61-72','73-84','85-96'][i]} Months</div>${n===null?'N/A':n.toFixed(2)+'%'}</td>`).join('')}</tr>`).join('')}</table><p>Rates as of ${day} ET.</p>`;
const fixed=new Date('2026-11-19T19:00:00Z');
function snapshot(now=fixed){const p=parseLenderPage(table(),fixed);return {schemaVersion:1,provider:'navy-federal',checkedAt:now.toISOString(),products:Object.fromEntries(['new','used','refinanceNew','refinanceUsed'].map(k=>[k,{asOf:'2026-11-19',rates:p[/Used|^used/.test(k)?'used':'new']}]))};}
async function temp(t){const dir=path.resolve(await mkdtemp(path.join(tmpdir(),'firststep-rates-')));if(path.dirname(dir)!==path.resolve(tmpdir())||!path.basename(dir).startsWith('firststep-rates-'))throw new Error('Unexpected temporary test directory.');t.after(()=>rm(dir,{recursive:true,force:true}));return path.join(dir,'rates.json');}

test('lender parser reads APRs rather than duplicated mobile term labels',()=>{
 const p=parseLenderPage(table(),fixed);assert.equal(p.asOf,'2026-11-19');assert.deepEqual(p.new.map(r=>r.apr),[4.19,5.19,5.49,6.89]);assert.equal(p.used[1].apr,6.19);
});
test('the current Loan Type heading preserves exact term matching and APR extraction',()=>{
 const current=table().replace('Loan Term','Loan Type');
 assert.deepEqual(parseLenderPage(current,fixed).new,parseLenderPage(table(),fixed).new);
 assert.throws(()=>parseLenderPage(current.replace('37-60 Months</th>','37-59 Months</th>'),fixed));
 assert.throws(()=>parseLenderPage(current.replace('Loan Type','Unrelated product'),fixed));
});
test('published vehicle definitions are captured separately from term APRs',()=>{
 const definitions='<p>New Vehicles: 2025 and newer model years with under 7,500 miles, or between 7,500 and 30,000 miles. Used Vehicles: 2024 and older model years. Vehicles 20 years or older use other rates.</p>';
 const parsed=parseLenderPage(table()+definitions,fixed);
 assert.deepEqual(parsed.vehicleRules,{newMinYear:2025,newMileageExclusive:7500,lateModelMileageMax:30000,usedMaxYear:2024,classicAgeYears:20});
});
test('missing or unsupported vehicle definitions never fabricate classification rules',()=>{
 assert.equal(parseLenderPage(table(),fixed).vehicleRules,null);
 const definitions='<p>New Vehicles: 2025 and newer model years with under 7,500 miles, or between 10,000 and 30,000 miles. Used Vehicles: 2024 and older model years. Vehicles 20 years or older use other rates.</p>';
 assert.equal(parseLenderPage(table()+definitions,fixed).vehicleRules,null);
});
test('missing term, invalid APR, missing date, and future date fail closed',()=>{
 for(const html of [table().replace('37-60 Months</th>','37-59 Months</th>'),table().replace('4.19%','99.00%'),table().replace('Rates as of','Updated on'),table('Nov 20, 2026')])assert.throws(()=>parseLenderPage(html,fixed));
});
test('freshness uses Eastern calendar days and never relabels old checks as current',()=>{
 const s=snapshot(new Date('2026-11-20T04:50:00Z'));
 assert.equal(currentRateStatus(s,new Date('2026-11-20T04:59:00Z')).state,'fresh');
 assert.equal(currentRateStatus(s,new Date('2026-11-20T05:01:00Z')).state,'stale');
 assert.equal(currentRateStatus(s,new Date('2026-11-28T05:01:00Z')).usable,false);
 assert.equal(currentRateStatus(snapshot(new Date('2026-11-21')),fixed).usable,false);
});
test('a successful daily check preserves an unchanged lender effective date',()=>{
 const s=snapshot();for(const p of Object.values(s.products))p.asOf='2026-11-01';
 assert.equal(currentRateStatus(s,fixed).state,'fresh');assert.equal(currentReference(s,'new',60,'used',fixed).asOf,'2026-11-01');
});
test('term boundaries and refinance vehicle classifications select distinct published products',()=>{
 const s=snapshot();s.products.refinanceUsed.rates=s.products.refinanceUsed.rates.map(r=>({...r,apr:r.apr+0.25}));
 assert.equal(currentReference(s,'new',36,'used',fixed).rate,4.19);
 assert.equal(currentReference(s,'new',37,'used',fixed).rate,5.19);
 assert.equal(currentReference(s,'new',72,'used',fixed).rate,5.49);
 assert.equal(currentReference(s,'new',84,'used',fixed).rate,6.89);
 assert.equal(currentReference(s,'refinance',60,'used',fixed).rate,6.44);
 assert.equal(currentReference(s,'refinance',60,'new',fixed).rate,5.19);
 assert.throws(()=>currentReference(s,'new',96,'used',fixed));
});
test('purchase and refinance are fetched independently; a failed source rejects the update',async()=>{
 let calls=[];const fetchImpl=async url=>{calls.push(url);return {ok:true,text:async()=>table()};};
 const s=await fetchCurrentSnapshot({fetchImpl,now:fixed});assert.equal(calls.length,2);assert.ok(calls[1].includes('refinance'));assert.equal(s.products.refinanceUsed.rates[1].apr,6.19);
 await assert.rejects(fetchCurrentSnapshot({fetchImpl:async url=>({ok:!url.includes('refinance'),status:503,text:async()=>table()}),now:fixed}));
});
test('parallel visitors share one refresh and fresh data is reused for the day',async t=>{
 const cacheFile=await temp(t);let calls=0;
 const service=createRateService({cacheFile,clock:()=>fixed,fetchSnapshot:async()=>{calls++;return snapshot();}});
 const results=await Promise.all([service.get(),service.get(),service.get()]);assert.equal(calls,1);assert.ok(results.every(r=>r.status==='fresh'));await service.get();assert.equal(calls,1);assert.equal(JSON.parse(await readFile(cacheFile)).checkedAt,fixed.toISOString());
});
test('a failed refresh preserves the saved rates and date, then retries after one hour',async t=>{
 const cacheFile=await temp(t);await writeFile(cacheFile,JSON.stringify(snapshot()));let now=new Date('2026-11-20T06:00:00Z'),calls=0;
 const service=createRateService({cacheFile,clock:()=>now,fetchSnapshot:async()=>{calls++;throw new Error('offline');}});
 const result=await service.get();assert.equal(result.status,'stale');assert.ok(result.lastError);assert.equal(result.snapshot.checkedAt,fixed.toISOString());await service.get();assert.equal(calls,1);now=new Date('2026-11-20T07:01:00Z');await service.get();assert.equal(calls,2);assert.equal(JSON.parse(await readFile(cacheFile)).checkedAt,fixed.toISOString());
});
test('an Eastern day change refreshes even when less than 24 hours have passed',async t=>{
 const cacheFile=await temp(t);let now=new Date('2026-11-20T04:50:00Z'),calls=0;await writeFile(cacheFile,JSON.stringify(snapshot(now)));
 const service=createRateService({cacheFile,clock:()=>now,fetchSnapshot:async()=>{calls++;const s=snapshot(now);for(const p of Object.values(s.products))p.asOf=easternDay(now);return s;}});
 await service.get();assert.equal(calls,0);now=new Date('2026-11-20T05:01:00Z');const result=await service.get();assert.equal(calls,1);assert.equal(result.status,'fresh');
});
test('daily comparison uses real term rates without credit markup, invented fees, or buy rates',()=>{
 const now=new Date(),s=snapshot(now);for(const p of Object.values(s.products))p.asOf=easternDay(now);
 const input={category:'new',mode:'estimate',referenceBasis:'daily',currentRates:s,refinanceKind:'used',credit:'lower',price:30000,down:3000,trade:0,costs:0,horizon:36,options:[36,60].map(months=>({months,fees:500,buyRate:3}))};
 const c=buildAutoComparison(input);assert.deepEqual(c.scenarios.map(r=>r.annualRate),[4.19,5.19]);for(const r of c.scenarios){assert.equal(r.feesKnown,false);assert.equal(r.buyRate,null);assert.equal(r.fees,0);}assert.equal(c.reference.sourceType,'daily-lender');
 const quotes=buildAutoComparison({...input,mode:'quotes',currentRates:null,options:[36,60].map(months=>({months,rate:8,fees:200}))});assert.equal(quotes.scenarios[0].annualRate,8);
});
