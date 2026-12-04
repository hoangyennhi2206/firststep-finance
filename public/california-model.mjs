import {calculateLoan} from './calculator.mjs';
import {buildBuyerComparison} from './buyer-model.mjs';
import {estimateGovernmentExtras} from './california-government-fees.mjs';

export const CA_RULES=Object.freeze({checkedOn:'2026-12-02',registration:76,chp:34,transfer:15,vlf:0.0065,rif:121,tire:1.75,
  dmvUrl:'https://www.dmv.ca.gov/portal/vehicle-registration/registration-fees/',
  calculatorUrl:'https://www.dmv.ca.gov/wasapp/FeeCalculatorWeb/newVehicleForm.do',
  taxUrl:'https://cdtfa.ca.gov/industry/motor-vehicle-dealers/industry-topics.htm',
  addressUrl:'https://gis.cdtfa.ca.gov/',
  docUrl:'https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/collection-and-payment-of-fees-and-penalties/dealers-document-preparation-and-electronic-filing-service-fee/'});
const valid=(value,label,min=0,max=2000000)=>{if(value==null||value===''||!Number.isFinite(Number(value))||Number(value)<min||Number(value)>max)throw new RangeError('Enter a valid '+label+'.');return Number(value);};
export const caMoney=value=>Math.round((Number(value)+Number.EPSILON)*100)/100;
const cents=(value,label)=>Math.round(valid(value,label)*100);
export function requireCalifornia(state){if(state!=='CA')throw new RangeError('FirstStep Finance is currently for California residents registering and primarily using their vehicle in California.');}
export function caTif(value){valid(value,'vehicle value');return value<5000?33:value<25000?66:value<35000?132:value<60000?198:231;}

export function estimateCaDmv(p,now=new Date()){
  const value=valid(p.vehiclePrice,'vehicle price',1),warnings=[];
  if(p.override!=null&&p.override!=='')return {total:caMoney(valid(p.override,'DMV total')),lines:[{label:'Your DMV calculator / itemized quote total',amount:caMoney(Number(p.override))}],warnings,method:'entered-total'};
  if(p.vehicleType!=='passenger')throw new RangeError('For pickups, commercial vehicles, or special registrations, enter the DMV calculator total. Weight and special fees are not modeled.');
  const used=p.category==='used';
  if(used&&!['current','due'].includes(p.renewal))throw new RangeError('Check whether registration renewal is due, or enter a DMV calculator total.');
  if(used&&p.renewal==='due'&&p.zeroEmission&&!Number.isInteger(p.modelYear))throw new RangeError('Choose the ZEV model year to check the road improvement fee, or enter an official DMV total.');
  const lines=[];if(used)lines.push({label:'Ownership transfer',amount:CA_RULES.transfer});
  if(used&&p.renewal==='current')warnings.push('Annual registration fees are not added again. Other transfer assessments can still apply; confirm the DMV total.');
  if(!used||p.renewal==='due'){
    lines.push({label:used?'Registration renewal (assumed due)':'Original registration',amount:CA_RULES.registration},{label:'CHP',amount:CA_RULES.chp},{label:'Vehicle license fee · 0.65% of entered vehicle price',amount:caMoney(value*CA_RULES.vlf)},{label:'Transportation improvement fee',amount:caTif(value)});
    if(used&&p.zeroEmission&&p.modelYear>=2020)lines.push({label:'ZEV road improvement fee · renewal',amount:CA_RULES.rif});
  }
  const governmentExtras=p.governmentFees?estimateGovernmentExtras(p,now):null;
  if(governmentExtras){lines.push(...governmentExtras.lines);warnings.push(...governmentExtras.warnings);}
  if(p.otherFees==null||p.otherFees==='')warnings.push(governmentExtras?'Additional record-specific government charges are not confirmed. This remains a partial DMV estimate.':'Local, smog, plate, and other DMV charges are not yet confirmed. This is a partial DMV estimate.');
  else lines.push({label:governmentExtras?'Additional government fees entered by you':'Other DMV / local fees entered by you',amount:caMoney(valid(p.otherFees,'other DMV fees'))});
  warnings.push('Assumes a standard passenger vehicle, no exemptions, arrears, penalties, or special plates. Check the official DMV calculator.');
  return {total:caMoney(lines.reduce((n,l)=>n+l.amount,0)),lines,warnings,governmentExtras,method:governmentExtras?'modeled-base-plus-government-estimates':'modeled-base-fees'};
}

export function estimateCaliforniaPurchase(p,now=new Date()){
  requireCalifornia(p.state);
  if(p.seller!=='ca-dealer')throw new RangeError('The itemized estimator covers licensed California dealer purchases. For a private-party or out-of-state purchase, use a written all-in total and the DMV calculator.');
  const sale=cents(p.salePrice,'vehicle selling price'),discount=cents(p.discount??0,'dealer discount'),rebate=cents(p.rebate??0,'manufacturer rebate'),doc=cents(p.docFee,'document processing charge');
  if(sale<=discount)throw new RangeError('The dealer discount must be less than the selling price.');
  const rate=valid(p.taxRate,'address tax rate',0.01,0.2);
  if(!p.taxConfirmed)throw new RangeError('Confirm the tax jurisdiction/address, or confirm the rate you checked with CDTFA.');
  const items=(p.items||[]).map(item=>({label:String(item.label||'Itemized dealer charge').slice(0,70),amount:cents(item.amount,'itemized charge'),taxable:item.taxable!==false}));
  const taxable=sale-discount+doc+items.filter(i=>i.taxable).reduce((n,i)=>n+i.amount,0),tax=Math.round(taxable*rate);
  const dmv=estimateCaDmv({...p,vehiclePrice:(sale-discount)/100},now);
  const tires=valid(p.newTires??0,'number of new tires',0,12);if(!Number.isInteger(tires))throw new RangeError('Use a whole number of new tires.');
  const tireFee=Math.round(tires*CA_RULES.tire*100),total=sale-discount+doc+items.reduce((n,i)=>n+i.amount,0)+tax+Math.round(dmv.total*100)+tireFee-rebate;
  if(total<=0)throw new RangeError('Check the rebate and purchase amounts.');
  const warnings=[...dmv.warnings];
  if(!p.chargesConfirmed)warnings.push('Dealer document and additional charges are planning entries until checked against an itemized buyer’s order.');
  if(doc>(p.bpa==='no'?7000:8500))warnings.push('The document charge exceeds the DMV guide’s published $70 non-partner / $85 partner reference. Ask the dealer to explain and verify the current rule.');
  return {total:total/100,tax:tax/100,taxableBase:taxable/100,startingPrice:sale/100,discount:discount/100,vehiclePrice:(sale-discount)/100,docFee:doc/100,rebate:rebate/100,tireFee:tireFee/100,items:items.map(i=>({...i,amount:i.amount/100})),dmv,warnings,taxRate:rate,taxSource:p.taxSource||'Entered by you',isEstimate:true};
}

export function validateCaPricing({state,channel,basis,navyMembership}){
  requireCalifornia(state);
  if(!['direct','dealer'].includes(channel))throw new RangeError('Choose direct lending or dealer-arranged financing.');
  if(basis==='daily'&&channel!=='direct')throw new RangeError('The daily term-specific reference is direct-lender pricing. Enter a dealer offer, or choose the separately labeled historical context.');
  if(basis==='daily'&&navyMembership!=='yes')throw new RangeError('Confirm Navy Federal membership eligibility before using its advertised direct-lender minimum.');
}
export function buildCaliforniaComparison(input,now=new Date()){
  requireCalifornia(input.profile?.state);
  if(input.mode!=='offers')validateCaPricing({state:input.profile.state,channel:input.profile.channel,basis:input.estimateBasis,navyMembership:input.profile.navyMembership});
  return buildBuyerComparison(input,now);
}

const day=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export function checkCaQuote(forecast,q,now=new Date()){
  if(!forecast)throw new RangeError('Freeze an estimate before adding a quote.');
  const today=day(now);if(!/^\d{4}-\d{2}-\d{2}$/.test(q.date||'')||new Date(q.date+'T12:00:00Z').toISOString().slice(0,10)!==q.date||q.date>today)throw new RangeError('Use the actual quote date, not a future date.');
  const lender=String(q.lender||'').trim();if(!lender||lender.length>70)throw new RangeError('Add a business name or anonymous offer label, up to 70 characters.');
  const principal=valid(q.principal,'quoted amount financed',1),months=valid(q.months,'quoted term',1,120),monthly=valid(q.monthly,'written monthly payment',0.01),noteRate=valid(q.noteRate,'quoted note rate',0,100),fees=valid(q.fees,'quoted lender fees',0,100000);
  const apr=q.apr==null||q.apr===''?null:valid(q.apr,'disclosed APR',0,100),reasons=[];
  const age=Math.floor((Date.parse(today+'T12:00:00Z')-Date.parse(q.date+'T12:00:00Z'))/86400000);
  if(age>30)reasons.push('Quote is older than 30 days.');
  if(!q.sameVehicle)reasons.push('Same vehicle/scenario is not confirmed.');
  if(q.state!=='CA')reasons.push('Quote is not confirmed for California.');
  if(q.channel!==forecast.channel)reasons.push('Application channel differs.');
  if(q.category!==forecast.category)reasons.push('Loan category differs.');
  if(months!==forecast.months)reasons.push('Loan term differs.');
  if(Math.abs(principal-forecast.principal)>0.011)reasons.push('Amount financed differs, including financed fees.');
  const modeled=calculateLoan(principal,noteRate,months).payment;
  if(Math.abs(monthly-modeled)>1)reasons.push('Written payment differs from standard amortization by over $1; verify the inputs or special loan structure.');
  const matched=!reasons.length,otd=q.otd==null||q.otd===''?null:valid(q.otd,'quoted out-the-door total',1);
  return {id:q.id||'',lender,recordedAt:now.toISOString(),date:q.date,channel:q.channel,category:q.category,principal,months,monthly,noteRate,apr,fees,otd,forecast:{...forecast},matched,reasons,
    paymentGap:matched?caMoney(monthly-forecast.payment):null,aprGap:matched&&apr!=null&&forecast.method==='daily'&&forecast.rateMeasure==='apr'?caMoney(apr-forecast.apr):null,
    otdGap:q.sameVehicle&&q.state==='CA'&&otd!=null&&forecast.otd!=null?caMoney(otd-forecast.otd):null};
}
export const quoteKey=r=>JSON.stringify([r.forecast?.method,r.lender.trim().toLowerCase(),r.date,r.channel,r.category,r.principal,r.months,r.monthly,r.noteRate,r.apr,r.fees]);
export function summarizeCaQuotes(records,forecast){
  const unique=[...new Map(records.map(r=>[quoteKey(r),r])).values()];
  const group=unique.filter(r=>r.forecast.method===forecast?.method&&r.forecast.channel===forecast?.channel&&r.forecast.category===forecast?.category&&r.forecast.months===forecast?.months&&r.forecast.creditTier===forecast?.creditTier&&r.forecast.referencePeriod===forecast?.referencePeriod),matched=group.filter(r=>r.matched),rates=matched.filter(r=>r.aprGap!=null);
  const avg=(items,get)=>items.length?caMoney(items.reduce((n,r)=>n+get(r),0)/items.length):null;
  return {total:group.length,matched:matched.length,excluded:group.length-matched.length,aprCount:rates.length,aprMae:avg(rates,r=>Math.abs(r.aprGap)),aprBias:avg(rates,r=>r.aprGap),paymentMae:avg(matched,r=>Math.abs(r.paymentGap)),independentlyValidated:false};
}
