import {validateTierSnapshot} from './lender-tier.mjs';
import {validateBankSnapshot} from './bank-reference.mjs';
import {BASELINE_RATE_DATA} from './auto-model.mjs';
import {validateCreditSnapshot} from './credit-reference.mjs';
import {validateCurrentSnapshot} from './current-reference.mjs';
import {buildCaliforniaComparison} from './california-model.mjs';

export const DEVICE_STATE_KEY='firststep-finance.device-numbers.v1';
export const DEVICE_PREFERENCE_KEY='firststep-finance.device-saving.v1';
const categories=['new','used','refinance'],modes=['terms','estimate-offer','offers'];
export const SAVED_FIELD_IDS=Object.freeze(('ca-state ca-channel ca-cost-mode bank-rules-lender credit tier-score-model tier-score tier-vehicle-value tier-membership tier-autopay mileage model-year vehicle-make vehicle-model vehicle-name ca-sale-price ca-discount ca-rebate ca-seller ca-tax-mode ca-manual-tax-rate ca-doc-fee ca-bpa ca-charges-confirmed ca-dmv-mode ca-dmv-override ca-vehicle-type ca-renewal ca-zero-emission ca-county ca-smog-area ca-plate ca-smog-certificate ca-county-total ca-replacement-title ca-other-dmv ca-new-tires ca-estimate-ack price down balance current-rate remaining loan-term trade vehicle-value credit-income credit-debt ca-navy-member term-1 horizon rate-increase takehome debt living running-mode running car-insurance car-fuel car-maintenance car-registration car-parking car-other budget-include-extra gross extra-payment '+[0,1].flatMap(i=>['quote-channel','quote-date','quote-label','quote-term','rate','fees','finance','quote-apr','buy'].map(k=>k+'-'+i)).join(' ')+' '+Array.from({length:6},(_,i)=>['ca-item-label','ca-item-amount','ca-item-tax'].map(k=>k+'-'+i).join(' ')).join(' ')).split(/\s+/));
const profileKeys='category state channel navyMembership credit tierScoreModel tierScore tierVehicleValue tierMembership tierAutopay vehicleName year mileage price down trade term balance currentRate remaining vehicleValue'.split(' ');
const quoteKeys='label months rate fees financeFees buyRate disclosedAPR channel quoteDate'.split(' ');
function scalar(value){if(typeof value==='boolean'||value===null)return value;if(typeof value==='number'&&Number.isFinite(value))return value;if(typeof value==='string'&&value.length<=200)return value;throw Error('Unsupported saved value.');}
function pick(input,keys){const result={};for(const key of keys)if(Object.hasOwn(input||{},key))result[key]=scalar(input[key]);return result;}
function timestamp(value,now){const t=Date.parse(value);if(!Number.isFinite(t)||t<Date.UTC(2020,0,1)||t>now.getTime()+60000)throw Error('Invalid saved date.');return new Date(t).toISOString();}
export function savedPrice(input,now=new Date()){
 if(!input)return null;if(!Number.isFinite(input.total)||input.total<=0||input.total>2000000)throw Error('Invalid saved purchase total.');return {total:input.total,calculatedAt:timestamp(input.calculatedAt,now)};
}
export function cleanSavedFields(fields){return pick(fields,SAVED_FIELD_IDS);}
export function savedCreditData(input,now=new Date()){
 if(input?.schemaVersion===1)return validateCreditSnapshot(input,{now});
 const values=d=>JSON.stringify([d?.period,d?.average,d?.tiers]);
 if(values(input)!==values(BASELINE_RATE_DATA))throw Error('Unrecognized credit-rate source.');
 return structuredClone(BASELINE_RATE_DATA);
}
export function savedLenderSnapshot(input){
 validateCurrentSnapshot(input);
 const products=Object.fromEntries(['new','used','refinanceNew','refinanceUsed'].map(k=>[k,{asOf:input.products[k].asOf,rates:input.products[k].rates.map(b=>({minMonths:b.minMonths,maxMonths:b.maxMonths,apr:b.apr}))}]));
 const vehicleRules=Object.fromEntries(['purchase','refinance'].filter(k=>input.vehicleRules?.[k]).map(k=>[k,pick(input.vehicleRules[k],['newMinYear','usedMaxYear','newMileageExclusive','lateModelMileageMax','classicAgeYears'])]));
 return validateCurrentSnapshot({schemaVersion:1,provider:'navy-federal',checkedAt:input.checkedAt,products,vehicleRules});
}
export function cleanSavedComparison(record,now=new Date()){
 if(!record)return null;const calculatedAt=timestamp(record.calculatedAt,now),at=new Date(calculatedAt),raw=record.input;
 if(!modes.includes(raw?.mode)||!['credit','daily','tier','bank'].includes(raw.estimateBasis))throw Error('Invalid saved comparison.');
 const input={profile:pick(raw.profile,profileKeys),mode:raw.mode,estimateBasis:raw.estimateBasis,secondTerm:scalar(raw.secondTerm),horizon:scalar(raw.horizon),quotes:Array.isArray(raw.quotes)?raw.quotes.slice(0,2).map(q=>pick(q,quoteKeys)):[]};
 if(raw.mode!=='offers'){
  if(raw.estimateBasis==='bank')input.bankSnapshot=validateBankSnapshot(raw.bankSnapshot,at);
  else if(raw.estimateBasis==='daily')input.snapshot=savedLenderSnapshot(raw.snapshot);
  else if(raw.estimateBasis==='tier')input.tierSnapshot=validateTierSnapshot(raw.tierSnapshot,at);
  else input.creditData=savedCreditData(raw.creditData,at);
 }
 buildCaliforniaComparison(input,at); // Recompute financial results; never trust stored payment totals or HTML.
 return {calculatedAt,input};
}
function draft(raw,now){
 if(!raw||!modes.includes(raw.mode)||!['credit','daily','tier','bank'].includes(raw.basis))throw Error('Invalid saved draft.');
 return {fields:cleanSavedFields(raw.fields),mode:raw.mode,basis:raw.basis,example:raw.example===true,budgetSubmitted:raw.budgetSubmitted===true,priceEstimate:savedPrice(raw.priceEstimate,now)};
}
export function cleanDeviceState(raw,now=new Date()){
 if(!raw||raw.schemaVersion!==1||!categories.includes(raw.category))throw Error('Unsupported saved numbers.');
 const savedAt=timestamp(raw.savedAt,now),current=draft(raw.current,now),drafts={};
 for(const category of categories)if(raw.drafts?.[category])drafts[category]=draft(raw.drafts[category],now);
 const lastComparison=cleanSavedComparison(raw.lastComparison,now);if(lastComparison&&lastComparison.input.profile.category!==raw.category)throw Error('Saved category mismatch.');
 return {schemaVersion:1,savedAt,category:raw.category,current,drafts,step:[1,2,3].includes(raw.step)?raw.step:1,activeTool:['impact','extra','budget'].includes(raw.activeTool)?raw.activeTool:null,dirty:raw.dirty===true,lastComparison};
}
export function createDeviceStore(storage,{clock=()=>new Date()}={}){
 let enabled=true,available=true,error=null,savedAt=null;
 try{enabled=storage.getItem(DEVICE_PREFERENCE_KEY)!=='off';}catch{available=false;error='Device saving is unavailable. Numbers stay in this tab only.';}
 function load(){if(!available||!enabled)return null;try{const text=storage.getItem(DEVICE_STATE_KEY);if(!text)return null;if(text.length>180000)throw Error('Saved numbers too large.');const state=cleanDeviceState(JSON.parse(text),clock());savedAt=state.savedAt;return state;}catch{error='Saved numbers could not be restored. Please compare again.';return null;}}
 function save(state){if(!available||!enabled)return false;try{const clean=cleanDeviceState({...state,schemaVersion:1,savedAt:clock().toISOString()},clock()),text=JSON.stringify(clean);if(text.length>180000)throw Error('Saved numbers too large.');storage.setItem(DEVICE_STATE_KEY,text);savedAt=clean.savedAt;error=null;return true;}catch{error='Numbers could not be saved on this browser. Keep this tab open or download your comparison.';return false;}}
 function clear(){try{storage.removeItem(DEVICE_STATE_KEY);savedAt=null;error=null;return true;}catch{error='Saved numbers could not be cleared. Use your browser’s site-data settings.';return false;}}
 function setEnabled(value){try{storage.setItem(DEVICE_PREFERENCE_KEY,value?'on':'off');if(!value)storage.removeItem(DEVICE_STATE_KEY);enabled=value;savedAt=value?savedAt:null;error=null;return true;}catch{error='The browser could not change device saving.';return false;}}
 function reloadPreference(){try{enabled=storage.getItem(DEVICE_PREFERENCE_KEY)!=='off';}catch{available=false;}return enabled;}
 return {load,save,clear,setEnabled,reloadPreference,status:()=>({enabled,available,error,savedAt})};
}
export function lenderPricingKey(snapshot){if(!snapshot)return null;try{const s=savedLenderSnapshot(snapshot);return JSON.stringify({products:s.products,vehicleRules:s.vehicleRules});}catch{return null;}}
