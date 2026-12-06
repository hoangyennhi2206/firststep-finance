import {currentRateStatus,validateCurrentSnapshot} from '../public/current-reference.mjs';
import {validateCaDirectSnapshot} from './ca-services.mjs';
import {validateBankSnapshot,bankRateStatus} from '../public/bank-reference.mjs';
import {validateTierSnapshot} from '../public/lender-tier.mjs';
const root='https://raw.githubusercontent.com/hoangyennhi2206/firststep-finance/main/public/';
const day=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(d);
async function saved(file,{now=new Date(),fetchImpl=fetch}={}){
  const r=await fetchImpl(root+file+'?verified='+now.getTime(),{signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!r.ok)throw new Error('Scheduled rate copy unavailable.');
  return {data:await r.json(),now};
}
export async function fetchSavedNavy(options){
  const {data,now}=await saved('current-auto-rates.json',options);validateCurrentSnapshot(data);
  if(new Date(data.checkedAt)>now||currentRateStatus(data,now).state!=='fresh')throw new Error('Scheduled Navy Federal copy is not verified today.');
  return data;
}
export async function fetchSavedGolden(options){
  const {data,now}=await saved('ca-lender-reference.json',options);validateCaDirectSnapshot(data);
  if(new Date(data.checkedAt)>now||day(new Date(data.checkedAt))!==day(now))throw new Error('Scheduled Golden 1 copy is not verified today.');
  return data;
}
export async function fetchSavedBank(options){const {data,now}=await saved('bank-auto-rates.json',options);const s=validateBankSnapshot(data,now);if(bankRateStatus(s,now)!=='fresh')throw Error('Saved bank APR is not verified today.');return s;}
export async function fetchSavedTier(options){const {data,now}=await saved('lender-tier-rates.json',options);const s=validateTierSnapshot(data,now);if(new Date(s.checkedAt)>now||day(new Date(s.checkedAt))!==day(now))throw Error('Saved credit-union tier table is not verified today.');return s;}
