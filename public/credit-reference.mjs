// Shared validation for the scheduled importer, website server, and browser.
export const CREDIT_DISCOVERY='https://www.experian.com/automotive/auto-credit-webinar-form';
export const CREDIT_TIERS=Object.freeze({excellent:'781–850',good:'661–780',fair:'601–660',rebuilding:'501–600',lower:'300–500'});
export function quarterNumber(period){const m=/^Q([1-4]) (20\d{2})$/.exec(period||'');if(!m)throw Error('Invalid report quarter.');return Number(m[2])*4+Number(m[1])-1;}
export function reportUrl(period){const m=/^Q([1-4]) (20\d{2})$/.exec(period||'');quarterNumber(period);return `https://www.experian.com/content/dam/noindex/na/us/automotive/finance-trends/${m[2]}/experian-safm-q${m[1]}-${m[2]}.pdf`;}
const dateLabel=iso=>new Date(iso).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'});
export function validateCreditSnapshot(input,{now=new Date(),previous=null}={}){
  const s=structuredClone(input);if(!s||s.schemaVersion!==1)throw Error('Invalid credit snapshot.');
  const q=quarterNumber(s.period),latest=now.getUTCFullYear()*4+Math.floor(now.getUTCMonth()/3)-1;
  if(q>latest||q<2020*4)throw Error('Report quarter is incomplete or unsupported.');
  if(s.source!=='Experian'||s.scoreModel!=='VantageScore 4.0'||s.rateMeasure!=='Reported average loan rate'||s.governmentSource!==false||s.sourceType!=='Industry report')throw Error('Report methodology changed; review required.');
  if(!s.pages||!['tiers','average','scoreGroups'].every(k=>Number.isInteger(s.pages[k])&&s.pages[k]>=1&&s.pages[k]<=150)||new Set(Object.values(s.pages)).size!==3)throw Error('Missing page provenance.');
  if(s.url!==reportUrl(s.period)+'#page='+s.pages.tiers||s.discoveryUrl!==CREDIT_DISCOVERY)throw Error('Unexpected report source.');
  const stamp=Date.parse(s.validatedAt);if(!Number.isFinite(stamp)||stamp>now.getTime()+60000||s.verified!==dateLabel(s.validatedAt)||!/^([a-f0-9]{64})$/.test(s.reportSha256||''))throw Error('Invalid verification evidence.');
  if(s.extractionMethod!=='pdf-chart-dual-ocr-v1')throw Error('Unsupported extraction method.');
  if(Object.keys(s.tiers||{}).sort().join()!==Object.keys(CREDIT_TIERS).sort().join())throw Error('Missing score groups.');
  const values=[];
  for(const key of ['new','used']){
    let last=-1;
    for(const [tier,label] of Object.entries(CREDIT_TIERS)){
      const row=s.tiers[tier];if(row.label!==label||Object.keys(row).sort().join()!=='label,new,used')throw Error('Score ranges changed.');
      const rate=row[key];if(!Number.isFinite(rate)||rate<0||rate>40||Math.abs(rate*100-Math.round(rate*100))>1e-8||rate<last)throw Error('Invalid tier rate.');last=rate;values.push(rate);
    }
    const average=s.average?.[key];if(!Number.isFinite(average)||average<s.tiers.excellent[key]||average>s.tiers.lower[key]||Math.abs(average*100-Math.round(average*100))>1e-8)throw Error('Invalid overall average.');values.push(average);
  }
  if(Object.keys(s.average).sort().join()!=='new,used'||Object.values(s.tiers).some(t=>t.used<t.new)||s.average.used<s.average.new)throw Error('New and used series are inconsistent.');
  if(previous){
    const old=quarterNumber(previous.period);if(q<old||stamp<Date.parse(previous.validatedAt))throw Error('Report rollback rejected.');
    if(q>old+1)throw Error('Skipped report quarter; review required.');
    if(q===old&&s.reportSha256!==previous.reportSha256)throw Error('Revised report requires review.');
    if(q===old&&(['new','used'].some(k=>s.average[k]!==previous.average[k])||Object.keys(CREDIT_TIERS).some(t=>['new','used'].some(k=>s.tiers[t][k]!==previous.tiers[t][k]))))throw Error('Same report has conflicting values.');
    for(const key of ['new','used'])for(const tier of Object.keys(CREDIT_TIERS))if(Math.abs(s.tiers[tier][key]-previous.tiers[tier][key])>3)throw Error('Unusual quarterly change; review required.');
    for(const key of ['new','used'])if(Math.abs(s.average[key]-previous.average[key])>3)throw Error('Unusual overall change; review required.');
  }
  // Only expose known, validated fields. Remote JSON cannot supply HTML or script URLs.
  return {schemaVersion:1,period:s.period,source:'Experian',scoreModel:s.scoreModel,sourceType:s.sourceType,rateMeasure:s.rateMeasure,governmentSource:false,url:s.url,discoveryUrl:CREDIT_DISCOVERY,pages:{tiers:s.pages.tiers,average:s.pages.average,scoreGroups:s.pages.scoreGroups},verified:s.verified,validatedAt:new Date(stamp).toISOString(),reportSha256:s.reportSha256,extractionMethod:s.extractionMethod,average:{new:s.average.new,used:s.average.used},tiers:Object.fromEntries(Object.keys(CREDIT_TIERS).map(k=>[k,{label:CREDIT_TIERS[k],new:s.tiers[k].new,used:s.tiers[k].used}]))};
}
export function creditCheckMessage(status,now=new Date()){
  if(!status?.checkedAt||!Number.isFinite(Date.parse(status.checkedAt))||Date.parse(status.checkedAt)>now.getTime()+60000)return 'Automatic report checks are being connected. Showing the last verified report.';
  const day=new Date(status.checkedAt).toLocaleDateString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric'});
  if(status.outcome==='review-needed')return `Report check ${day}: review needed. Last verified averages retained.`;
  if(now-Date.parse(status.checkedAt)>3*86400000)return `Last report check ${day}. Check overdue; last verified averages retained.`;
  return `Report checked ${day}. New releases checked twice daily.`;
}
