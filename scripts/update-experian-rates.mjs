import {readFile,writeFile,rename,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {CREDIT_DISCOVERY,quarterNumber,reportUrl,validateCreditSnapshot} from '../public/credit-reference.mjs';
const execute=promisify(execFile),directoryDefault=fileURLToPath(new URL('../public/',import.meta.url));
const headers={'User-Agent':'FirstStepFinance/1.0 (public report verification; https://firststep-finance-california.onrender.com)','Accept':'text/html,application/pdf;q=0.9,*/*;q=0.8'};
export function discoverPeriod(html){
  const headings=[...html.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].map(m=>m[1].replace(/<[^>]+>/g,' ').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' '));
  const periods=[...new Set(headings.filter(h=>/State of the Automotive Finance Market Report/i.test(h)).flatMap(h=>h.match(/\bQ[1-4] 20\d{2}\b/g)||[]))];
  if(periods.length!==1)throw Error('Publisher report quarter is ambiguous.');return periods[0];
}
async function download(url,{fetchImpl=fetch,pdf=false}={}){
  const response=await fetchImpl(url,{headers,signal:AbortSignal.timeout(45000),redirect:'error'});if(!response.ok)throw Error('Official source HTTP '+response.status);
  const cap=pdf?15*1024*1024:2*1024*1024;if(Number(response.headers.get('content-length'))>cap)throw Error('Source exceeds size limit.');
  const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>cap)throw Error('Source exceeds size limit.');chunks.push(chunk);}const bytes=Buffer.concat(chunks);
  if(pdf&&!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('Source is not a PDF.');return bytes;
}
export async function extractPdf(bytes){
  const dir=await mkdtemp(path.join(tmpdir(),'firststep-experian-'));try{const target=path.join(dir,'report.pdf');await writeFile(target,bytes);const {stdout}=await execute(process.env.EXPERIAN_PYTHON||'python3',[fileURLToPath(new URL('./extract-experian.py',import.meta.url)),target],{timeout:240000,maxBuffer:1024*1024});return JSON.parse(stdout);}finally{await rm(dir,{recursive:true,force:true});}
}
const save=async(file,value)=>{await writeFile(file+'.tmp',JSON.stringify(value,null,2)+'\n');await rename(file+'.tmp',file);};
export async function updateExperian({directory=directoryDefault,now=new Date(),fetchImpl=fetch,extract=extractPdf,verifyExisting=false}={}){
  let previous=null,candidatePeriod=null;
  try{previous=validateCreditSnapshot(JSON.parse(await readFile(path.join(directory,'experian-credit-rates.json'),'utf8')),{now});}catch{}
  let status;
  try{
    candidatePeriod=discoverPeriod((await download(CREDIT_DISCOVERY,{fetchImpl})).toString('utf8'));
    const q=quarterNumber(candidatePeriod),latest=now.getUTCFullYear()*4+Math.floor(now.getUTCMonth()/3)-1;
    if(q>latest||(previous&&q<quarterNumber(previous.period)))throw Error('Publisher quarter is not a newer completed quarter.');
    const bytes=await download(reportUrl(candidatePeriod),{fetchImpl,pdf:true});const hash=createHash('sha256').update(bytes).digest('hex');
    if(previous&&candidatePeriod===previous.period&&hash===previous.reportSha256){
      if(verifyExisting){const parsed=await extract(bytes);validateCreditSnapshot({...previous,...parsed},{now,previous});}
      status={schemaVersion:1,checkedAt:now.toISOString(),outcome:'unchanged',period:previous.period,validatedAt:previous.validatedAt,message:'Official report checked; no newer report.'};
    }else{
      if(previous&&candidatePeriod===previous.period)throw Error('Previously verified PDF changed; review required.');
      const parsed=await extract(bytes);if(parsed.period!==candidatePeriod)throw Error('PDF and publisher quarters disagree.');
      const next=validateCreditSnapshot({...parsed,schemaVersion:1,source:'Experian',sourceType:'Industry report',rateMeasure:'Reported average loan rate',governmentSource:false,discoveryUrl:CREDIT_DISCOVERY,url:reportUrl(candidatePeriod)+'#page='+parsed.pages?.tiers,validatedAt:now.toISOString(),verified:now.toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'}),reportSha256:hash,extractionMethod:'pdf-chart-dual-ocr-v1'},{now,previous});
      await save(path.join(directory,'experian-credit-rates.json'),next);
      status={schemaVersion:1,checkedAt:now.toISOString(),outcome:'updated',period:next.period,validatedAt:next.validatedAt,message:'Official PDF, score groups, and all twelve rates validated.'};
    }
  }catch(error){status={schemaVersion:1,checkedAt:now.toISOString(),outcome:'review-needed',period:previous?.period??null,candidatePeriod,validatedAt:previous?.validatedAt??null,message:'Official report download or validation failed. Last verified averages retained.'};console.error('Experian check:',error.message);}
  await save(path.join(directory,'experian-update-status.json'),status);return status;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const status=await updateExperian({verifyExisting:process.argv.includes('--verify-current')});console.log(JSON.stringify(status,null,2));if(status.outcome==='review-needed')process.exitCode=1;}
