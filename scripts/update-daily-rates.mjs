import {readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {fetchCurrentSnapshot} from '../lib/rate-feed.mjs';
import {fetchCaDirectSnapshot,validateCaDirectSnapshot} from '../lib/ca-services.mjs';
import {validateCurrentSnapshot,currentRateStatus} from '../public/current-reference.mjs';
const pacific=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(d);
export async function updateDailyRates({directory=fileURLToPath(new URL('../public/',import.meta.url)),now=new Date(),fetchNavy=fetchCurrentSnapshot,fetchGolden=fetchCaDirectSnapshot}={}){
  const definitions=[['navy','current-auto-rates.json',fetchNavy,validateCurrentSnapshot],['golden','ca-lender-reference.json',fetchGolden,validateCaDirectSnapshot]];
  const feeds=Object.fromEntries(await Promise.all(definitions.map(async([name,file,fetcher,validate])=>{
    const target=path.join(directory,file);let previous=null;
    try{previous=validate(JSON.parse(await readFile(target,'utf8')));}catch{}
    try{
      let downloaded,lastFailure;
      for(let attempt=0;attempt<3;attempt++){
        try{downloaded=await fetcher({now});lastFailure=null;break;}catch(error){lastFailure=error;}
      }
      if(lastFailure)throw lastFailure;
      const next=validate(downloaded);
      if(new Date(next.checkedAt)>now||(name==='navy'?currentRateStatus(next,now).state!=='fresh':pacific(new Date(next.checkedAt))!==pacific(now)))throw new Error('Snapshot is not verified today.');
      await writeFile(target+'.tmp',JSON.stringify(next,null,2)+'\n');await rename(target+'.tmp',target);
      return [name,{outcome:'updated',verifiedAt:next.checkedAt}];
    }catch(error){const reason=error?.name==='TimeoutError'?'request-timeout':/HTTP \d{3}/.exec(error?.message||'')?.[0]||'download-or-validation-failed';return [name,{outcome:'failed',verifiedAt:previous?.checkedAt??null,reason,message:'Official-source check failed; the previous verified snapshot was retained.'}];}
  })));
  const report={schemaVersion:1,attemptedAt:now.toISOString(),feeds};
  const target=path.join(directory,'apr-update-status.json');await writeFile(target+'.tmp',JSON.stringify(report,null,2)+'\n');await rename(target+'.tmp',target);
  return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const report=await updateDailyRates();console.log(JSON.stringify(report,null,2));
  if(Object.values(report.feeds).some(f=>f.outcome==='failed'))process.exitCode=1;
}
