import { readFile, writeFile } from 'node:fs/promises';
import {CA_SCOPE_HTML,CA_PRICE_CHOICE_HTML,CA_COSTS_HTML,CA_RATE_HTML,CA_MEMBERSHIP_HTML,CA_QUOTE_HTML} from '../public/california-view.mjs';
import {PLANNING_TOOLS_HTML,BUDGET_PANEL_HTML,EXTRA_PANEL_HTML} from '../public/planning-view.mjs';
import {getContactDetails} from '../public/contact.mjs';
import {renderRateEvidence} from '../public/rate-evidence.mjs';
import {BANK_RATE_HTML} from '../public/bank-view.mjs';
import {CREDIT_RATE_HTML} from '../public/credit-view.mjs';
import {LENDER_TIER_HTML} from '../public/lender-tier-view.mjs';
import {PAGES} from '../public/page-routes.mjs';
let html = await readFile(new URL('buyer.html', import.meta.url), 'utf8');
if(!html.includes('<!-- RATE_EVIDENCE -->'))throw new Error('Missing rate-evidence panel.');
html=html.replace('<!-- RATE_EVIDENCE -->',renderRateEvidence());
html=html.replace('<!-- LENDER_TIER -->',LENDER_TIER_HTML);
const bankCard=BANK_RATE_HTML.match(/^<article[\s\S]*?<\/article>/)?.[0];
if(!bankCard)throw new Error('Missing bank rate card.');
html=html.replace('<!-- BANK_RATE -->',bankCard);
html=html.replace('<!-- BANK_HELPERS -->',BANK_RATE_HTML.slice(bankCard.length));
if(!html.includes('<!-- CREDIT_RATE -->'))throw new Error('Missing historical credit-score rate card.');
html=html.replace('<!-- CREDIT_RATE -->',CREDIT_RATE_HTML);
for(const [marker,content] of Object.entries({CA_SCOPE:CA_SCOPE_HTML,CA_PRICE_CHOICE:CA_PRICE_CHOICE_HTML,CA_COSTS:CA_COSTS_HTML,CA_RATE:CA_RATE_HTML,CA_MEMBERSHIP:CA_MEMBERSHIP_HTML,CA_QUOTE:CA_QUOTE_HTML})){
  if(!html.includes('<!-- '+marker+' -->'))throw new Error('Missing California template panel '+marker);
  html=html.replace('<!-- '+marker+' -->',content);
}
for(const [marker,content] of Object.entries({PLANNING_TOOLS:PLANNING_TOOLS_HTML,BUDGET_PANEL:BUDGET_PANEL_HTML,EXTRA_PANEL:EXTRA_PANEL_HTML})){
  if(!html.includes('<!-- '+marker+' -->'))throw new Error('Missing monthly planning panel '+marker);
  html=html.replace('<!-- '+marker+' -->',content);
}
const contact=getContactDetails();
if(contact){
  const attr=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;');
  html=html.replace('id="contact-email-box" class="contact-email-box" hidden','id="contact-email-box" class="contact-email-box"');
  html=html.replace('<a id="contact-email" class="button">','<a id="contact-email" class="button" href="'+attr(contact.mailto)+'">');
  html=html.replace('<p id="contact-email-address" class="contact-email-address"></p>','<p id="contact-email-address" class="contact-email-address">'+contact.email+'</p>');
  html=html.replace('Email support is not available yet. Your loan and budget details are never sent through these links.','Opens your email app. Your comparison and budget are not attached automatically.');
}
if (!html.includes('id="buyer-form"') || !html.includes('/buyer.js')) throw new Error('Car comparison source is incomplete.');
const goldenPanel=html.match(/<details id="ca-local-lender"[\s\S]*?<\/details>/)?.[0];
if(!goldenPanel)throw new Error('Missing optional credit-union context.');
html=html.replace(goldenPanel,'').replace('<article id="tier-card"',goldenPanel+'<article id="tier-card"');
for(const [page,definition] of Object.entries(PAGES)){
  let output=html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+definition.title+'</title>');
  output=output.replace('<body>',()=>'<body data-current-page="'+page+'">');
  output=output.replace(/<section\b[^>]*\bdata-page="(home|compare|tools)"[^>]*>/g,(tag,owner)=>owner===page?tag:tag.replace(/>$/,' hidden>'));
  await writeFile(new URL('../public/'+definition.file,import.meta.url),output);
}
console.log('Built home, Compare loans, and Payment tools pages.');
