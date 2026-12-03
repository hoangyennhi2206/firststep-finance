import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fetchSavedNavy,fetchSavedGolden} from '../lib/rate-backup.mjs';
import {createRateService} from '../lib/rate-feed.mjs';
import {createCaDirectService} from '../lib/ca-services.mjs';
import {updateDailyRates} from '../scripts/update-daily-rates.mjs';
const now=new Date('2026-12-03T18:00:00Z'),yesterday='2026-12-02T18:00:00Z';
const nBase=JSON.parse(await readFile(new URL('../public/current-auto-rates.json',import.meta.url)));
for(const p of Object.values(nBase.products))p.asOf='2026-12-02';
const gBase=JSON.parse(await readFile(new URL('../public/ca-lender-reference.json',import.meta.url)));
const navy=(checkedAt=now.toISOString())=>({...structuredClone(nBase),checkedAt});
const golden=(checkedAt=now.toISOString())=>({...structuredClone(gBase),checkedAt});
const offline=async()=>{throw new Error('Official page unavailable.');};
const response=data=>async()=>({ok:true,json:async()=>data});
async function directory(t){const dir=await mkdtemp(path.join(tmpdir(),'firststep-daily-'));t.after(async()=>{assert.equal(path.dirname(dir),path.resolve(tmpdir()));await rm(dir,{recursive:true,force:true});});return dir;}
async function seed(dir){await writeFile(path.join(dir,'current-auto-rates.json'),JSON.stringify(navy(yesterday)));await writeFile(path.join(dir,'ca-lender-reference.json'),JSON.stringify(golden(yesterday)));}
test('scheduled copies come from the fixed public repository and keep the original successful check time',async()=>{
  let url;const data=navy();const result=await fetchSavedNavy({now,fetchImpl:async u=>{url=new URL(u);return {ok:true,json:async()=>data};}});
  assert.equal(url.hostname,'raw.githubusercontent.com');assert.ok(url.pathname.endsWith('/firststep-finance/main/public/current-auto-rates.json'));assert.equal(result.checkedAt,data.checkedAt);
  const g=await fetchSavedGolden({now,fetchImpl:response(golden())});assert.equal(g.asOf,null);assert.equal(g.termSpecific,false);
});
test('old, future, invalid, and unavailable scheduled copies never become current data',async()=>{
  for(const stamp of [yesterday,'2026-12-03T18:01:00Z']){
    await assert.rejects(fetchSavedNavy({now,fetchImpl:response(navy(stamp))}));
    await assert.rejects(fetchSavedGolden({now,fetchImpl:response(golden(stamp))}));
  }
  await assert.rejects(fetchSavedGolden({now,fetchImpl:response({...golden(),channel:'dealer'})}));
  await assert.rejects(fetchSavedNavy({now,fetchImpl:async()=>({ok:false})}));
});
test('Navy service can use a validated scheduled copy when the official request fails',async t=>{
  const dir=await directory(t);await seed(dir);
  const service=createRateService({cacheFile:path.join(dir,'current-auto-rates.json'),clock:()=>now,fetchSnapshot:offline,fetchFallback:async()=>navy()});
  const r=await service.get();assert.equal(r.status,'fresh');assert.equal(r.referenceOrigin,'scheduled-copy');assert.equal(r.snapshot.checkedAt,now.toISOString());assert.equal(r.snapshot.products.new.asOf,'2026-12-02');
});
test('Golden service can use a current scheduled copy without restamping it at retrieval time',async t=>{
  const dir=await directory(t);await seed(dir);const checked='2026-12-03T17:30:00Z';
  const service=createCaDirectService({cacheFile:path.join(dir,'ca-lender-reference.json'),clock:()=>now,fetchSnapshot:offline,fetchFallback:async()=>golden(checked)});
  const r=await service.get();assert.equal(r.status,'fresh');assert.equal(r.referenceOrigin,'scheduled-copy');assert.equal(r.snapshot.checkedAt,checked);
});
test('failed primary and backup requests preserve last verified snapshot bytes',async t=>{
  const dir=await directory(t);await seed(dir);const file=path.join(dir,'ca-lender-reference.json'),before=await readFile(file,'utf8');
  const service=createCaDirectService({cacheFile:file,clock:()=>now,fetchSnapshot:offline,fetchFallback:offline});const r=await service.get();
  assert.equal(r.status,'stale');assert.ok(r.lastError);assert.equal(await readFile(file,'utf8'),before);assert.equal(r.snapshot.checkedAt,yesterday);
});
test('daily job updates independent valid feeds and retains the failed feed timestamp',async t=>{
  const dir=await directory(t);await seed(dir);const oldGolden=await readFile(path.join(dir,'ca-lender-reference.json'),'utf8');
  const r=await updateDailyRates({directory:dir,now,fetchNavy:async()=>navy(),fetchGolden:offline});
  assert.equal(r.feeds.navy.outcome,'updated');assert.equal(r.feeds.golden.outcome,'failed');assert.equal(r.feeds.golden.verifiedAt,yesterday);
  assert.equal(await readFile(path.join(dir,'ca-lender-reference.json'),'utf8'),oldGolden);assert.equal(JSON.parse(await readFile(path.join(dir,'current-auto-rates.json'))).checkedAt,now.toISOString());
});
test('failed daily checks record an attempt without changing the successful check dates or rates',async t=>{
  const dir=await directory(t);await seed(dir);const before=await Promise.all(['current-auto-rates.json','ca-lender-reference.json'].map(f=>readFile(path.join(dir,f),'utf8')));
  const r=await updateDailyRates({directory:dir,now,fetchNavy:offline,fetchGolden:offline});assert.equal(r.attemptedAt,now.toISOString());
  const after=await Promise.all(['current-auto-rates.json','ca-lender-reference.json'].map(f=>readFile(path.join(dir,f),'utf8')));assert.deepEqual(after,before);assert.ok(Object.values(r.feeds).every(f=>f.verifiedAt===yesterday&&f.outcome==='failed'));
});
test('a daily job refuses stale or malformed download results instead of overwriting a good snapshot',async t=>{
  const dir=await directory(t);await seed(dir);const before=await readFile(path.join(dir,'current-auto-rates.json'),'utf8');
  const r=await updateDailyRates({directory:dir,now,fetchNavy:async()=>navy(yesterday),fetchGolden:async()=>({...golden(),minimumApr:{new:999,used:5}})});
  assert.ok(Object.values(r.feeds).every(f=>f.outcome==='failed'));assert.equal(await readFile(path.join(dir,'current-auto-rates.json'),'utf8'),before);
});

test('transient source failures retry independently, bounded at three attempts',async t=>{
  const dir=await directory(t);await seed(dir);let navyCalls=0,goldenCalls=0;
  const r=await updateDailyRates({directory:dir,now,fetchNavy:async()=>{navyCalls++;if(navyCalls<3)throw new Error('Temporary network failure.');return navy();},fetchGolden:async()=>{goldenCalls++;throw new Error('Unavailable.');}});
  assert.equal(navyCalls,3);assert.equal(goldenCalls,3);assert.equal(r.feeds.navy.outcome,'updated');assert.equal(r.feeds.golden.outcome,'failed');assert.equal(r.feeds.golden.verifiedAt,yesterday);
});
