import {validateCurrentSnapshot,currentRateStatus} from '../public/current-reference.mjs';
import {validateCaDirectSnapshot} from '../lib/ca-services.mjs';
import {validateBankSnapshot,bankRateStatus} from '../public/bank-reference.mjs';
import {validateTierSnapshot} from '../public/lender-tier.mjs';
import {validateCreditSnapshot} from '../public/credit-reference.mjs';
const site='https://firststep-finance-california.onrender.com',now=new Date();
const pacific=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(d);
const checks=await Promise.allSettled(['/api/auto-rates','/api/ca-lender-reference','/api/bank-auto-rates','/api/lender-tier-rates','/api/credit-rates'].map(async(route,i)=>{
  const r=await fetch(site+route,{signal:AbortSignal.timeout(120000)});if(!r.ok)throw new Error(route+' HTTP '+r.status);
  const data=await r.json(),s=data.snapshot;
  if(i===0){validateCurrentSnapshot(s);if(currentRateStatus(s,now).state!=='fresh')throw new Error('Navy Federal live reference is not verified today.');}
  else if(i===1){validateCaDirectSnapshot(s);if(new Date(s.checkedAt)>now||pacific(new Date(s.checkedAt))!==pacific(now))throw new Error('Golden 1 live reference is not verified today.');}
  else if(i===2){validateBankSnapshot(s,now);if(bankRateStatus(s,now)!=='fresh')throw new Error('Bank of America California reference is not verified today.');}
  else if(i===3){validateTierSnapshot(s,now);if(new Date(s.checkedAt)>now||pacific(new Date(s.checkedAt))!==pacific(now))throw Error('SCCCU tier table is not verified today.');}
  else{validateCreditSnapshot(s,{now});const checked=Date.parse(data.status?.checkedAt);if(!Number.isFinite(checked)||checked>now||pacific(new Date(checked))!==pacific(now)||!['unchanged','updated'].includes(data.status.outcome)||data.lastError)throw Error('Experian report discovery has not passed a current-day check. Last check: '+data.status?.checkedAt);}
  return {route,verifiedAt:i===4?data.status.checkedAt:s.checkedAt,status:i===4?data.status.outcome:data.status,referenceOrigin:data.referenceOrigin,reportPeriod:i===4?s.period:undefined};
}));
checks.forEach(c=>console.log(c.status==='fulfilled'?JSON.stringify(c.value):String(c.reason)));
if(checks.some(c=>c.status==='rejected'))process.exitCode=1;
