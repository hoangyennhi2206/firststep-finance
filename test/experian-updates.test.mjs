import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {validateCreditSnapshot,reportUrl,CREDIT_DISCOVERY,creditCheckMessage} from '../public/credit-reference.mjs';
import {updateExperian,discoverPeriod} from '../scripts/update-experian-rates.mjs';
import {createCreditService} from '../lib/credit-service.mjs';
import {RATE_DATA,acceptCreditSnapshot,referenceRate} from '../public/auto-model.mjs';import {creditEstimate,buildBuyerComparison} from '../public/buyer-model.mjs';import {renderRateEvidence} from '../public/rate-evidence.mjs';import {guides} from '../public/auto-guides.mjs';
// Stable report fixture: these are the independently reviewed Q3 2026 figures.
const now=new Date('2027-03-05T18:00:00Z');
const base={schemaVersion:1,period:'Q3 2026',source:'Experian',sourceType:'Industry report',rateMeasure:'Reported average loan rate',governmentSource:false,scoreModel:'VantageScore 4.0',url:reportUrl('Q3 2026')+'#page=46',discoveryUrl:CREDIT_DISCOVERY,pages:{tiers:46,average:33,scoreGroups:3},validatedAt:'2026-12-04T21:00:00.000Z',verified:'December 4, 2026',reportSha256:'a'.repeat(64),extractionMethod:'pdf-chart-dual-ocr-v1',average:{new:6.36,used:11.16},tiers:structuredClone(RATE_DATA.tiers)};
function next(){const s=structuredClone(base);s.period='Q4 2026';s.url=reportUrl(s.period)+'#page=46';s.validatedAt=now.toISOString();s.verified='March 5, 2027';s.reportSha256='b'.repeat(64);for(const t of Object.values(s.tiers)){t.new+=.1;t.used+=.1;}s.average.new+=.1;s.average.used+=.1;for(const t of [...Object.values(s.tiers),s.average]){t.new=+t.new.toFixed(2);t.used=+t.used.toFixed(2);}return s;}
async function temporary(t){const dir=await mkdtemp(path.join(tmpdir(),'firststep-credit-'));t.after(async()=>{assert.equal(path.dirname(dir),path.resolve(tmpdir()));await rm(dir,{recursive:true,force:true});});return dir;}
const html=p=>`<h2>Experian&#39;s State of the Automotive Finance Market Report: ${p}</h2>`;
const fetcher=(period,bytes=Buffer.from('%PDF- test fixture'))=>async url=>new Response(url===CREDIT_DISCOVERY?html(period):bytes,{status:200});

test('publisher discovery requires one explicit report heading, not an unrelated quarter in a story',()=>{
 assert.equal(discoverPeriod(html('Q4 2026')+'<p>Q1 2027</p>'),'Q4 2026');assert.throws(()=>discoverPeriod('<p>Q4 2026</p>'));assert.throws(()=>discoverPeriod(html('Q3 2026')+html('Q4 2026')));
});
test('snapshot validation rejects incomplete quarters, missing rates, changed methodology, injected links, and implausible rates',()=>{
 assert.equal(validateCreditSnapshot(base,{now}).tiers.good.new,6.2);
 for(const modify of [s=>s.scoreModel='FICO 8',s=>s.tiers.good.label='660–780',s=>delete s.tiers.fair,s=>s.tiers.good.new=NaN,s=>s.average.new=99,s=>s.tiers.lower.used=2,s=>s.url='https://example.org/report.pdf',s=>s.pages.tiers=0,s=>s.extractionMethod='guessed',s=>s.verified='today',s=>s.validatedAt='2028-01-01T00:00:00Z']){const s=structuredClone(base);modify(s);assert.throws(()=>validateCreditSnapshot(s,{now}));}
 const s=next();assert.throws(()=>validateCreditSnapshot(s,{now:new Date('2026-12-05')}));
});
test('rollback, changed same-quarter PDFs and unusual jumps require review',()=>{
 const newer=next();assert.throws(()=>validateCreditSnapshot(base,{now,previous:newer}));const changed=structuredClone(base);changed.reportSha256='c'.repeat(64);assert.throws(()=>validateCreditSnapshot(changed,{now,previous:base}));const bad=next();bad.tiers.lower.used+=4;assert.throws(()=>validateCreditSnapshot(bad,{now,previous:base}));
});
test('a newly released report updates the snapshot only after all extracted fields validate',async t=>{
 const directory=await temporary(t);await writeFile(path.join(directory,'experian-credit-rates.json'),JSON.stringify(base));const expected=next();const result=await updateExperian({directory,now,fetchImpl:fetcher(expected.period),extract:async()=>expected});assert.equal(result.outcome,'updated');const saved=JSON.parse(await readFile(path.join(directory,'experian-credit-rates.json')));assert.equal(saved.period,'Q4 2026');assert.equal(saved.tiers.good.new,6.3);assert.equal(saved.reportSha256,createHash('sha256').update('%PDF- test fixture').digest('hex'));
});
test('unchanged checks preserve the original validation date, with optional real-extraction verification',async t=>{
 const directory=await temporary(t),bytes=Buffer.from('%PDF- test fixture'),s={...base,reportSha256:createHash('sha256').update(bytes).digest('hex')};await writeFile(path.join(directory,'experian-credit-rates.json'),JSON.stringify(s));let calls=0;
 for(const verifyExisting of [false,true]){const result=await updateExperian({directory,now,verifyExisting,fetchImpl:fetcher(base.period,bytes),extract:async()=>{calls++;return s;}});assert.equal(result.outcome,'unchanged');assert.equal(result.validatedAt,base.validatedAt);}assert.equal(calls,1);
});
test('a broken source or invalid new report never overwrites verified averages or lender files',async t=>{
 const directory=await temporary(t);const target=path.join(directory,'experian-credit-rates.json');await writeFile(target,JSON.stringify(base));await writeFile(path.join(directory,'current-auto-rates.json'),'lender data');
 for(const config of [{fetchImpl:async()=>{throw Error('offline');}},{fetchImpl:fetcher('Q4 2026'),extract:async()=>({...next(),period:'Q3 2026'})},{fetchImpl:fetcher('Q4 2026'),extract:async()=>({...next(),tiers:{}})}]){const result=await updateExperian({directory,now,...config});assert.equal(result.outcome,'review-needed');assert.equal(await readFile(target,'utf8'),JSON.stringify(base));assert.equal(await readFile(path.join(directory,'current-auto-rates.json'),'utf8'),'lender data');}
});
test('live service accepts a validated cloud report without a code redeploy and retains it when the cloud fails',async t=>{
 const dir=await temporary(t);await writeFile(path.join(dir,'experian-credit-rates.json'),JSON.stringify(base));let fail=false;const expected=next();let current=now;const urls=[];
 const service=createCreditService({directory:pathToFileURL(dir+path.sep),clock:()=>current,fetchImpl:async url=>{urls.push(url);if(fail)throw Error('offline');return new Response(JSON.stringify(url.includes('update-status')?{schemaVersion:1,checkedAt:now.toISOString(),outcome:'updated',period:expected.period}:expected));}});
 const first=await service.get();assert.equal(first.snapshot.period,'Q4 2026');assert.ok(urls.every(u=>u.startsWith('https://raw.githubusercontent.com/hoangyennhi2206/firststep-finance/main/public/')));
 fail=true;current=new Date(+now+16*60000);const second=await service.get();assert.deepEqual(second.snapshot,first.snapshot);assert.match(second.lastError,/retained/);assert.equal(second.snapshot.validatedAt,now.toISOString());
});
test('invalid cloud snapshots cannot replace a bundled verified report',async t=>{
 const dir=await temporary(t);await writeFile(path.join(dir,'experian-credit-rates.json'),JSON.stringify(base));const service=createCreditService({directory:pathToFileURL(dir+path.sep),clock:()=>now,fetchImpl:async()=>new Response(JSON.stringify({...next(),scoreModel:'changed'}))});assert.equal((await service.get()).snapshot.period,base.period);
});
test('visible report-check status separates check freshness from the report quarter and flags failed or overdue checks',()=>{
 assert.match(creditCheckMessage({checkedAt:now.toISOString(),outcome:'unchanged'},now),/twice daily/);assert.match(creditCheckMessage({checkedAt:base.validatedAt,outcome:'unchanged'},now),/overdue/);assert.match(creditCheckMessage({checkedAt:now.toISOString(),outcome:'review-needed'},now),/review needed/);
});
test('a new accepted quarter reaches calculator, source cards and learning guides while existing comparisons stay frozen',()=>{
 const profile={category:'new',credit:'good',year:2026,mileage:0,price:33000,down:3000,trade:0,term:60};const old=buildBuyerComparison({profile,mode:'terms',estimateBasis:'credit',secondTerm:48},now);assert.equal(old.scenarios[0].annualRate,6.2);
 assert.equal(acceptCreditSnapshot(next(),now),true);assert.equal(referenceRate('good','new').rate,6.3);assert.equal(creditEstimate(profile).period,'Q4 2026');assert.equal(creditEstimate({...profile,category:'refinance'}).rate,8.95);assert.match(renderRateEvidence(),/Q4 2026/);assert.match(guides.sources.body,/Q4 2026/);assert.match(guides.rates.body,/Q4 2026/);assert.equal(old.scenarios[0].annualRate,6.2);assert.equal(old.scenarios[0].reference.period,'Q3 2026');assert.throws(()=>{RATE_DATA.tiers.good.new=0;});assert.equal(acceptCreditSnapshot(next(),now),false);
});
