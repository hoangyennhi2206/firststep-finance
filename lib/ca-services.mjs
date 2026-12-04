import {readFile,writeFile,rename} from 'node:fs/promises';
import {matchedCaliforniaZip} from '../public/california-address-context.mjs';
export const CA_LENDER_URL='https://www.golden1.com/manage-accounts/all-rates';
export function validateCaDirectSnapshot(s){if(s?.schemaVersion!==1||s.provider!=='golden1'||s.channel!=='direct'||s.eligibleState!=='CA'||!Number.isFinite(Date.parse(s.checkedAt))||['new','used'].some(k=>!Number.isFinite(s.minimumApr?.[k])||s.minimumApr[k]<0||s.minimumApr[k]>40))throw new Error('Invalid California lender snapshot.');return s;}
export async function fetchCaDirectSnapshot({fetchImpl=fetch,now=new Date()}={}){
  const r=await fetchImpl(CA_LENDER_URL,{signal:AbortSignal.timeout(45000),redirect:'error',headers:{Accept:'text/html','User-Agent':'FirstStepFinance/6.1 public-rate-check'}});if(!r.ok)throw new Error('California lender page returned HTTP '+r.status+'.');
  const html=await r.text();if(html.length>3000000)throw new Error('Unexpected lender response.');
  const rate=kind=>{const expression=new RegExp('<h[2-6][^>]*>\\s*'+kind+' Auto\\s*<\\/h[2-6]>[\\s\\S]{0,2500}?As low as\\s*(\\d+(?:\\.\\d+)?)\\s*%\\s*APR','i'),m=html.match(expression);if(!m)throw new Error('California lender rate section changed.');return Number(m[1]);};
  return validateCaDirectSnapshot({schemaVersion:1,provider:'golden1',name:'Golden 1 Credit Union',channel:'direct',eligibleState:'CA',checkedAt:now.toISOString(),asOf:null,source:CA_LENDER_URL,minimumApr:{new:rate('New'),used:rate('Used')},termSpecific:false,eligibilityUrl:'https://www.golden1.com/loans/auto-loans/new-and-used'});
}
export async function lookupCaAddress(input,{fetchImpl=fetch,now=new Date()}={}){
  const {address,city,zip,consent}=input||{};
  if(consent!==true)throw new Error('Consent is required to send the address to CDTFA.');
  if(typeof address!=='string'||address.length<4||address.length>160||!/[0-9]/.test(address)||/\bp\.?\s*o\.?\s*box\b/i.test(address)||typeof city!=='string'||city.length<2||city.length>80||!/^9[0-6]\d{3}$/.test(zip||''))throw new Error('Enter a California street address, city, and five-digit ZIP.');
  const url='https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByAddress?'+new URLSearchParams({address,city,zip});
  const r=await fetchImpl(url,{signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)throw new Error('CDTFA lookup is unavailable. Use the official lookup and enter its rate.');
  const data=await r.json(),g=data.geocodeInfo;
  if(!g||g.confidence!=='High'||!g.matchCodes?.includes('Good')||!/,\s*CA\s+9[0-6]\d{3}\b/i.test(g.formattedAddress||''))throw new Error('CDTFA could not precisely match a California street address. Check the official map and enter the confirmed rate.');
  if(!Array.isArray(data.taxRateInfo)||!data.taxRateInfo.length||data.taxRateInfo.length>20)throw new Error('No usable California tax jurisdiction was returned.');
  const candidates=data.taxRateInfo.map(row=>{if(!Number.isFinite(row.rate)||row.rate<0.01||row.rate>0.2||typeof row.jurisdiction!=='string')throw new Error('Invalid tax rate response.');return {rate:row.rate,jurisdiction:row.jurisdiction,county:row.county||'',city:row.city||'',tac:row.tac||''};});
  return {candidates,formattedAddress:g.formattedAddress,matchedZip:matchedCaliforniaZip(g.formattedAddress),confidence:g.confidence,checkedAt:now.toISOString(),source:'https://gis.cdtfa.ca.gov/',requiresConfirmation:true};
}
const pacificDay=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(d);
export function createCaDirectService({cacheFile,fetchSnapshot=fetchCaDirectSnapshot,fetchFallback,clock=()=>new Date()}={}){
  let snapshot=null,pending=null,lastAttemptAt=null,lastError=null,referenceOrigin='saved-cache';
  const ready=readFile(cacheFile,'utf8').then(t=>snapshot=validateCaDirectSnapshot(JSON.parse(t))).catch(()=>{});
  const fresh=()=>snapshot&&pacificDay(new Date(snapshot.checkedAt))===pacificDay(clock())&&new Date(snapshot.checkedAt)<=clock();
  async function refresh(){
    await ready;if(pending)return pending;if(fresh()||lastAttemptAt&&clock()-new Date(lastAttemptAt)<3600000)return;lastAttemptAt=clock().toISOString();
    pending=(async()=>{try{
      const now=clock();let data,origin='official-source';
      try{data=await fetchSnapshot({now});}catch(e){if(!fetchFallback)throw e;data=await fetchFallback({now});origin='scheduled-copy';}
      const next=validateCaDirectSnapshot(data);
      if(new Date(next.checkedAt)>now||pacificDay(new Date(next.checkedAt))!==pacificDay(now))throw new Error('New snapshot must be verified today.');
      await writeFile(cacheFile+'.tmp',JSON.stringify(next,null,2)+'\n');await rename(cacheFile+'.tmp',cacheFile);snapshot=next;lastError=null;referenceOrigin=origin;
    }catch{lastError='California lender check did not succeed. Last verified data is retained.';}})().finally(()=>pending=null);return pending;
  }
  return {refresh,async get(){await refresh();const age=snapshot?clock()-new Date(snapshot.checkedAt):Infinity;return {snapshot,status:fresh()?'fresh':age>=0&&age<=7*86400000?'stale':'unavailable',lastError,referenceOrigin};}};
}
