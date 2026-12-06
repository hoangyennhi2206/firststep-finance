import {readFile,writeFile,rename} from 'node:fs/promises';
import {fetchBankSnapshot} from '../lib/bank-rate-feed.mjs';
import {validateBankSnapshot} from '../public/bank-reference.mjs';
const target=new URL('../public/bank-auto-rates.json',import.meta.url);let previous=null;
try{previous=validateBankSnapshot(JSON.parse(await readFile(target,'utf8')));}catch{}
const snapshot=await fetchBankSnapshot();
if(previous&&['new','used'].some(k=>Math.abs(snapshot.products[k].apr-previous.products[k].apr)>3))throw Error('Unusual bank rate change requires review; the previous verified file was retained.');
const temporary=new URL('../public/bank-auto-rates.json.tmp',import.meta.url);await writeFile(temporary,JSON.stringify(snapshot,null,2)+'\n');await rename(temporary,target);
console.log(JSON.stringify({source:snapshot.source,state:snapshot.state,checkedAt:snapshot.checkedAt,products:snapshot.products}));
