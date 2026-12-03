import { fetchCurrentSnapshot } from '../lib/rate-feed.mjs';
import { writeFile, rename } from 'node:fs/promises';
const snapshot=await fetchCurrentSnapshot();
const destination=new URL('../public/current-auto-rates.json',import.meta.url);
const temporary=new URL('../public/current-auto-rates.json.tmp',import.meta.url);
await writeFile(temporary,JSON.stringify(snapshot,null,2)+'\n');
await rename(temporary,destination);
console.log(`Verified lender purchase and refinance rates at ${snapshot.checkedAt}.`);
