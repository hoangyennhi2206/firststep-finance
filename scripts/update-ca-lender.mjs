import {writeFile,rename} from 'node:fs/promises';
import {fetchCaDirectSnapshot} from '../lib/ca-services.mjs';
const snapshot=await fetchCaDirectSnapshot();
const target=new URL('../public/ca-lender-reference.json',import.meta.url),temp=new URL('../public/ca-lender-reference.json.tmp',import.meta.url);
await writeFile(temp,JSON.stringify(snapshot,null,2)+'\n');await rename(temp,target);
console.log('Verified California-accessible direct-lender reference at '+snapshot.checkedAt+'.');
