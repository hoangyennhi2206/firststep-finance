import {readFile,writeFile,rename} from 'node:fs/promises';
import {TIER_SOURCE,validateTierSnapshot} from '../public/lender-tier.mjs';
const plain=html=>html.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&lt;|&#0*60;/gi,'<').replace(/&gt;|&#0*62;/gi,'>').replace(/&amp;/gi,'&').replace(/[–—−]/g,'-').replace(/\s+/g,' ').trim();
export function parseTierPage(html,now=new Date()){
  if(typeof html!=='string'||html.length>3000000||!/Santa Cruz Community Credit Union/i.test(html))throw Error('Unexpected lender page.');
  const candidates=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]).filter(t=>/FICO\s*Range/i.test(plain(t))&&/48 Months/i.test(plain(t))&&/84 Months/i.test(plain(t))&&/LTV/i.test(plain(t)));
  if(candidates.length!==1)throw Error('Lender auto table layout changed.');
  const cells=[...candidates[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>plain(c[1]))).filter(row=>row.length===6&&/^(740\+|700-739|655-699|625-654|570-624|<\s*570)$/.test(row[0]));
  if(cells.length!==6)throw Error('Incomplete lender auto rows.');
  const labels=['740+','700-739','655-699','625-654','570-624','<570'];
  const rows=cells.map((row,i)=>{
    if(row[0].replace(/\s/g,'')!==labels[i])throw Error('Lender FICO boundaries changed.');
    const aprs=row.slice(1,5).map(value=>{if(/^(?:-|N\/?A)$/i.test(value))return null;if(!/^\d{1,2}\.\d{2}%$/.test(value))throw Error('Unreadable lender APR.');return Number(value.slice(0,-1));});
    if(!/^\d{2,3}%$/.test(row[5]))throw Error('Unreadable lender LTV limit.');
    return {minScore:TIER_SOURCE.scoreMinimums[i],maxLtv:Number(row[5].slice(0,-1)),aprs};
  });
  const text=plain(html),tableAt=html.indexOf(candidates[0]),tail=plain(html.slice(tableAt+candidates[0].length)).split('Solar Loans')[0];
  if(!/add 1% for vehicles 7\+ years old and 1% for vehicles with 100,000 miles or more/i.test(tail)||!(/Minimum loan amount of \$15,000 required/i.test(tail)&&/Minimum loan amount of \$25,000 required/i.test(tail))||!/MSRP.*Retail Kelley Blue Book/i.test(tail)||!/automatically repay their loans can get a \.25% discount off the listed loan rate/i.test(text))throw Error('Lender vehicle, term, valuation, or discount rules changed; review needed.');
  return validateTierSnapshot({schemaVersion:1,provider:'scccu',url:TIER_SOURCE.url,rulesVersion:1,checkedAt:now.toISOString(),rows},now);
}
export async function fetchTierSnapshot({fetchImpl=fetch,now=new Date()}={}){
  const response=await fetchImpl(TIER_SOURCE.url,{signal:AbortSignal.timeout(20000),redirect:'error',headers:{Accept:'text/html','User-Agent':'FirstStepFinance public-rate-check'}});
  if(!response.ok)throw Error('Lender source returned HTTP '+response.status);
  return parseTierPage(await response.text(),now);
}
const day=date=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(date);
export function createTierService({cacheFile,fetchSnapshot=fetchTierSnapshot,fetchFallback,clock=()=>new Date()}={}){
  let snapshot=null,pending=null,lastAttempt=null,lastError=null;
  const ready=readFile(cacheFile,'utf8').then(text=>{snapshot=validateTierSnapshot(JSON.parse(text),clock());}).catch(()=>{});
  const fresh=()=>snapshot&&day(new Date(snapshot.checkedAt))===day(clock())&&new Date(snapshot.checkedAt)<=clock();
  async function refresh(){
    await ready;if(pending)return pending;if(fresh()||lastAttempt&&clock()-lastAttempt<3600000)return;
    lastAttempt=clock().getTime();
    pending=(async()=>{try{
      let downloaded;try{downloaded=await fetchSnapshot({now:clock()});}catch(error){if(!fetchFallback)throw error;downloaded=await fetchFallback({now:clock()});}
      const next=validateTierSnapshot(downloaded,clock());
      if(day(new Date(next.checkedAt))!==day(clock()))throw Error('Lender check is not current.');
      if(snapshot&&next.rows.some((row,i)=>row.aprs.some((apr,j)=>apr!=null&&snapshot.rows[i].aprs[j]!=null&&Math.abs(apr-snapshot.rows[i].aprs[j])>3)))throw Error('Unusual rate change requires review.');
      await writeFile(cacheFile+'.tmp',JSON.stringify(next,null,2)+'\n');await rename(cacheFile+'.tmp',cacheFile);snapshot=next;lastError=null;
    }catch{lastError='Lender table check failed or source rules changed. Last verified data retained; review needed.';}})().finally(()=>pending=null);return pending;
  }
  return {refresh,async get(){await refresh();const age=snapshot?clock()-new Date(snapshot.checkedAt):Infinity;return {snapshot,status:fresh()?'fresh':age>=0&&age<=7*86400000?'stale':'unavailable',lastError};}};
}
