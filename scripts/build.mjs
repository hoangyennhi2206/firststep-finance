import { readFile, writeFile } from 'node:fs/promises';
import {CA_SCOPE_HTML,CA_PRICE_CHOICE_HTML,CA_COSTS_HTML,CA_RATE_HTML,CA_MEMBERSHIP_HTML,CA_QUOTE_HTML} from '../public/california-view.mjs';
import {PLANNING_TOOLS_HTML,BUDGET_INVITE_HTML,BUDGET_PANEL_HTML,EXTRA_PANEL_HTML} from '../public/planning-view.mjs';
let html = await readFile(new URL('buyer.html', import.meta.url), 'utf8');
for(const [marker,content] of Object.entries({CA_SCOPE:CA_SCOPE_HTML,CA_PRICE_CHOICE:CA_PRICE_CHOICE_HTML,CA_COSTS:CA_COSTS_HTML,CA_RATE:CA_RATE_HTML,CA_MEMBERSHIP:CA_MEMBERSHIP_HTML,CA_QUOTE:CA_QUOTE_HTML})){
  if(!html.includes('<!-- '+marker+' -->'))throw new Error('Missing California template panel '+marker);
  html=html.replace('<!-- '+marker+' -->',content);
}
for(const [marker,content] of Object.entries({PLANNING_TOOLS:PLANNING_TOOLS_HTML,BUDGET_INVITE:BUDGET_INVITE_HTML,BUDGET_PANEL:BUDGET_PANEL_HTML,EXTRA_PANEL:EXTRA_PANEL_HTML})){
  if(!html.includes('<!-- '+marker+' -->'))throw new Error('Missing monthly planning panel '+marker);
  html=html.replace('<!-- '+marker+' -->',content);
}
if (!html.includes('id="buyer-form"') || !html.includes('/buyer.js')) throw new Error('Car comparison source is incomplete.');
await writeFile(new URL('../public/index.html', import.meta.url), html);
console.log('Built the FirstStep Finance car-loan website.');
