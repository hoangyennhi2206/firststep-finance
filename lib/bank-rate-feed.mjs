import {readFile,writeFile,rename} from 'node:fs/promises';
import {BANK_SOURCE,validateBankSnapshot,bankRateStatus} from '../public/bank-reference.mjs';
export function parseBankRates(raw,html,now=new Date()){
 if(raw?.state!=='CA'||raw.productCode!=='FSTC0000V0KWSC6XL1'||raw.displayName!=='Automobile Loan'||raw.eProdResponseParsingStatus!=='SUCCESS')throw Error('Bank product, state or response format changed.');
 const plain=html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 if(!plain.includes('60-month auto loan options')||!/assume excellent borrower credit history/i.test(plain)||!/Rates displayed do not include/i.test(plain))throw Error('Bank term or discount disclosure changed.');
 const products={};for(const [key,label] of [['new','Dealer New'],['used','Dealer Used']]){const value=raw.ratesEffectivePercentage?.[label];if(typeof value!=='string'||!/^\d{1,2}\.\d{2}$/.test(value))throw Error('Unreadable bank APR.');products[key]={apr:Number(value)};}
 return validateBankSnapshot({schemaVersion:1,provider:BANK_SOURCE.provider,state:'CA',referenceMonths:60,membershipRequired:false,rewardsDiscountIncluded:false,source:BANK_SOURCE.url,checkedAt:now.toISOString(),asOf:null,products},now);
}
export async function fetchBankSnapshot({fetchImpl=fetch,now=new Date()}={}){
 const [page,response]=await Promise.all([BANK_SOURCE.url,BANK_SOURCE.feedUrl].map(url=>fetchImpl(url,{signal:AbortSignal.timeout(20000),redirect:'error'})));
 if(!page.ok||!response.ok)throw Error('Official bank source unavailable.');return parseBankRates(await response.json(),await page.text(),now);
}
export function createBankService({cacheFile,fetchSnapshot=fetchBankSnapshot,fetchFallback,clock=()=>new Date()}={}){
 let snapshot=null,pending=null,lastAttempt=null,lastError=null;
 const ready=readFile(cacheFile,'utf8').then(t=>snapshot=validateBankSnapshot(JSON.parse(t),clock())).catch(()=>{});
 async function refresh(){await ready;if(pending)return pending;if(bankRateStatus(snapshot,clock())==='fresh'||lastAttempt&&clock()-lastAttempt<3600000)return;lastAttempt=clock().getTime();
 pending=(async()=>{try{let next;try{next=await fetchSnapshot({now:clock()});}catch(error){if(!fetchFallback)throw error;next=await fetchFallback({now:clock()});}next=validateBankSnapshot(next,clock());if(bankRateStatus(next,clock())!=='fresh')throw Error('Bank check is not current.');if(snapshot&&['new','used'].some(k=>Math.abs(next.products[k].apr-snapshot.products[k].apr)>3))throw Error('Unusual bank rate change needs review.');await writeFile(cacheFile+'.tmp',JSON.stringify(next,null,2)+'\n');await rename(cacheFile+'.tmp',cacheFile);snapshot=next;lastError=null;}catch{lastError='Bank source check failed. The last verified APR and date were retained.';}})().finally(()=>pending=null);return pending;
 }
 return {refresh,async get(){await refresh();return {snapshot,status:bankRateStatus(snapshot,clock()),lastError};}};
}
