import {monthlyContext} from './auto-model.mjs';
const supplied=v=>v!==null&&v!==undefined&&v!=='';
const cents=n=>Math.round((n+Number.EPSILON)*100);
const amount=(v,label,max=10000000)=>{if(!supplied(v)||!Number.isFinite(v)||v<0||v>max)throw new RangeError('Enter a valid '+label+'.');return cents(v)/100;};
export const CAR_COST_FIELDS=Object.freeze([
  ['insurance','Insurance'],['fuel','Fuel / charging'],['maintenance','Maintenance / repairs'],
  ['registration','Registration renewal reserve'],['parking','Parking / tolls'],['other','Other car costs']
]);
export function carRunningCosts(profile){
  if(!['total','itemized'].includes(profile.runningMode))throw new RangeError('Choose how to enter car running costs.');
  if(profile.runningMode==='total')return supplied(profile.running)?{total:amount(profile.running,'monthly car running costs'),lines:[{key:'running',label:'Car running costs',monthly:amount(profile.running,'monthly car running costs')}],missing:[]}:{total:null,lines:[],missing:['car running costs']};
  const missing=CAR_COST_FIELDS.filter(([key])=>!supplied(profile[key])).map(([,label])=>label);
  const lines=CAR_COST_FIELDS.filter(([key])=>supplied(profile[key])).map(([key,label])=>{const v=amount(profile[key],label);return {key,label,monthly:key==='registration'?cents(v/12)/100:v};});
  return {total:missing.length?null:lines.reduce((n,l)=>n+cents(l.monthly),0)/100,lines,missing};
}
export function monthlyCarBudget(profile,scenario,{extra=0,includeExtra=false}={}){
  const costs=carRunningCosts(profile),extraPayment=includeExtra?amount(extra,'extra monthly principal payment',10000):0;
  if(!Number.isFinite(scenario?.payment)||scenario.payment<0)throw new RangeError('Create a valid loan comparison first.');
  const regularPayment=cents(scenario.payment)/100;
  const context=monthlyContext({...profile,running:costs.total},scenario);
  const totalCarCost=costs.total==null?null:(cents(regularPayment)+cents(costs.total)+cents(extraPayment))/100;
  const remaining=context.remaining==null?null:(cents(context.remaining)-cents(extraPayment))/100;
  return {regularPayment,running:costs.total,lines:costs.lines,extraPayment,totalCarCost,remaining,
    shareOfTakeHome:totalCarCost!=null&&supplied(profile.takehome)?totalCarCost/(cents(profile.takehome)/100)*100:null,
    missing:[...new Set([...context.missing.filter(x=>x!=='car running costs'),...costs.missing])]};
}
