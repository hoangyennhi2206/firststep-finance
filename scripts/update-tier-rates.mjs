import {readFile,writeFile,rename} from 'node:fs/promises';
import {fetchTierSnapshot} from '../lib/lender-tier-feed.mjs';
import {validateTierSnapshot} from '../public/lender-tier.mjs';
const target=new URL('../public/lender-tier-rates.json',import.meta.url);let previous=null;
try{previous=validateTierSnapshot(JSON.parse(await readFile(target,'utf8')));}catch{}
const snapshot=await fetchTierSnapshot();
if(previous&&snapshot.rows.some((row,i)=>row.aprs.some((apr,j)=>apr!=null&&previous.rows[i].aprs[j]!=null&&Math.abs(apr-previous.rows[i].aprs[j])>3)))throw Error('Unusual tier-table change requires review; previous verified data was retained.');
const temporary=new URL('../public/lender-tier-rates.json.tmp',import.meta.url);await writeFile(temporary,JSON.stringify(snapshot,null,2)+'\n');await rename(temporary,target);
console.log(JSON.stringify({source:snapshot.url,checkedAt:snapshot.checkedAt,tiers:snapshot.rows},null,2));
