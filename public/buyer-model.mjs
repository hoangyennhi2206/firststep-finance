import { calculateLoan, evaluateScenario, evaluateRefinance } from './calculator.mjs';
import { RATE_DATA, referenceRate } from './auto-model.mjs';
import { CURRENT_SOURCE, currentReference, currentRateStatus } from './current-reference.mjs';
import {tierReference} from './lender-tier.mjs';
import {bankReference} from './bank-reference.mjs';

export const LOAN_TERMS=Object.freeze([36,48,60,72]);
const numberIn=(n,label,min,max,integer=false)=>{if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw new RangeError(`Enter a valid ${label}.`);return n;};
const term=n=>{if(!LOAN_TERMS.includes(n))throw new RangeError('Choose 36, 48, 60, or 72 months.');return n;};

export function validateBuyerProfile(profile,now=new Date()){
  if(!['new','used','refinance'].includes(profile.category))throw new RangeError('Choose a loan category.');
  referenceRate(profile.credit,profile.category);term(profile.term);
  if(profile.vehicleName!=null&&(typeof profile.vehicleName!=='string'||profile.vehicleName.length>160))throw new RangeError('Use a vehicle name of 160 characters or fewer.');
  if(profile.year!=null)numberIn(profile.year,'model year',1886,now.getFullYear()+1,true);
  if(profile.category!=='new'||profile.mileage!=null)numberIn(profile.mileage,'vehicle mileage',0,2000000,true);
  let principal;
  if(profile.category==='refinance'){
    principal=numberIn(profile.balance,'current principal balance',1,2000000);
    numberIn(profile.currentRate,'current interest rate',0,100);numberIn(profile.remaining,'payments remaining',1,120,true);
  }else{
    numberIn(profile.price,'out-the-door price',1,2000000);
    numberIn(profile.down??0,'down payment',0,2000000);numberIn(profile.trade??0,'trade-in equity',0,2000000);
    principal=profile.price-(profile.down??0)-(profile.trade??0);
    if(principal<=0)throw new RangeError('The down payment and trade-in equity must be less than the out-the-door price.');
  }
  return principal;
}

export function creditEstimate(profile,data=RATE_DATA){
  const ref=referenceRate(profile.credit,profile.category,data);
  return {...ref,sourceType:'credit-average',source:data.source,url:data.url,period:data.period,verified:data.verified,scoreModel:data.scoreModel,rateMeasure:data.rateMeasure,rateType:'Industry average loan rate'};
}

export function publishedBenchmark(profile,months,snapshot,now=new Date()){
  const status=currentRateStatus(snapshot,now);
  if(!status.usable)return {available:false,reason:'Current lender data is unavailable. Credit-score averages and your written offers still work.'};
  const rules=snapshot.vehicleRules?.[profile.category==='refinance'?'refinance':'purchase'];
  let kind=profile.category==='new'?'new':'used',classification='Check the lender’s model-year and mileage definitions.',classified=false,lateModel=false;
  const asOf=snapshot.products[profile.category==='refinance'?'refinanceNew':'new'].asOf,sourceYear=Number(asOf.slice(0,4));
  if(rules&&profile.year!=null){
    if(sourceYear-profile.year>=rules.classicAgeYears)return {available:false,reason:`This lender uses a separate classic/antique vehicle rate schedule at ${rules.classicAgeYears}+ model years. Use a specific lender quote for this vehicle.`};
    if(profile.mileage!=null){
      kind=profile.year>=rules.newMinYear&&profile.mileage<=rules.lateModelMileageMax?'new':'used';classified=true;
      lateModel=kind==='new'&&profile.mileage>=rules.newMileageExclusive;
      classification=kind==='new'?(lateModel?'Late-model classification. The lender says mileage can change its rate.':'Fits the lender’s published new-vehicle age/mileage classification.'):'Fits the lender’s published used-vehicle age/mileage classification.';
    }
  }
  const ref=currentReference(snapshot,profile.category==='refinance'?'refinance':kind,months,kind,now);
  return {...ref,available:true,classified,lateModel,classification,source:CURRENT_SOURCE.name};
}

export function planningReference(profile,months,basis,snapshot,now=new Date(),creditData=RATE_DATA,tierSnapshot,bankSnapshot){
  if(basis==='bank'){const ref=bankReference(profile,months,bankSnapshot,now);if(!ref.available)throw new RangeError(ref.reason);return ref;}
  if(basis==='credit')return creditEstimate(profile,creditData);
  if(basis==='tier'){
    const ref=tierReference(profile,months,tierSnapshot,now);
    if(!ref.available)throw new RangeError(ref.reason);
    return ref;
  }
  if(basis!=='daily')throw new RangeError('Choose a planning-rate source.');
  const ref=publishedBenchmark(profile,months,snapshot,now);
  if(!ref.available)throw new RangeError(ref.reason);
  return {...ref,rateType:'Advertised APR reference'};
}

export function buildBuyerComparison(input,now=new Date()){
  const {profile,mode='terms',estimateBasis='credit',snapshot,horizon=36}=input;
  const basePrincipal=validateBuyerProfile(profile,now);numberIn(horizon,'future payoff month',1,120,true);
  if(!['terms','estimate-offer','offers'].includes(mode))throw new RangeError('Choose a comparison type.');
  const estimate=months=>{
    const ref=planningReference(profile,term(months),estimateBasis,snapshot,now,input.creditData,input.tierSnapshot,input.bankSnapshot);
    return {months,annualRate:ref.rate,fees:0,financeFees:false,feesKnown:false,buyRate:null,disclosedAPR:null,basis:estimateBasis,rateType:ref.rateType,reference:ref};
  };
  const quote=index=>{
    const q=input.quotes?.[index];if(!q)throw new RangeError('Enter your lender offer.');
    term(q.months);numberIn(q.rate,'offer interest rate',0,100);numberIn(q.fees,'itemized loan fees',0,100000);
    if(q.buyRate!=null)numberIn(q.buyRate,'disclosed buy rate',0,100);
    if(q.disclosedAPR!=null)numberIn(q.disclosedAPR,'disclosed APR',0,100);
    if(q.label!=null&&(typeof q.label!=='string'||q.label.length>40))throw new RangeError('Keep offer labels within 40 characters.');
    return {months:q.months,annualRate:q.rate,fees:q.fees,financeFees:!!q.financeFees,feesKnown:true,buyRate:q.buyRate??null,disclosedAPR:q.disclosedAPR??null,basis:'quote',rateType:'Note interest rate',reference:null,label:q.label?.trim()||`Offer ${index+1}`,channel:q.channel||null,quoteDate:q.quoteDate||null};
  };
  let definitions;
  if(mode==='terms'){if(input.secondTerm===profile.term)throw new RangeError('Choose a different second term.');definitions=[{...estimate(profile.term),name:`${profile.term}-month plan`},{...estimate(term(input.secondTerm)),name:`${input.secondTerm}-month plan`}];}
  else if(mode==='estimate-offer'){const offered=quote(1);definitions=[{...estimate(offered.months),name:'Planning estimate'},{...offered,name:input.quotes?.[1]?.label?.trim()||'Your lender offer'}];}
  else definitions=[0,1].map(index=>{const offered=quote(index);return {...offered,name:offered.label};});
  const scenarios=definitions.map(def=>{
    const calculated=evaluateScenario({basePrincipal,annualRate:def.annualRate,months:def.months,fees:def.fees,financeFees:def.financeFees,horizonMonths:horizon,down:profile.category==='refinance'?0:(profile.down??0)});
    return {...calculated,...def,totalPayments:calculated.payment*def.months,markup:def.buyRate==null?null:def.annualRate-def.buyRate};
  });
  const lowest=Math.min(...scenarios.map(s=>s.financingCost));
  const refinance=profile.category==='refinance';
  const current=refinance?calculateLoan(profile.balance,profile.currentRate,profile.remaining):null;
  const refinanceResults=refinance?scenarios.map(s=>evaluateRefinance({balance:profile.balance,currentRate:profile.currentRate,remainingMonths:profile.remaining},s)):null;
  return {profile,mode,estimateBasis,horizon,basePrincipal,scenarios,lowestCost:scenarios.map(s=>Math.abs(s.financingCost-lowest)<0.005),refinance,current,refinanceResults};
}
