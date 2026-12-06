export const TIER_SOURCE=Object.freeze({provider:'scccu',name:'Santa Cruz Community Credit Union',url:'https://scccu.org/services/rates/',membershipUrl:'https://scccu.org/open-account/',terms:[48,60,72],scoreMinimums:[740,700,655,625,570,300],ltvLimits:[135,125,120,115,100,90]});
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
export function validateTierSnapshot(raw,now=new Date()){
  if(raw?.schemaVersion!==1||raw.provider!==TIER_SOURCE.provider||raw.url!==TIER_SOURCE.url||raw.rulesVersion!==1)throw Error('Unrecognized lender table.');
  const checked=Date.parse(raw.checkedAt);
  if(!Number.isFinite(checked)||checked>now.getTime()+60000)throw Error('Invalid lender verification date.');
  if(!Array.isArray(raw.rows)||raw.rows.length!==6)throw Error('Incomplete lender credit tiers.');
  const rows=raw.rows.map((row,i)=>{
    if(row.minScore!==TIER_SOURCE.scoreMinimums[i]||row.maxLtv!==TIER_SOURCE.ltvLimits[i]||!Array.isArray(row.aprs)||row.aprs.length!==4)throw Error('Lender tier rules changed.');
    const aprs=row.aprs.map((v,j)=>{if(v===null&&j===3&&i>=4)return null;if(!finite(v,0,36)||j&&v<row.aprs[j-1])throw Error('Invalid lender APR.');if(i&&v<raw.rows[i-1].aprs[j])throw Error('Inconsistent credit tiers.');return v;});
    return {minScore:row.minScore,maxLtv:row.maxLtv,aprs};
  });
  return {schemaVersion:1,provider:TIER_SOURCE.provider,name:TIER_SOURCE.name,url:TIER_SOURCE.url,rulesVersion:1,checkedAt:new Date(checked).toISOString(),rows};
}
export function tierPricingKey(snapshot){if(!snapshot)return null;return JSON.stringify({rulesVersion:snapshot.rulesVersion,rows:snapshot.rows});}
export function tierReference(profile,months,snapshot,now=new Date()){
  const unavailable=reason=>({available:false,reason});
  let s;try{s=validateTierSnapshot(snapshot,now);}catch{return unavailable('The lender table is unavailable. Use another reference or a written offer.');}
  const age=now-new Date(s.checkedAt);if(age<0||age>7*86400000)return unavailable('The lender table needs a new source check. Use another reference or a written offer.');
  if(profile.state!=='CA')return unavailable('This calculator is for California.');
  if(profile.channel!=='direct')return unavailable('This is a direct-lender alternative, not dealer pricing. Select the direct-lender route to compare it with a dealer offer.');
  if(profile.category==='refinance')return unavailable('This table is mapped to purchase planning only. A separately confirmed refinance schedule or written quote is needed.');
  if(!['new','used'].includes(profile.category))return unavailable('Choose a new- or used-car purchase.');
  if(profile.tierMembership!=='yes')return unavailable('Confirm membership eligibility with Santa Cruz Community Credit Union. Living in California alone does not qualify everyone.');
  if(profile.tierScoreModel==='no-history')return unavailable('No credit history is not poor credit. This lender offers separate first-time/no-credit programs; request its program quote.');
  if(profile.tierScoreModel!=='fico')return unavailable('A known FICO score is needed for this table. VantageScore and unknown scores are not converted to FICO.');
  if(!Number.isInteger(profile.tierScore)||!finite(profile.tierScore,300,850))return unavailable('Enter your FICO score from 300 to 850. The lender may use a different FICO version.');
  if(!TIER_SOURCE.terms.includes(months))return unavailable('This lender table is mapped to 48, 60, and 72 months. Choose one of those terms for each option.');
  if(!Number.isInteger(profile.year)||!finite(profile.year,1886,now.getFullYear()+1)||!Number.isInteger(profile.mileage)||!finite(profile.mileage,0,2000000))return unavailable('Add the vehicle model year and mileage in Your details.');
  if(!finite(profile.tierVehicleValue,1,2000000))return unavailable('Enter MSRP for a new car, or retail Kelley Blue Book value for a used car. The lender will verify its own valuation.');
  const rowIndex=s.rows.findIndex(row=>profile.tierScore>=row.minScore),row=s.rows[rowIndex];
  const principal=profile.price-(profile.down??0)-(profile.trade??0);
  if(!finite(principal,0.01,2000000))return unavailable('Check the amount to borrow.');
  if(months===72&&principal<15000)return unavailable('The published 72-month term requires at least $15,000 borrowed. Choose 48 or 60 months.');
  const ltv=principal/profile.tierVehicleValue*100;
  if(ltv>row.maxLtv+1e-9)return unavailable('Your borrowing-to-value is '+ltv.toFixed(1)+'%, above this FICO tier’s published '+row.maxLtv+'% limit. Review the down payment or ask the lender; a higher rate is not invented.');
  // The current HTML schedule specifies two independent one-point used-car adjustments.
  const adjustments=[];
  if(profile.category==='used'&&now.getFullYear()-profile.year>=7)adjustments.push({label:'Used vehicle 7+ years old',points:1});
  if(profile.category==='used'&&profile.mileage>=100000)adjustments.push({label:'Used vehicle 100,000+ miles',points:1});
  if(profile.tierAutopay===true)adjustments.push({label:'Qualifying automatic repayment',points:-0.25});
  const baseApr=row.aprs[[48,60,72].indexOf(months)],rate=Math.round((baseApr+adjustments.reduce((sum,a)=>sum+a.points,0))*100)/100;
  if(rate<0)return unavailable('Confirm the automatic-repayment discount and any rate floor with the lender.');
  return {available:true,rate,baseApr,adjustments,ltv,maxLtv:row.maxLtv,scoreRange:row.minScore===740?'740+':row.minScore+'–'+(s.rows[rowIndex-1].minScore-1),scoreModel:'FICO (self-reported)',source:TIER_SOURCE.name,url:TIER_SOURCE.url,checkedAt:s.checkedAt,asOf:null,period:'Source check '+s.checkedAt.slice(0,10),verified:s.checkedAt,months,rateType:'Lender credit-tier APR reference',rateMeasure:'apr',status:age>86400000?'stale':'current',feesKnown:false,proxy:true,channel:'direct',reason:'Published standard schedule, subject to membership, valuation, credit review, and other lender conditions. Payments use APR as an interest-rate approximation; financing fees remain unknown.'};
}
