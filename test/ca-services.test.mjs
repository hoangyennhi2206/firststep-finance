import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupCaAddress,fetchCaDirectSnapshot,validateCaDirectSnapshot,createCaDirectService} from '../lib/ca-services.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const address={address:'450 N St',city:'Sacramento',zip:'95814',consent:true};
const response=(extra={})=>({taxRateInfo:[{rate:.0875,jurisdiction:'SACRAMENTO',county:'SACRAMENTO',city:'SACRAMENTO',tac:'123'}],geocodeInfo:{confidence:'High',matchCodes:['Good'],formattedAddress:'450 N St, Sacramento, CA 95814'},...extra});
test('the official address lookup sends only address inputs after affirmative consent',async()=>{
  let requested=null;const result=await lookupCaAddress(address,{fetchImpl:async url=>{requested=new URL(url);return {ok:true,json:async()=>response()};},now:new Date('2026-12-02T20:00:00Z')});
  assert.equal(requested.hostname,'services.maps.cdtfa.ca.gov');assert.deepEqual([...requested.searchParams.keys()].sort(),['address','city','zip']);assert.equal(result.candidates[0].rate,.0875);assert.equal(result.requiresConfirmation,true);
  assert.equal(result.matchedZip,'95814');
});
test('no address is transmitted without consent or with invalid California inputs',async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;};
  await assert.rejects(lookupCaAddress({...address,consent:false},{fetchImpl}),/Consent/);
  await assert.rejects(lookupCaAddress({...address,zip:'10001'},{fetchImpl}),/California/);assert.equal(calls,0);
});
test('boundary jurisdictions remain separate choices instead of choosing a convenient rate',async()=>{
  const data=response({taxRateInfo:[{rate:.095,jurisdiction:'AREA A'},{rate:.1025,jurisdiction:'AREA B'}]});
  const result=await lookupCaAddress(address,{fetchImpl:async()=>({ok:true,json:async()=>data})});assert.equal(result.candidates.length,2);assert.equal(result.requiresConfirmation,true);
});
test('low-confidence, non-California, missing, and failed tax responses never create a guessed rate',async()=>{
  for(const data of [response({geocodeInfo:{confidence:'Low'}}),response({geocodeInfo:{confidence:'High',matchCodes:['Good'],formattedAddress:'450 N St, Reno, NV 89501'}}),response({taxRateInfo:[]})])await assert.rejects(lookupCaAddress(address,{fetchImpl:async()=>({ok:true,json:async()=>data})}));
  await assert.rejects(lookupCaAddress(address,{fetchImpl:async()=>({ok:false})}),/unavailable/);
});
test('California lender parsing preserves general minima without inventing an auto effective date or term',async()=>{
  const html='<h3>New Auto</h3><p>As low as 5.24% APR*</p><h3>Used Auto</h3><p>As low as 5.49% APR*</p>';
  const s=await fetchCaDirectSnapshot({fetchImpl:async()=>({ok:true,text:async()=>html}),now:new Date('2026-12-02T20:00:00Z')});
  assert.deepEqual(s.minimumApr,{new:5.24,used:5.49});assert.equal(s.asOf,null);assert.equal(s.termSpecific,false);assert.equal(s.channel,'direct');assert.equal(s.eligibleState,'CA');
});
test('changed or invalid lender data is rejected rather than synthesized',async()=>{
  await assert.rejects(fetchCaDirectSnapshot({fetchImpl:async()=>({ok:true,text:async()=>'<h3>New RV</h3>As low as 5.24% APR'})}),/changed/);
  assert.throws(()=>validateCaDirectSnapshot({schemaVersion:1,provider:'golden1',channel:'dealer'}),/Invalid/);
});
test('a future-dated cache cannot be presented as fresh or saved current data after a failed check',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'firststep-ca-'));
  try{
    const cacheFile=join(dir,'rates.json');await writeFile(cacheFile,JSON.stringify({schemaVersion:1,provider:'golden1',channel:'direct',eligibleState:'CA',checkedAt:'2026-12-03T20:00:00Z',minimumApr:{new:5,used:6}}));
    const service=createCaDirectService({cacheFile,clock:()=>new Date('2026-12-02T20:00:00Z'),fetchSnapshot:async()=>{throw new Error('offline');}});
    const result=await service.get();assert.equal(result.status,'unavailable');assert.equal(result.snapshot.checkedAt,'2026-12-03T20:00:00Z');
  }finally{await rm(dir,{recursive:true,force:true});}
});
