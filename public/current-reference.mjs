export const CURRENT_SOURCE = Object.freeze({
  name: 'Navy Federal Credit Union',
  url: 'https://www.navyfederal.org/loans-cards/auto-loans/auto-rates.html',
  refinanceUrl: 'https://www.navyfederal.org/loans-cards/auto-loans/auto-refinance-rates.html',
  eligibilityUrl: 'https://www.navyfederal.org/membership/eligibility.html'
});
export const TERM_BANDS = [[12,36],[37,60],[61,72],[73,84]];
export const easternDay = date => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);

export function validateCurrentSnapshot(snapshot) {
  if(snapshot?.schemaVersion!==1 || snapshot.provider!=='navy-federal' || !Number.isFinite(Date.parse(snapshot.checkedAt))) throw new Error('Invalid current-rate snapshot.');
  for(const product of ['new','used','refinanceNew','refinanceUsed']) {
    const entry=snapshot.products?.[product];
    if(!entry || !/^\d{4}-\d{2}-\d{2}$/.test(entry.asOf) || !Number.isFinite(Date.parse(entry.asOf))) throw new Error('Missing lender rate date.');
    if(!Array.isArray(entry.rates)||entry.rates.length!==TERM_BANDS.length) throw new Error('Incomplete lender term table.');
    TERM_BANDS.forEach(([min,max],i)=>{const band=entry.rates[i];if(band.minMonths!==min||band.maxMonths!==max||!Number.isFinite(band.apr)||band.apr<0||band.apr>40)throw new Error('Invalid lender rate band.');});
  }
  for(const rule of Object.values(snapshot.vehicleRules||{}))if(rule){
    if(!Number.isInteger(rule.newMinYear)||rule.newMinYear<1900||rule.newMinYear>2100||rule.usedMaxYear!==rule.newMinYear-1||!Number.isInteger(rule.newMileageExclusive)||rule.newMileageExclusive<1||!Number.isInteger(rule.lateModelMileageMax)||rule.lateModelMileageMax<rule.newMileageExclusive||rule.lateModelMileageMax>1000000||!Number.isInteger(rule.classicAgeYears)||rule.classicAgeYears<1||rule.classicAgeYears>100)throw new Error('Invalid published vehicle definitions.');
  }
  return snapshot;
}

export function currentRateStatus(snapshot, now=new Date()) {
  try { validateCurrentSnapshot(snapshot); } catch { return {state:'unavailable',usable:false}; }
  const checked=new Date(snapshot.checkedAt), age=now-checked;
  const dates=Object.values(snapshot.products).map(p=>p.asOf);
  const today=easternDay(now);
  if(age < -300000 || dates.some(d=>d>today) || age>7*86400000) return {state:'unavailable',usable:false};
  const fresh=easternDay(checked)===today;
  return {state:fresh?'fresh':'stale',usable:true};
}

export function currentReference(snapshot, category, months, refinanceKind='used', now=new Date()) {
  const status=currentRateStatus(snapshot,now);
  if(!status.usable) throw new Error('Current lender rates are unavailable. Choose credit-score averages or enter written quotes.');
  if(!['new','used','refinance'].includes(category)||!['new','used'].includes(refinanceKind))throw new Error('Choose a valid vehicle category.');
  const kind=category==='refinance'?refinanceKind:category;
  const product=category==='refinance'?(kind==='new'?'refinanceNew':'refinanceUsed'):kind;
  const entry=snapshot.products[product], band=entry.rates.find(b=>months>=b.minMonths&&months<=b.maxMonths);
  if(!Number.isInteger(months)||!band)throw new Error('No published lender benchmark covers this loan term.');
  return {rate:band.apr,kind,sourceType:'daily-lender',source:CURRENT_SOURCE.name,url:category==='refinance'?CURRENT_SOURCE.refinanceUrl:CURRENT_SOURCE.url,checkedAt:snapshot.checkedAt,asOf:entry.asOf,termMin:band.minMonths,termMax:band.maxMonths,status:status.state,proxy:true,refinanceProxy:false};
}
