import {readFile} from 'node:fs/promises';
import {validateCreditSnapshot,quarterNumber} from '../public/credit-reference.mjs';
const repository='https://raw.githubusercontent.com/hoangyennhi2206/firststep-finance/main/public/';
export function createCreditService({directory,fetchImpl=fetch,clock=()=>new Date(),interval=15*60*1000}={}){
  let snapshot=null,status=null,lastAttempt=0,pending=null,lastError=null;
  const ready=(async()=>{try{snapshot=validateCreditSnapshot(JSON.parse(await readFile(new URL('experian-credit-rates.json',directory),'utf8')),{now:clock()});}catch{}try{status=JSON.parse(await readFile(new URL('experian-update-status.json',directory),'utf8'));}catch{}})();
  async function remote(file){const response=await fetchImpl(repository+file+'?checked='+clock().getTime(),{signal:AbortSignal.timeout(12000),redirect:'error'});if(!response.ok)throw Error('Reference unavailable.');const body=await response.text();if(body.length>40000)throw Error('Reference too large.');return JSON.parse(body);}
  async function refresh(){
    if(pending)return pending;
    pending=(async()=>{await ready;lastAttempt=clock().getTime();const results=await Promise.allSettled([remote('experian-credit-rates.json'),remote('experian-update-status.json')]);
      try{if(results[0].status!=='fulfilled')throw results[0].reason;const next=validateCreditSnapshot(results[0].value,{now:clock(),previous:snapshot});snapshot=next;lastError=null;}catch{lastError='The latest report check could not be loaded. Last verified averages retained.';}
      if(results[1].status==='fulfilled'){
        try{
        const s=results[1].value,t=Date.parse(s?.checkedAt);
        if(s?.schemaVersion===1&&Number.isFinite(t)&&t<=clock().getTime()+60000&&t>=Date.parse(status?.checkedAt||'1970-01-01')&&['updated','unchanged','review-needed'].includes(s.outcome)&&(!s.period||snapshot&&quarterNumber(s.period)===quarterNumber(snapshot.period)))status={schemaVersion:1,checkedAt:new Date(t).toISOString(),outcome:s.outcome,period:s.period};
        }catch{/* Malformed check metadata cannot interrupt the retained rate data. */}
      }
    })().finally(()=>pending=null);return pending;
  }
  async function get(){await ready;if(clock().getTime()-lastAttempt>=interval)await refresh();return {snapshot:structuredClone(snapshot),status:structuredClone(status),lastError};}
  return {get,refresh};
}
