import {writeFile} from 'node:fs/promises';
import {fetchTierSnapshot} from '../lib/lender-tier-feed.mjs';
const snapshot=await fetchTierSnapshot();
await writeFile(new URL('../public/lender-tier-rates.json',import.meta.url),JSON.stringify(snapshot,null,2)+'\n');
console.log(JSON.stringify({source:snapshot.url,checkedAt:snapshot.checkedAt,tiers:snapshot.rows},null,2));
