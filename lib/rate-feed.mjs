import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { CURRENT_SOURCE, TERM_BANDS, easternDay, validateCurrentSnapshot, currentRateStatus } from '../public/current-reference.mjs';

const clean = html => html.replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/g,' ').replace(/&(?:ndash|mdash);|[–—]/g,'-').replace(/\s+/g,' ').trim();
const months={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};

export function parseLenderPage(html, now=new Date()) {
  if(typeof html!=='string'||html.length>2000000)throw new Error('Invalid lender response.');
  const text=clean(html), match=text.match(/Rates as of\s+([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})\s+ET\b/i);
  if(!match||!months[match[1].slice(0,3).toLowerCase()])throw new Error('The lender effective date could not be verified.');
  const month=months[match[1].slice(0,3).toLowerCase()];
  const asOf=`${match[3]}-${String(month).padStart(2,'0')}-${match[2].padStart(2,'0')}`;
  if(new Date(asOf).toISOString().slice(0,10)!==asOf||asOf>easternDay(now))throw new Error('Invalid lender effective date.');
  for(const table of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows=[...table[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(row=>[...row[0].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(cell=>clean(cell[1])));
    const header=rows.find(row=>/^Loan (?:Term|Type)$/i.test(row[0]||''));
    const fresh=rows.find(row=>/^New Auto Loan APR as low as/i.test(row[0]||''));
    const used=rows.find(row=>/^Used Auto Loan APR as low as/i.test(row[0]||''));
    if(!header||!fresh||!used)continue;
    const read=row=>TERM_BANDS.map(([min,max])=>{
      const col=header.findIndex(label=>new RegExp(`^${min}\\s*-\\s*${max} Months$`,'i').test(label));
      const rate=col>0?row[col]?.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*%/):null;
      if(!rate)throw new Error('A required lender term or APR is missing.');
      const apr=Number(rate[1]);if(apr<0||apr>40)throw new Error('Lender APR outside accepted range.');
      return {minMonths:min,maxMonths:max,apr};
    });
    const year=text.match(/New Vehicles:\s*(\d{4})\s+and newer/i);
    const miles=text.match(/under\s+([\d,]+)\s+miles[\s\S]*?between\s+([\d,]+)\s+and\s+([\d,]+)\s+miles/i);
    const older=text.match(/Used Vehicles:\s*(\d{4})\s+and older/i);
    const classic=text.match(/Vehicles\s+(\d+)\s+years or older/i);
    const vehicleRules=year&&miles&&older&&classic&&miles[1].replaceAll(',','')===miles[2].replaceAll(',','')?{newMinYear:Number(year[1]),newMileageExclusive:Number(miles[1].replaceAll(',','')),lateModelMileageMax:Number(miles[3].replaceAll(',','')),usedMaxYear:Number(older[1]),classicAgeYears:Number(classic[1])}:null;
    return {asOf,new:read(fresh),used:read(used),vehicleRules};
  }
  throw new Error('The lender rate table has changed.');
}

export async function fetchCurrentSnapshot({fetchImpl=fetch,now=new Date()}={}) {
  async function get(url){
    const response=await fetchImpl(url,{signal:AbortSignal.timeout(10000),redirect:'error',headers:{Accept:'text/html','User-Agent':'FirstStepFinance/3.1 public-rate-check'}});
    if(!response.ok)throw new Error(`Lender request returned ${response.status}.`);
    return parseLenderPage(await response.text(),now);
  }
  const [purchase,refinance]=await Promise.all([get(CURRENT_SOURCE.url),get(CURRENT_SOURCE.refinanceUrl)]);
  return validateCurrentSnapshot({schemaVersion:1,provider:'navy-federal',checkedAt:now.toISOString(),vehicleRules:{purchase:purchase.vehicleRules,refinance:refinance.vehicleRules},products:{
    new:{asOf:purchase.asOf,rates:purchase.new},used:{asOf:purchase.asOf,rates:purchase.used},
    refinanceNew:{asOf:refinance.asOf,rates:refinance.new},refinanceUsed:{asOf:refinance.asOf,rates:refinance.used}
  }});
}

export function createRateService({cacheFile,fetchSnapshot=fetchCurrentSnapshot,fetchFallback,clock=()=>new Date()}={}) {
  let snapshot=null,pending=null,lastAttemptAt=null,lastError=null,referenceOrigin='saved-cache';
  const ready=readFile(cacheFile,'utf8').then(text=>{snapshot=validateCurrentSnapshot(JSON.parse(text));}).catch(()=>{});
  async function refresh(){
    await ready;
    if(pending)return pending;
    const now=clock();
    if(snapshot&&currentRateStatus(snapshot,now).state==='fresh')return;
    if(lastAttemptAt&&now-new Date(lastAttemptAt)<3600000)return;
    lastAttemptAt=now.toISOString();
    pending=(async()=>{
      try {
        let next,origin='official-source';
        try{next=await fetchSnapshot({now});}catch(e){if(!fetchFallback)throw e;next=await fetchFallback({now});origin='scheduled-copy';}
        const updated=validateCurrentSnapshot(next);
        if(!currentRateStatus(updated,now).usable)throw new Error('Lender data is not usable.');
        await mkdir(path.dirname(cacheFile),{recursive:true});
        await writeFile(cacheFile+'.tmp',JSON.stringify(updated,null,2)+'\n');
        await rename(cacheFile+'.tmp',cacheFile);
        snapshot=updated;lastError=null;referenceOrigin=origin;
      }catch(error){lastError='Daily rate check did not succeed. Showing the last verified data, if available.';}
    })().finally(()=>{pending=null;});
    return pending;
  }
  return {refresh,async get(){await refresh();return {snapshot,status:currentRateStatus(snapshot,clock()).state,lastAttemptAt,lastError,referenceOrigin,checkTimeZone:'America/New_York'};}};
}
