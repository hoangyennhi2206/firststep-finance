import {BANK_SOURCE,bankReference,bankRuleChecks,bankPricingKey,bankRateStatus,validateBankSnapshot} from './bank-reference.mjs';
import {TIER_SOURCE,tierReference,tierPricingKey,validateTierSnapshot} from './lender-tier.mjs';
import { validateBuyerProfile, creditEstimate, publishedBenchmark } from './buyer-model.mjs';
import { RATE_DATA, acceptCreditSnapshot, extraPaymentPlan } from './auto-model.mjs';
import { CURRENT_SOURCE } from './current-reference.mjs';
import { incomePaymentContext } from './income-context.mjs';
import { rateImpact } from './rate-impact.mjs';
import { guides } from './auto-guides.mjs';
import { setupVehicleFields } from './vehicle-fields.mjs';
import {buildCaliforniaComparison as buildBuyerComparison} from './california-model.mjs';
import {setupCalifornia} from './california-experience.mjs';
import {carRunningCosts,monthlyCarBudget} from './monthly-car-budget.mjs';
import {createComparisonReport} from './comparison-report.mjs';
import {setupContact} from './contact.mjs';
import {RATE_EVIDENCE,rateKindLabel,renderRateEvidence} from './rate-evidence.mjs';

import {creditCheckMessage} from './credit-reference.mjs';
import {setupDeviceSaving} from './device-saving.mjs';
import {SAVED_FIELD_IDS,lenderPricingKey} from './device-state.mjs';
import {currentRateStatus} from './current-reference.mjs';
import {setupPageNavigation} from './page-navigation.mjs';
const pages=setupPageNavigation();

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
const whole=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const percent=n=>n.toFixed(2)+'%';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=id=>Number($('#'+id).value||0),opt=id=>$('#'+id).value===''?null:n(id);
const checked=(name)=>$(`input[name="${name}"]:checked`).value;
const setChoice=(name,value)=>{document.querySelectorAll(`input[name="${name}"]`).forEach(e=>e.checked=e.value===value);};
const scenarioRateLabel=s=>s.basis==='bank'?s.reference.rateType:rateKindLabel(s.basis);
const date=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
const stamp=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
const categoryNames={new:'New car',used:'Used car',refinance:'Refinance'};
let category='new',step=1,comparison=null,dirty=false,example=true,feed=null,loading=true,budgetSubmitted=false,activeTool=null;
const drafts=new Map(),toolNames=['impact','budget','extra'];
let caExperience=null,deviceSaving=null,comparisonInput=null,comparisonCalculatedAt=null,tierFeed=null,bankFeed=null;

const vehicleFields=setupVehicleFields(()=>category);
$('#offer-inputs').innerHTML=[0,1].map(i=>`<section class="offer-card" id="offer-card-${i}"><h4>Offer ${i+1}</h4><div class="field"><label for="quote-channel-${i}">Application channel on the offer</label><select id="quote-channel-${i}" required><option value="">Choose the actual channel</option><option value="direct">Direct lender</option><option value="dealer">Dealer-arranged</option></select><small>Use the source of this written offer. Retail and dealer pricing may differ.</small></div><div class="field"><label for="quote-date-${i}">Date of the written offer</label><input id="quote-date-${i}" type="date" max="${new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}" required><small>Old quotes can be compared as past offers; confirm current pricing before applying.</small></div><div class="field"><label for="quote-label-${i}">Lender or offer label <span class="optional">optional</span></label><input id="quote-label-${i}" type="text" maxlength="40" placeholder="e.g. My bank or dealer"><small>A label for your comparison, not a verified lender listing.</small></div><div class="field"><label for="quote-term-${i}">Term on this offer</label><select id="quote-term-${i}" required><option value="">Select the quoted term</option>${[36,48,60,72].map(t=>`<option value="${t}">${t} months</option>`).join('')}</select><small>Use the repayment length written on the quote.</small></div><div class="field"><label for="rate-${i}">Interest rate <span class="optional">not APR</span></label><span class="money-input suffix"><input id="rate-${i}" type="number" min="0" max="100" step="0.01" required placeholder="From written quote"><span>%</span></span><small>The note rate calculates interest on the loan balance.</small></div><div class="field"><label for="fees-${i}">Total lender loan fees</label><span class="money-input"><span>$</span><input id="fees-${i}" type="number" min="0" max="100000" step="0.01" required placeholder="Enter 0 only if confirmed"></span><small>Lender origination or processing charges. Exclude interest and charges already in the out-the-door price.</small></div><label class="check-label"><input id="finance-${i}" type="checkbox"> Add these loan fees to the balance</label><details class="form-details"><summary>APR &amp; disclosed buy rate <span class="optional">optional</span><span class="expand-mark" aria-hidden="true">+</span></summary><div class="details-content"><div class="field"><label for="quote-apr-${i}">Disclosed APR</label><span class="money-input suffix"><input id="quote-apr-${i}" type="number" min="0" max="100" step="0.01" placeholder="If on your quote"><span>%</span></span><small>Shown for context. Payments use the note rate and fees above to avoid counting charges twice.</small></div><div class="field"><label for="buy-${i}">Dealer’s disclosed buy rate</label><span class="money-input suffix"><input id="buy-${i}" type="number" min="0" max="100" step="0.01" placeholder="Only if disclosed"><span>%</span></span><small>Never inferred from your score or income. Your contract rate may be different.</small></div></div></details></section>`).join('');
caExperience=setupCalifornia({getCategory:()=>category,getComparison:()=>comparison,isDirty:()=>dirty,onDirty:()=>{invalidate();if(step===2)renderRateSelection();},onPrice:total=>{$('#price').value=total.toFixed(2);vehicleFields.sync();updateAmount();invalidate();}});
const storedFields=()=>$$('#buyer-form input:not([type=radio]):not([data-ui-only]),#buyer-form select:not([data-ui-only]),#budget-form input,#budget-form select,#rate-increase,#extra-payment');
const capture=()=>Object.fromEntries(storedFields().map(e=>[e.id,e.type==='checkbox'?e.checked:e.value]));
const defaults=capture();
const apply=fields=>{Object.entries(fields).forEach(([id,value])=>{const e=$('#'+id);if(!e||id==='vehicle-make'||id==='vehicle-model')return;if(e.type==='checkbox')e.checked=value;else e.value=value;});vehicleFields.sync(fields);};
const profileIds=['credit','vehicle-name','model-year','mileage','price','down','balance','current-rate','remaining','loan-term','trade'];
const profileInputs=()=>profileIds.map(id=>$('#'+id));

function readProfile(){return {category,state:$('#ca-state').value,channel:$('#ca-channel').value,navyMembership:$('#ca-navy-member').value,credit:$('#credit').value,tierScoreModel:$('#tier-score-model').value,tierScore:opt('tier-score'),tierVehicleValue:opt('tier-vehicle-value'),tierMembership:$('#tier-membership').value,tierAutopay:$('#tier-autopay').checked,vehicleName:$('#vehicle-name').value.trim(),year:opt('model-year'),mileage:opt('mileage'),price:n('price'),down:n('down'),trade:n('trade'),term:n('loan-term'),balance:n('balance'),currentRate:n('current-rate'),remaining:n('remaining'),vehicleValue:opt('vehicle-value')};}
function readQuotes(){return [0,1].map(i=>({label:$('#quote-label-'+i).value.trim(),months:opt('quote-term-'+i),rate:opt('rate-'+i),fees:opt('fees-'+i),financeFees:$('#finance-'+i).checked,buyRate:opt('buy-'+i),disclosedAPR:opt('quote-apr-'+i),channel:$('#quote-channel-'+i).value,quoteDate:$('#quote-date-'+i).value}));}
function showError(input,message){
  if(input&&['price','mileage'].includes(input.id)&&$('#'+input.id+'-exact').hidden)input=$('#'+input.id+'-choice');
  if(input){let parent=input.parentElement;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}input.setAttribute('aria-invalid','true');input.focus();}
  $('#form-error').textContent=message;$('#form-error').hidden=false;
}
function clearErrors(){storedFields().forEach(e=>{e.setCustomValidity?.('');e.removeAttribute('aria-invalid');});$('#form-error').hidden=true;$('#budget-error').hidden=true;}
function validateProfile(report=true){
  const caError=caExperience.validate();if(caError){if(report){activateStep(1,false);showError(caError.input,caError.message);}return false;}
  profileInputs().forEach(e=>{e.setCustomValidity('');e.removeAttribute('aria-invalid');});
  if(category!=='refinance'&&n('down')+n('trade')>=n('price'))$('#down').setCustomValidity('Down payment plus trade-in equity must be less than the out-the-door price.');
  const invalid=profileInputs().find(e=>!e.disabled&&!e.checkValidity());
  if(invalid){if(report){activateStep(1,false);const label=({price:'Out-the-door price',mileage:'Vehicle mileage'})[invalid.id]||invalid.labels?.[0]?.textContent.trim()||'This field';showError(invalid,label+': '+invalid.validationMessage);}return false;}
  try{validateBuyerProfile(readProfile());return true;}catch(e){if(report){activateStep(1,false);showError(null,e.message);}return false;}
}
function updateAmount(){
  const amount=category==='refinance'?n('balance'):n('price')-n('down')-n('trade'),pending=caExperience?.purchasePending();
  $('#amount-label').textContent=category==='refinance'?'Balance to refinance':'Amount to borrow';
  $('#amount-preview').textContent=pending?'Calculate price above':amount>0?money(amount):'Check amounts';
  $('#amount-equation').textContent=pending?'Your estimated all-in price minus down payment and positive trade equity.':category==='refinance'?'Before new lender loan fees.':`${money(n('price'))} all-in price − ${money(n('down'))} down − ${money(n('trade'))} trade equity. Before separately quoted loan fees.`;
  $('#first-term-caption').textContent=n('loan-term')+' months';
}
function activateStep(next,focus=true){
  vehicleFields.close();
  step=next;['details-step','rates-step','comparison-step'].forEach((id,i)=>$('#'+id).hidden=i+1!==step);
  $$('[data-step]').forEach(button=>{const active=Number(button.dataset.step)===step;button.classList.toggle('done',Number(button.dataset.step)<step);if(active)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
  closeTool();updateToolsAvailability();$('#form-error').hidden=true;
  if(focus){const heading=$('#'+['details-title','rates-title','comparison-title'][step-1]);heading.focus({preventScroll:true});$('.workspace').scrollIntoView({behavior:'smooth',block:'start'});}
}
function goStep(next){
  if(next>1&&!validateProfile())return;
  if(next===2)renderRateCards();
  activateStep(next);
}
function configureCategory(){
  const refi=category==='refinance';
  $('#purchase-fields').hidden=refi;$('#refinance-fields').hidden=!refi;$('#trade-field').hidden=refi;
  $$('#purchase-fields input,#trade').forEach(e=>e.disabled=refi);$$('#refinance-fields input').forEach(e=>e.disabled=!refi);
  $('#mileage-field').hidden=false;$('#mileage').disabled=false;$('#mileage').required=category!=='new';
  $('label[for=mileage-choice]').innerHTML='Vehicle mileage'+(category==='new'?' <span class="optional">optional</span>':'');
  $('#loan-term-label').textContent=refi?'Preferred new loan length':'Preferred loan length';
  $$('[data-category]').forEach(button=>{const selected=button.dataset.category===category;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;});
  $('#loan-panel').setAttribute('aria-labelledby','tab-'+category);vehicleFields.sync();caExperience?.configure();updateAmount();updateMode();syncFromBudget();configureBudget();
}
function setCategory(next){
  if(next===category)return;
  drafts.set(category,{fields:capture(),mode:checked('comparison-mode'),basis:checked('estimate-basis'),example,budgetSubmitted,ca:caExperience.capture()});
  const saved=drafts.get(next);category=next;apply(saved?.fields||defaults);setChoice('comparison-mode',saved?.mode||'terms');setChoice('estimate-basis',saved?.basis||'bank');
  example=saved?.example??true;budgetSubmitted=saved?.budgetSubmitted??false;comparison=null;dirty=false;$('#results').hidden=true;
  $('#budget-results').innerHTML='';
  caExperience.restore(saved?.ca||null);if(saved&&!saved.ca)apply(saved.fields);configureCategory();if(saved?.priceEstimate)caExperience.restoreSavedTotal(saved.priceEstimate);updateAmount();clearErrors();activateStep(1,false);
  $('#profile-intro').textContent=saved?'Your entries are kept for this category. Add any vehicle details you have.':category==='new'?'Example loan amounts are filled in. Make them yours.':'Example loan amounts are filled in. Add the vehicle’s mileage to continue.';
}
function updateMode(){
  const mode=checked('comparison-mode');$('#term-controls').hidden=mode!=='terms';$('#offer-inputs').hidden=mode==='terms';$('#offer-intro').hidden=mode==='terms';
  $('#offer-inputs').style.setProperty('--quote-count',mode==='offers'?2:1);
  $('#offer-card-1 h4').textContent=mode==='estimate-offer'?'Your lender offer':'Offer 2';
  [0,1].forEach(i=>{const active=mode==='offers'||mode==='estimate-offer'&&i===1;$('#offer-card-'+i).hidden=!active;$('#offer-card-'+i).querySelectorAll('input,select').forEach(e=>e.disabled=!active);});
  $('#offer-intro').textContent=mode==='estimate-offer'?'Enter your actual offer. The planning estimate uses the same term as that offer, so the rate comparison starts from the same loan amount and repayment length.':'Use both written offers. Each may have a different term, interest rate, and loan fees. Enter $0 fees only when confirmed.';
}
function invalidate(message='Your inputs changed. Compare again to update these results.'){
  caExperience?.onInvalidate();
  example=false;if(!comparison){updateToolsAvailability();return;}dirty=true;closeTool();$('#stale-banner').textContent=message;$('#stale-banner').hidden=false;
  $('#download-csv').disabled=true;$('#print-comparison').disabled=true;$('#math-option').disabled=true;$('#rate-increase').disabled=true;$('#extra-payment').disabled=true;$('#check-budget').disabled=true;
  updateToolsAvailability();$('#income-context').hidden=true;
}
function renderRateSelection(){
  const p=readProfile(),basis=checked('estimate-basis'),daily=basis==='daily',ref=creditEstimate(p),live=publishedBenchmark(p,p.term,feed?.snapshot);
  const tier=tierReference(p,p.term,tierFeed?.snapshot);
  $('#tier-fields').hidden=basis!=='tier';$('#tier-card').classList.toggle('is-selected',basis==='tier');
  $('#tier-rate').textContent=tier.available?'≈ '+percent(tier.rate)+' APR':'No matching rate yet';
  $('#tier-match').textContent=tier.available?`FICO ${tier.scoreRange} · ${p.term} months · ${tier.ltv.toFixed(1)}% borrowing-to-value (limit ${tier.maxLtv}%). Base APR ${percent(tier.baseApr)}.${tier.adjustments.map(a=>' '+a.label+': '+(a.points>=0?'+':'')+a.points.toFixed(2)+' percentage points.').join('')} Standard schedule; actual approval and fees can differ.`:tier.reason;
  $('#tier-check-status').textContent=tierFeed?.snapshot?`Official source checked ${stamp(tierFeed.snapshot.checkedAt)}.${tierFeed.lastError?' '+tierFeed.lastError:''}`:'Official table is unavailable. Another planning source or a written offer can still be used.';
  $('.lender-card').classList.toggle('is-selected',daily);
  $('.estimate-card').classList.toggle('is-selected',basis==='credit');
  if(['daily','tier'].includes(basis))$('#credit-union-options').open=true;
  $('.bank-card').classList.toggle('is-selected',basis==='bank');
  const bank=bankReference(p,p.term,bankFeed?.snapshot);
  $('#bank-rate').textContent=bank.available?'≈ '+percent(bank.rate)+' APR':'No matching bank example';
  $('#bank-rate-source').textContent=bank.available?(bank.kind==='used'?'Used':'New')+'-vehicle category · 60-month California advertisement · Checked '+stamp(bank.checkedAt)+'.'+(bank.status==='stale'?' Saved data; today’s check has not succeeded.':''):bank.reason;
  $('#bank-term-note').textContent=bank.available?(bank.termIllustration?bank.reason:'The published example is 60 months. Other terms use the same APR only as labeled illustrations.'):'Use your written offer for a lender-specific calculation.';
  const rules=bankRuleChecks(p,$('#bank-rules-lender').value);
  $('#bank-rule-results').innerHTML=rules.rows.map(r=>'<div class="bank-rule-row"><strong>'+esc(r.label)+'</strong><span>'+esc(r.text)+'</span><small>'+({within:'Within this one rule',outside:'Outside standard guidance',review:'Review with lender',context:'Bank, not a credit union'})[r.state]+'</small></div>').join('');
  $('#bank-rules-link').innerHTML='<a href="'+rules.quoteUrl+'" target="_blank" rel="noopener noreferrer">'+esc(rules.lender)+' · official rules</a>';
  if(p.channel==='dealer'&&basis!=='credit'||p.category==='refinance'&&basis==='bank'){setChoice('comparison-mode','offers');updateMode();}
  caExperience?.configure();
  if(basis==='bank'){$('#selected-rate-note').textContent=p.channel==='dealer'?'Enter your dealer’s written pricing. A direct-bank advertisement is not a dealer buy rate.':p.category==='refinance'?'Enter written refinance offers. Purchase APRs are not substituted for refinance pricing.':bank.available?'Bank minimum example: no membership or Rewards discount. Check the term illustration and get your own quote.':bank.reason;return;}
  if(basis==='tier'){$('#selected-rate-note').innerHTML='<strong>'+(tier.available?'Your comparison uses a matched lender credit-tier APR':'Complete the lender matching details')+'</strong>'+esc(tier.available?tier.reason:tier.reason);return;}
  $('#selected-rate-note').innerHTML=daily
    ?'<strong>'+(!live.available?'No matching current lender reference':p.navyMembership!=='yes'?'Confirm membership to use this reference':'Your comparison uses '+percent(live.rate)+' APR · Advertised lender minimum')+'</strong>'+(p.navyMembership!=='yes'?'Choose your membership status in the card above. ':esc(live.reason||'Navy Federal direct application only. Excellent credit and vehicle rules apply.'))+(live.status==='stale'?' Saved data; today’s check has not succeeded.':'')
    :'<strong>Your comparison uses approximately '+percent(ref.rate)+' average loan rate</strong>Historical national credit-score context · '+esc(RATE_DATA.source)+' '+esc(RATE_DATA.period)+'. This is a planning reference, not your personal offer.'+(ref.noHistory?' No credit-history rate is inferred; this is an all-score budgeting example.':'');
}
function renderRateCards(){
  const p=readProfile(),ref=creditEstimate(p),principal=validateBuyerProfile(p);
  $('#rate-profile-summary').textContent=`${categoryNames[category]}${p.vehicleName?' · '+p.vehicleName:''} · ${money(principal)} before new loan fees · ${p.term} months.`;
  $('#estimated-rate').textContent='≈ '+percent(ref.rate);$('#estimated-caption').textContent=ref.noHistory?'All-score budgeting example; no first-time-buyer rate inferred.':ref.scoreRange==='all credit scores'?'An all-score average; add your credit range for more context.':`Scores ${ref.scoreRange} · ${ref.kind}-car average`;
  $('#estimated-source').innerHTML=`Industry report: ${RATE_DATA.source} · ${RATE_DATA.period} · ${RATE_DATA.scoreModel}. <a href="${RATE_DATA.url}" target="_blank" rel="noopener noreferrer">Original report ↗</a><br>Reviewed ${RATE_DATA.verified}.${category==='refinance'?'<br>Used-car purchase averages are a refinance planning proxy, not a refinance-rate series.':''}`;
  const live=publishedBenchmark(p,p.term,feed?.snapshot);
  $('#lender-rate').classList.toggle('unavailable',!live.available);
  if(live.available){$('#lender-rate').textContent=percent(live.rate);$('#lender-source').innerHTML=`<a href="${live.url}" target="_blank" rel="noopener noreferrer">${CURRENT_SOURCE.name} ↗</a> · ${live.termMin}–${live.termMax} months.<br>Effective ${date(live.asOf)} · Checked ${stamp(live.checkedAt)}.<br>Excellent credit and membership eligibility required.${live.status==='stale'?'<br><strong>Saved data. A current-day check has not succeeded.</strong>':''}`;$('#lender-classification').textContent=live.classification;}
  else{$('#lender-rate').textContent=loading?'Checking rates…':'No matching benchmark';$('#lender-source').textContent=live.reason;$('#lender-classification').innerHTML=`<a href="${CURRENT_SOURCE.url}" target="_blank" rel="noopener noreferrer">Check the lender’s published rules ↗</a>`;}
  const tierSelected=checked('estimate-basis')==='tier';
  const creditSelected=checked('estimate-basis')==='credit',bankSelected=checked('estimate-basis')==='bank';
  const items=[['Credit history',creditSelected?'Experian '+RATE_DATA.period+' average for '+ref.scoreRange+'. VantageScore groups are not converted to a lender FICO score.':tierSelected?'A self-reported FICO is matched only to this credit union’s published table.':'Advertised minima assume excellent credit. Your score does not create an invented lender rate.'],['Vehicle & mileage',creditSelected?'New- and used-car report averages are separate. Refinancing uses a labeled used-purchase proxy; no verified refinance series is inferred.':'Review the lender’s published model-year and mileage rules.'],['Term & amount',creditSelected?'The selected historical average is held fixed across terms. A lender’s actual term pricing may differ.':bankSelected?'The bank publishes a 60-month example; other lengths hold its APR fixed for illustration.':'The lender’s published term bands and borrowing limits apply.'],['Income & vehicle value','These help you budget and prepare for a lender quote. They do not create an unverified APR discount.']];
  caExperience.configure();
  renderRateSelection();
  $('#rate-factors').innerHTML=items.map(([title,text])=>`<div class="factor-item"><strong>${title}</strong><span>${esc(text)}</span></div>`).join('');
}
function validateOffers(){
  if(checked('comparison-mode')!=='offers'&&checked('estimate-basis')==='daily'&&$('#ca-navy-member').value!=='yes'){
    activateStep(2,false);renderRateCards();showError($('#ca-navy-member'),'Confirm Navy Federal membership eligibility, choose the bank example, or compare written offers.');return false;
  }
  [0,1].forEach(i=>$('#quote-date-'+i).max=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
  const mode=checked('comparison-mode');
  if(mode==='terms'){
    $('#term-1').setCustomValidity(n('term-1')===n('loan-term')?'Choose a different second term.':'');
    if(!$('#term-1').checkValidity()){showError($('#term-1'),$('#term-1').validationMessage);return false;}return true;
  }
  const invalid=$$('#offer-inputs input,#offer-inputs select').find(e=>!e.disabled&&!e.checkValidity());
  if(invalid){showError(invalid,(invalid.labels?.[0]?.textContent.trim()||'This field')+': '+invalid.validationMessage);return false;}return true;
}
function compare(scroll=true){
  if(!validateProfile()||!validateOffers())return;
  try{
    const nextInput={profile:readProfile(),mode:checked('comparison-mode'),estimateBasis:checked('estimate-basis'),snapshot:feed?.snapshot,tierSnapshot:tierFeed?.snapshot,bankSnapshot:bankFeed?.snapshot,creditData:RATE_DATA,secondTerm:n('term-1'),quotes:readQuotes(),horizon:n('horizon')},calculatedAt=new Date().toISOString();
    const next=buildBuyerComparison(nextInput,new Date(calculatedAt));comparisonInput=nextInput;comparisonCalculatedAt=calculatedAt;comparison=next;$('#saved-comparison-notice').hidden=true;
    dirty=false;$('#results').hidden=false;$('#stale-banner').hidden=true;$('#form-error').hidden=true;
    ['download-csv','print-comparison','math-option','rate-increase','extra-payment','check-budget'].forEach(id=>$('#'+id).disabled=false);$$('[data-tool]').forEach(b=>b.disabled=false);
    renderResults();updateToolsAvailability();if(scroll){$('#results-title').focus({preventScroll:true});$('#results').scrollIntoView({behavior:'smooth',block:'start'});}
    $('#app-status').textContent='Comparison ready. Two options with payments, balances, and total interest.';
  }catch(e){showError(null,e.message);}
}
function headingRow(c,compact=false){return `<tr><th scope="col">${compact?'Compare the whole loan':'More loan details'}</th>${c.scenarios.map((s,i)=>`<th scope="col" class="${compact&&c.lowestCost[i]?'best-column':''}">${esc(s.name)}<small>${s.months} months</small>${compact&&c.lowestCost[i]?`<span class="cost-badge">${c.lowestCost.every(Boolean)?'Tied lowest':'Lowest'} modeled cost</span>`:''}</th>`).join('')}</tr>`;}
function rowsHTML(rows,c,highlight=false){return rows.map(row=>`<tr class="${row.className||''}"><th scope="row">${row.title}${row.help?`<small>${row.help}</small>`:''}</th>${row.cells.map((cell,i)=>`<td class="${highlight&&c.lowestCost[i]?'best-column':''}">${cell}</td>`).join('')}</tr>`).join('');}
function sourceHTML(s){
  if(s.basis==='quote')return `<span class="source-type">Your written offer</span><strong>${esc(s.name)}</strong>${s.channel==='dealer'?'Dealer-arranged':'Direct lender'} · quote dated ${esc(s.quoteDate||'not supplied')}. Note rate and loan fees entered by you, not independently verified.${s.disclosedAPR==null?'':` Disclosed APR: ${percent(s.disclosedAPR)} (not used again in payment math).`}`;
  const r=s.reference;
  if(s.basis==='bank')return `<span class="source-type">${esc(r.rateType)}</span><strong>${BANK_SOURCE.name} · California · no membership</strong>Published example: 60 months. Checked ${stamp(r.checkedAt)}. ${esc(r.reason)} No Rewards discount included. Fees remain unknown; APR is an approximate payment rate. <a href="${BANK_SOURCE.url}" target="_blank" rel="noopener noreferrer">Official bank source</a>`;
  if(s.basis==='tier')return `<span class="source-type">Matched lender credit-tier APR</span><strong>${esc(TIER_SOURCE.name)}</strong>Direct purchase schedule · FICO ${esc(r.scoreRange)} · ${s.months} months · ${r.ltv.toFixed(1)}% borrowing-to-value. Checked ${stamp(r.checkedAt)}. ${r.status==='stale'?'Saved source check. ':''}APR is an approximate payment rate; loan fees remain unknown. <a href="${TIER_SOURCE.url}" target="_blank" rel="noopener noreferrer">Official lender table ↗</a>`;
  if(s.basis==='credit')return `<span class="source-type">Credit-score loan-rate average</span><strong>Industry report · ${esc(r.source)} · ${esc(r.period)}</strong>${esc(r.scoreRange)} · ${esc(r.scoreModel)}. Reported average loan rate; not a California/channel-calibrated prediction.${category==='refinance'?' Used-car purchase data is a refinance proxy.':''} <a href="${r.url}" target="_blank" rel="noopener noreferrer">Report ↗</a> · <a href="${RATE_EVIDENCE.credit}" target="_blank" rel="noopener noreferrer">CFPB guide ↗</a>`;
  return `<span class="source-type">Advertised APR what-if</span><strong>${CURRENT_SOURCE.name}</strong>Direct application · ${r.termMin}–${r.termMax} month band. Effective ${date(r.asOf)}; checked ${stamp(r.checkedAt)}. Excellent credit and eligible membership required.${r.status==='stale'?' Saved data.':''} <a href="${r.url}" target="_blank" rel="noopener noreferrer">Lender source ↗</a> · <a href="${RATE_EVIDENCE.advertised}" target="_blank" rel="noopener noreferrer">CFPB guide ↗</a>`;
}
function renderResults(){
  const c=comparison;
  $('#result-eyebrow').textContent=example?'AN EXAMPLE COMPARISON':'YOUR COMPARISON';
  const planning=c.scenarios.filter(s=>s.basis!=='quote'),matchedTier=planning.some(s=>s.basis==='tier');
  $('#rate-quality-message').textContent=planning.length?(matchedTier?'Lender-specific benchmark: matched to the published FICO, term, vehicle, and financing-limit rules. Actual credit review, fees, and dealer pricing can differ.':'Budgeting estimate: national averages and advertised minima are not a personalized buyer rate. A written lender offer can give a closer payment calculation.'):'Written-offer calculation: uses your entered contract interest rates and itemized fees. Confirm the final payment schedule with the lender.';
  if(planning.some(s=>s.basis==='bank'))$('#rate-quality-message').textContent='Bank example, not your personal offer. The bank publishes a 60-month minimum. Other terms hold that APR fixed for illustration; actual term pricing can differ. No membership or Rewards discount is included.';
  $('#use-written-offer').hidden=!planning.length;
  $('#result-context').textContent=`${categoryNames[c.profile.category]}${c.profile.vehicleName?' · '+c.profile.vehicleName:''} · ${money(c.basePrincipal)} before new loan fees.`;
  $('#comparison-snapshot').innerHTML=c.scenarios.map((s,i)=>`<article class="snapshot-card ${c.lowestCost[i]?'best-column':''}"><span>${esc(s.name)}</span><strong>${money(s.payment)} <small>/ month</small></strong><p>${s.months} months · ${s.basis==='quote'?'':'≈ '}${percent(s.annualRate)} ${scenarioRateLabel(s)}</p><p><b>${money(s.totalInterest)}</b> total interest</p></article>`).join('');
  $('#result-sources').innerHTML=c.scenarios.map(s=>`<div class="source-chip">${sourceHTML(s)}</div>`).join('');
  $('#refinance-summary').hidden=!c.refinance;
  if(c.refinance)$('#refinance-summary').innerHTML=`Keeping your current loan: approximately <strong>${money(c.current.payment)} / month</strong>, ${c.profile.remaining} payments left, and <strong>${money(c.current.totalInterest)} remaining interest</strong>. New refinance fees can reduce savings.`;
  $('#comparison-head').innerHTML=headingRow(c,true);
  const comparableRates=c.scenarios.every(s=>s.rateType===c.scenarios[0].rateType);
  const minRate=Math.min(...c.scenarios.map(s=>s.annualRate));
  $('#comparison-body').innerHTML=rowsHTML([
    {title:'Loan balance',help:'Starting amount financed',cells:c.scenarios.map(s=>`${money(s.principal)}${s.financedFees?`<small>Includes ${money(s.financedFees)} financed loan fees</small>`:''}`)},
    {title:'Rate used',help:'Check the rate type for each option',cells:c.scenarios.map(s=>`<span class="${comparableRates&&Math.abs(s.annualRate-minRate)<0.00001?'best-rate':''}">${s.basis==='quote'?'':'≈ '}${percent(s.annualRate)}</span><small>${scenarioRateLabel(s)}</small>`)},
    {title:'Monthly payment',help:'Principal + interest only',className:'payment-row',cells:c.scenarios.map(s=>`${money(s.payment)}<small>per month</small>`)},
    {title:'Total loan payments',help:'Principal + interest over the full term',cells:c.scenarios.map(s=>`${money(s.totalPayments)}<small>${s.months} scheduled payments</small>`)},
    {title:'Total interest only',help:'Cost of interest over the full term',className:'interest-row',cells:c.scenarios.map(s=>money(s.totalInterest))},
    {title:'Loan fees',help:'Lender setup or processing charges',cells:c.scenarios.map(s=>s.feesKnown?`${money(s.fees)}<small>${s.financedFees?'Added to the balance':'Paid upfront'}</small>`:'Unknown<small>Get an itemized quote</small>')}
  ],c,true);
  $('#table-footnote').textContent='Loan payments include principal and modeled interest, including any financed loan fees. They exclude down payment, upfront loan fees, and car running costs. APR-based estimates are approximate; unknown fees are not added separately. Full precision is used before display rounding.';
  const winners=c.scenarios.filter((s,i)=>c.lowestCost[i]);const cheapest=winners.map(s=>s.name).join(' and ');
  const a=c.scenarios[0],b=c.scenarios[1],difference=Math.abs(a.payment-b.payment);
  $('#result-takeaway').innerHTML=`<strong>${winners.length===2?'Modeled borrowing costs match.':esc(cheapest)+' has the lowest modeled interest-plus-loan-fee cost.'}</strong> ${difference<0.005?'Monthly payments match.':esc(a.payment<b.payment?a.name:b.name)+' has a '+money(difference)+' lower monthly payment.'}${Math.abs(a.totalInterest-b.totalInterest)<0.005?' Total interest matches.':' '+esc(a.totalInterest<b.totalInterest?a.name:b.name)+' has '+money(Math.abs(a.totalInterest-b.totalInterest))+' less modeled interest.'}${c.scenarios.some(s=>!s.feesKnown)?' Unknown loan fees may change the comparison.':''}`;
  renderDetails();renderMath();renderContext();renderImpact();renderExtra();renderBudget();caExperience.afterComparison(c);
}
function renderDetails(){
  if(!comparison||dirty)return;const c=comparison;
  $('#detail-head').innerHTML=headingRow(c);
  const rows=[
    {title:'Total borrowing cost',help:'Interest + all entered loan fees',cells:c.scenarios.map(s=>`${money(s.financingCost)}${s.feesKnown?'':'<small>Loan fees unknown</small>'}`)},
    {title:'Payments + upfront loan fees',help:'Excludes down payment and ownership costs',cells:c.scenarios.map(s=>money(s.totalCost))},
    {title:'Disclosed APR',help:'Only if entered from the written quote',cells:c.scenarios.map(s=>s.disclosedAPR==null?'Unknown':percent(s.disclosedAPR))},
    {title:'Dealer buy rate',help:'Only if disclosed, never inferred',cells:c.scenarios.map(s=>s.buyRate==null?'Unknown':percent(s.buyRate))},
    {title:'Contract rate − buy rate',help:'Percentage-point difference',cells:c.scenarios.map(s=>s.markup==null?'—':`${s.markup>0?'+':''}${s.markup.toFixed(2)} pp${s.markup<0?'<small>Confirm below-buy-rate pricing with the lender</small>':''}`)},
    {title:`Interest + fees through month ${c.horizon}`,help:'As if repaying the balance at that point',cells:c.scenarios.map(s=>money(s.horizonCost))},
    {title:`Balance after ${c.horizon} months`,help:'Still owed separately; $0 after payoff',cells:c.scenarios.map(s=>money(s.horizonBalance))}
  ];
  if(c.refinance)rows.push({title:`Borrowing-cost savings by month ${c.horizon}`,help:'Versus keeping the existing loan; excludes unentered payoff charges',cells:c.refinanceResults.map(r=>r.horizonReduction>=0?money(r.horizonReduction)+' less':money(-r.horizonReduction)+' more')});
  $('#detail-body').innerHTML=rowsHTML(rows,c);
  const selected=Math.min(n('math-option'),1);$('#math-option').innerHTML=c.scenarios.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');$('#math-option').value=String(selected);
}
function renderMath(){
  if(!comparison||dirty)return;const c=comparison,s=c.scenarios[n('math-option')],r=s.annualRate/1200;
  $('#math-content').innerHTML=`<p><strong>${esc(s.name)}: fixed-rate monthly amortization</strong></p><div class="formula">${r===0?'M = P ÷ n':'M = P × r ÷ [1 − (1 + r)<sup>−n</sup>]'}<br>P = ${money(c.basePrincipal)} + ${money(s.financedFees)} financed fees = ${money(s.principal)}<br>r = ${percent(s.annualRate)} ÷ 100 ÷ 12; n = ${s.months}<br>${r===0?`${money(s.principal)} ÷ ${s.months}`:`${money(s.principal)} × ${r.toFixed(8)} ÷ [1 − (1 + ${r.toFixed(8)})<sup>−${s.months}</sup>]`} = ${money(s.payment)} / month</div><p>Total loan payments = ${money(s.payment)} × ${s.months} ≈ <strong>${money(s.totalPayments)}</strong>.<br>Total interest = total loan payments − ${money(s.principal)} principal ≈ <strong>${money(s.totalInterest)}</strong>.<br>Borrowing cost = interest + ${s.feesKnown?money(s.fees)+' loan fees':'unknown loan fees (not separately added)'}. Financed loan fees accrue interest and are counted once.</p><p>First payment: ${money(s.firstMonthInterest)} interest + ${money(s.firstMonthPrincipal)} principal. Calculations use full precision before rounding; displayed amounts can differ by a cent when added.</p>`;
  $('#source-content').innerHTML=`<p>${sourceHTML(s)}</p><p>APR benchmarks are approximate payment-calculation rates and may already reflect charges. Written offers use their note rate plus separately entered fees. We do not calculate a disclosure APR or predict a dealer buy rate. Income and vehicle value provide context, not an unvalidated APR adjustment.</p><p>Assumes equal monthly periods, fixed rates, and full amortization. Excludes balloon payments, variable rates, cash out, negative trade equity, lender-specific daily-interest/rounding, prepayment penalties, and unentered charges. Refinance estimates use current principal rather than an exact payoff quote. Confirm all figures with a lender.</p>`;
}
function syncFromBudget(){$('#credit-income').value=$('#gross').value;$('#credit-debt').value=$('#debt').value;}
function syncInput(id){const pairs={'credit-income':'gross','credit-debt':'debt',gross:'credit-income',debt:'credit-debt'};if(pairs[id])$('#'+pairs[id]).value=$('#'+id).value;}
function invalidateBudget(){budgetSubmitted=false;$('#budget-results').innerHTML='<p class="budget-prompt">Check my budget to update your results.</p>';$('#budget-error').hidden=true;}
function renderContext(){
  $('#income-context').hidden=true;$('#context-error').hidden=true;
  const invalid=$$('[data-context],#vehicle-value').find(e=>!e.checkValidity());
  if(invalid){$('#context-error').textContent='Use valid positive income/vehicle values and non-negative debts, or leave optional amounts blank.';$('#context-error').hidden=false;return;}
  if(!comparison||dirty)return;
  const c=comparison,contexts=incomePaymentContext({gross:opt('gross'),debt:opt('debt')},c.scenarios),value=opt('vehicle-value');
  if(!contexts&&!value)return;
  $('#income-context').innerHTML=`<h4>A little context around the payment.</h4>${contexts?`<p class="helper">Share of monthly income before tax. This is not a lender qualification or affordability score.</p><div class="income-shares">${contexts.map((context,i)=>`<div><span>${esc(c.scenarios[i].name)}</span><strong>${(context.combinedShare??context.paymentShare).toFixed(1)}%</strong><small>${context.combinedShare==null?'Car payment only; other debts unknown':'Car payment + entered other debts'}</small></div>`).join('')}</div><p class="helper">Taxes, living costs, and car running costs are not deducted. These ratios do not change the planning APR.</p>`:''}${value?`<p class="ltv-note">Starting balance ÷ your entered vehicle value: ${c.scenarios.map(s=>`${esc(s.name)} ${(s.principal/value*100).toFixed(1)}%`).join(' · ')}. Ask lenders how their vehicle-value rules affect the offer.</p>`:''}`;
  $('#income-context').hidden=false;
}
function renderImpact(){
  if(!comparison||dirty)return;
  $('#impact-results').innerHTML=comparison.scenarios.map(s=>{const result=rateImpact(s,n('rate-increase'));return `<article class="tool-result"><span>${esc(s.name)} · ${s.months} months</span>${result?`<p>${percent(result.originalRate)} → ${percent(result.annualRate)}</p><strong>+${money(result.monthlyIncrease)} <small>/ month</small></strong><p>${money(result.originalPayment)} → ${money(result.payment)} loan payment</p><p class="interest-change">+${money(result.extraInterest)} interest over the term</p><p class="impact-total">Total loan payments at the higher rate: <strong>${money(result.payment*s.months)}</strong><br>Excludes upfront fees and running costs.</p>`:'<p>This increase exceeds the calculator’s 100% rate limit.</p>'}</article>`;}).join('');
}
function extraValid(){return $('#extra-payment').value!==''&&$('#extra-payment').checkValidity();}
function renderExtra(){
  $('#budget-extra-label').textContent=extraValid()?money(n('extra-payment')):'an amount to enter';
  if(!comparison||dirty)return;
  const valid=extraValid();$('#extra-error').hidden=valid;$('#extra-payment').setAttribute('aria-invalid',String(!valid));
  $$('[data-extra]').forEach(b=>b.setAttribute('aria-pressed',String(valid&&Number(b.dataset.extra)===n('extra-payment'))));
  if(!valid){$('#extra-error').textContent='Enter an extra monthly amount from $0 to $10,000, using no more than two decimal places.';$('#extra-results').innerHTML='';renderBudget();return;}
  const extra=n('extra-payment');
  $('#extra-results').innerHTML=comparison.scenarios.map(s=>{const plan=extraPaymentPlan(s,extra);return `<article class="tool-result"><span>${esc(s.name)} · ${s.months}-month original term</span><p class="tool-result-caption">Regular payment + extra principal</p><strong class="loan-new-payment">${money(plan.monthlyPayment)} <small>/ month</small></strong><p>${money(s.payment)} regular + ${money(extra)} extra</p><span class="payoff-count">${plan.months} months to payoff · ${plan.monthsSaved} months sooner</span><dl class="extra-breakdown"><div><dt>Interest saved</dt><dd>${money(plan.interestSaved)}</dd></div><div><dt>Interest with extra payments</dt><dd>${money(plan.interest)}</dd></div><div><dt>Total remaining loan payments</dt><dd>${money(plan.totalPayments)}</dd></div></dl><p class="tool-result-caption">The final payment is capped at the remaining balance and interest. Upfront fees and running costs are excluded.</p></article>`;}).join('');
  renderBudget();
}
function budgetProfile(){return {gross:opt('gross'),debt:opt('debt'),takehome:opt('takehome'),living:opt('living'),running:opt('running'),runningMode:$('#running-mode').value,...Object.fromEntries(['insurance','fuel','maintenance','registration','parking','other'].map(k=>[k,opt('car-'+k)]))};}
function configureBudget(){
  const itemized=$('#running-mode').value==='itemized';$('#running-total-field').hidden=itemized;$('#running').disabled=itemized;$('#running-itemized-fields').hidden=!itemized;
  $$('#running-itemized-fields input').forEach(e=>e.disabled=!itemized);renderRunningSubtotal();$('#budget-extra-label').textContent=extraValid()?money(n('extra-payment')):'an amount to enter';
}
function renderRunningSubtotal(){
  try{const costs=carRunningCosts(budgetProfile());$('#running-subtotal').textContent=costs.total==null?'Add your running-cost amounts to see the monthly total. Enter 0 only where no cost applies.':money(costs.total)+' / month in running costs · loan payment added below';}
  catch{$('#running-subtotal').textContent='Use valid non-negative car costs, with no more than two decimal places.';}
}
function validateBudget(report=false){
  const invalid=$$('#budget-form input').find(e=>!e.checkValidity());
  if(invalid&&report){$('#budget-error').textContent=(invalid.labels?.[0]?.textContent.trim()||'This field')+': '+invalid.validationMessage;$('#budget-error').hidden=false;let parent=invalid.parentElement;while(parent){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}invalid.focus();}
  if(invalid)return false;
  if($('#budget-include-extra').checked&&!extraValid()){if(report){$('#budget-error').textContent='Enter a valid extra amount in “Try extra payments,” or uncheck the extra-payment box here.';$('#budget-error').hidden=false;$('#budget-include-extra').focus();}return false;}
  return true;
}
function renderBudget(){
  $('#budget-results').tabIndex=-1;
  if(!comparison||dirty||!budgetSubmitted||!validateBudget()){$('#budget-results').innerHTML='';return;}
  const profile=budgetProfile(),includeExtra=$('#budget-include-extra').checked,contexts=comparison.scenarios.map(s=>monthlyCarBudget(profile,s,{extra:n('extra-payment'),includeExtra}));
  $('#budget-results').innerHTML=`<p class="budget-included">Monthly car budget = loan payment + running costs${includeExtra?' + your selected extra principal payment':''}. ${includeExtra?'Extra payments are included.':'Extra payments are excluded.'}</p><div class="tool-results">${contexts.map((ctx,i)=>`<article class="tool-result budget-card ${ctx.remaining<0?'shortfall':''}"><span>${esc(comparison.scenarios[i].name)}</span><p class="budget-metric-label">Total monthly car budget</p><strong>${money(ctx.totalCarCost)}</strong><small>${ctx.shareOfTakeHome.toFixed(1)}% of your take-home income · a budget share, not an approval score</small><dl class="budget-breakdown"><div><dt>Regular loan payment</dt><dd>${money(ctx.regularPayment)}</dd></div><div><dt>Car running costs & reserves</dt><dd>${money(ctx.running)}</dd></div>${includeExtra?`<div><dt>Extra loan principal</dt><dd>${money(ctx.extraPayment)}</dd></div>`:''}</dl><div class="budget-left"><span>${ctx.remaining<0?'Monthly shortfall after all entered costs':'Money left after all entered costs'}</span><strong>${money(Math.abs(ctx.remaining))}</strong><span>After this car budget, other debts, living costs, and savings.</span></div></article>`).join('')}</div><details class="budget-receipt"><summary>Show every part of my monthly calculation</summary><dl class="receipt-costs">${contexts[0].lines.map(l=>`<div><dt>${esc(l.label)}${l.key==='registration'?' · annual amount ÷ 12':''}</dt><dd>${money(l.monthly)} / month</dd></div>`).join('')}</dl><ul>${contexts.map((ctx,i)=>`<li><strong>${esc(comparison.scenarios[i].name)}:</strong> ${money(profile.takehome)} take-home − ${money(profile.debt)} other debt − ${money(profile.living)} living costs & savings − ${money(ctx.regularPayment)} regular loan payment − ${money(ctx.running)} running costs${includeExtra?' − '+money(ctx.extraPayment)+' extra principal':''} = <strong>${money(ctx.remaining)}</strong> left per month.</li>`).join('')}</ul><p>Each cash amount is rounded to cents. These are monthly cash costs and reserves while the loan is outstanding. Depreciation, resale value, and unentered expenses are excluded. A down payment or upfront fee is not spread into this monthly budget; financed fees already affect the loan payment. This is a planning illustration, not an affordability or approval decision.</p></details>`;
}
function updateToolsAvailability(){
  const ready=!!comparison&&!dirty;
  $('#tools-gate').hidden=ready;
  $('#tools-state').textContent=ready?categoryNames[comparison.profile.category]+' · '+money(comparison.basePrincipal)+' before new loan fees · Compared '+new Date(comparisonCalculatedAt).toLocaleDateString()+'.':dirty?'Your loan details changed. Refresh your comparison to use these tools.':'Start with a loan comparison to use your numbers here.';
  $('#tools-gate-message').textContent=dirty?'Compare again so every tool uses your updated balances, rates, and terms.':'Compare two loan options first. These tools will use the same balances, rates, and terms.';
  $$('[data-tool]').forEach(b=>b.disabled=!ready);
}
function closeTool(focus=false){const previous=activeTool;activeTool=null;for(const name of toolNames){$('#'+name+'-panel').hidden=true;$('#tool-'+name).setAttribute('aria-expanded','false');$('#tool-'+name+' [data-tool-symbol]').textContent='+';}if(focus&&previous)$('#tool-'+previous).focus();}
function openTool(name){if(!comparison||dirty){updateToolsAvailability();$('#tools-gate').focus();return;}if(activeTool===name){closeTool();return;}closeTool();activeTool=name;$('#'+name+'-panel').hidden=false;$('#tool-'+name).setAttribute('aria-expanded','true');$('#tool-'+name+' [data-tool-symbol]').textContent='×';$('#'+name+'-title').focus({preventScroll:true});$('#'+name+'-panel').scrollIntoView({behavior:'smooth',block:'nearest'});}
function resetCategory(){drafts.delete(category);apply(defaults);caExperience.restore(null);setChoice('comparison-mode','terms');setChoice('estimate-basis','bank');comparison=null;dirty=false;example=true;budgetSubmitted=false;$('#results').hidden=true;$$('#buyer-form details,#budget-form details').forEach(e=>e.open=false);configureCategory();clearErrors();activateStep(1,false);$('#profile-intro').textContent='Reset to example amounts. Your other categories are unchanged.';$('#budget-results').innerHTML='';$('#app-status').textContent='This category has been reset.';}

function csvCell(value){let text=typeof value==='number'?value.toFixed(2):String(value??'');if(typeof value==='string'&&/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
function downloadComparison(){
  if(!comparison||dirty)return;const c=comparison;
  const rows=[['FirstStep Finance — car loan comparison'],['Service area','California'],['Planning application channel',c.profile.channel],['Category',categoryNames[c.profile.category]],['Vehicle',c.profile.vehicleName||'Not specified'],['Model year',c.profile.year??'Not supplied'],['Mileage',c.profile.mileage??'Not supplied'],['Base amount before loan fees',c.basePrincipal],['Comparison',c.mode],['Planning horizon months',c.horizon],['',...c.scenarios.map(s=>s.name)]];
  if(!c.refinance)rows.splice(6,0,['Out-the-door price',c.profile.price],['Cash down payment',c.profile.down],['Positive trade-in equity',c.profile.trade]);
  for(const [label,get] of [
    ['Loan length months',s=>s.months],['Rate used (%)',s=>s.annualRate],['Rate type',s=>s.rateType],['Application channel',s=>s.channel||c.profile.channel],['Written quote date',s=>s.quoteDate||'Not a written offer'],['Source',s=>s.reference?.url||'User-entered written quote'],['Source period/effective date',s=>s.reference?.asOf||s.reference?.period||'Not independently verified'],['Last checked',s=>s.reference?.checkedAt||s.reference?.verified||'Not independently verified'],['Starting loan balance',s=>s.principal],['Monthly principal and interest',s=>s.payment],['Total scheduled loan payments',s=>s.totalPayments],['Total interest',s=>s.totalInterest],['Loan fees',s=>s.feesKnown?s.fees:'Unknown; not added separately'],['Financed loan fees',s=>s.financedFees],['Upfront loan fees',s=>s.cashFees],['Interest plus loan fees',s=>s.financingCost],['Payments plus upfront fees',s=>s.totalCost],['Disclosed APR',s=>s.disclosedAPR??'Unknown'],['Disclosed dealer buy rate',s=>s.buyRate??'Unknown'],['Contract minus buy rate (pp)',s=>s.markup??'Unknown'],['Interest and fees at horizon',s=>s.horizonCost],['Balance at horizon',s=>s.horizonBalance]
  ])rows.push([label,...c.scenarios.map(get)]);
  if(c.refinance)rows.push(['Current balance',c.profile.balance],['Current note rate (%)',c.profile.currentRate],['Current payments remaining',c.profile.remaining],['Borrowing-cost savings at horizon vs keeping current loan',...c.refinanceResults.map(r=>r.horizonReduction)]);
  if($('#ca-cost-mode').value==='estimate'&&!c.refinance){const receipt=caExperience.receipt();if(receipt)rows.push(['MSRP / asking price before tax and fees',receipt.startingPrice],['Dealer discount',receipt.discount],['California estimated purchase total',receipt.total],['Taxable purchase base',receipt.taxableBase],['Address-based or entered tax rate (%)',receipt.taxRate*100],['Sales/use tax',receipt.tax],['Tax source (street address excluded)',receipt.taxSource],['DMV total / subtotal',receipt.dmv.total],['DMV method',receipt.dmv.method],['New tire fee',receipt.tireFee],['Cost assumptions',receipt.warnings.join(' ')]);}
  rows.push(['Method','Fixed-rate monthly amortization. Industry averages and advertised APR references are approximate planning rates, not personalized offers. Loan payments exclude down payment, upfront fees, and running costs. Unknown fees and prepayment charges are excluded.'],['Privacy','Income, debt, and personal-budget entries are excluded.']);
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='firststep-car-loan-comparison.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let guideTrigger=null;
function openGuide(name,trigger){const guide=guides[name];if(!guide)return;guideTrigger=trigger;$('#guide-content').innerHTML=`<article class="guide-copy"><h2 id="guide-title">${guide.title}</h2>${guide.body}</article>`;$('.dialog-footer').hidden=name==='privacy';$('#guide-dialog').showModal();$('#guide-dialog').scrollTop=0;$('#guide-close').focus();}

$$('[data-category]').forEach((button,index,buttons)=>{button.addEventListener('click',()=>setCategory(button.dataset.category));button.addEventListener('keydown',event=>{let target;if(event.key==='ArrowRight')target=(index+1)%buttons.length;else if(event.key==='ArrowLeft')target=(index+buttons.length-1)%buttons.length;else if(event.key==='Home')target=0;else if(event.key==='End')target=buttons.length-1;else return;event.preventDefault();setCategory(buttons[target].dataset.category);buttons[target].focus();});});
$$('[data-step]').forEach(b=>b.addEventListener('click',()=>goStep(Number(b.dataset.step))));
$$('[data-back]').forEach(b=>b.addEventListener('click',()=>goStep(Number(b.dataset.back))));
$('#review-rate').addEventListener('click',()=>goStep(2));
$('#choose-comparison').addEventListener('click',()=>{goStep(3);if(step===3&&checked('comparison-mode')==='terms')compare(false);});
$('#buyer-form').addEventListener('submit',event=>{event.preventDefault();if(step===1)goStep(2);else if(step===2){goStep(3);if(step===3&&checked('comparison-mode')==='terms')compare(false);}else compare();});
$('#buyer-form').addEventListener('input',event=>{const target=event.target;if(target.closest('#ca-quote-check')||target.id==='bank-rules-lender')return;target.setCustomValidity?.('');target.removeAttribute('aria-invalid');if(target.hasAttribute('data-context')){syncInput(target.id);invalidateBudget();renderContext();return;}if(target.id==='vehicle-value'){renderContext();return;}$('#form-error').hidden=true;updateAmount();invalidate();});
$('#loan-term').addEventListener('change',()=>{if(n('term-1')===n('loan-term'))$('#term-1').value=n('loan-term')===36?'60':'36';updateAmount();});
$$('input[name=estimate-basis]').forEach(e=>e.addEventListener('change',()=>{if(e.checked&&checked('comparison-mode')==='offers'){setChoice('comparison-mode','terms');updateMode();}if(e.value==='tier'&&e.checked&&n('term-1')===36)$('#term-1').value=n('loan-term')===48?'60':'48';invalidate();renderRateSelection();}));
  ['tier-score-model','tier-score','tier-vehicle-value','tier-membership','tier-autopay'].forEach(id=>$('#'+id).addEventListener('input',renderRateSelection));
  $('#use-written-offer').addEventListener('click',()=>{setChoice('comparison-mode','estimate-offer');updateMode();invalidate();goStep(3);$('#rate-1').focus();});
$$('input[name=comparison-mode]').forEach(e=>e.addEventListener('change',()=>{updateMode();comparison=null;dirty=false;$('#results').hidden=true;closeTool();updateToolsAvailability();$('#form-error').hidden=true;}));
$('#horizon').addEventListener('change',()=>{if(comparison){dirty=false;compare(false);}});
$('#math-option').addEventListener('change',renderMath);
$('#print-comparison').addEventListener('click',()=>{
  if(!comparison||dirty)return;
  $('#print-report').innerHTML=createComparisonReport(comparison);document.body.classList.add('printing-comparison');
  window.print();
});
window.addEventListener('afterprint',()=>{document.body.classList.remove('printing-comparison');$('#print-report').innerHTML='';});
function startBankOffers(){if(!validateProfile())return;setChoice('comparison-mode','offers');updateMode();invalidate();activateStep(3);}
['bank-use-offers','bank-compare-quotes'].forEach(id=>$('#'+id).addEventListener('click',startBankOffers));
$('#bank-rules-lender').addEventListener('change',renderRateSelection);
$('#reset-category').addEventListener('click',resetCategory);$('#download-csv').addEventListener('click',downloadComparison);
$$('[data-tool]').forEach(b=>b.addEventListener('click',()=>openTool(b.dataset.tool)));$$('[data-close-tool]').forEach(b=>b.addEventListener('click',()=>closeTool(true)));
$('#rate-increase').addEventListener('change',renderImpact);$('#extra-payment').addEventListener('input',renderExtra);
$$('[data-extra]').forEach(b=>b.addEventListener('click',()=>{$('#extra-payment').value=b.dataset.extra;renderExtra();}));
$('#running-mode').addEventListener('change',()=>{configureBudget();invalidateBudget();});
$('#budget-form').addEventListener('input',event=>{event.target.removeAttribute('aria-invalid');syncInput(event.target.id);invalidateBudget();renderRunningSubtotal();renderContext();});
$('#budget-form').addEventListener('submit',event=>{event.preventDefault();$('#budget-error').hidden=true;if(!comparison||dirty){$('#budget-error').textContent='Update your loan comparison first.';$('#budget-error').hidden=false;return;}if(!validateBudget(true))return;budgetSubmitted=true;renderBudget();$('#budget-results').focus({preventScroll:true});$('#budget-results').scrollIntoView({behavior:'smooth',block:'start'});});
$$('[data-guide]').forEach(b=>{b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','guide-dialog');b.addEventListener('click',()=>openGuide(b.dataset.guide,b));const meta=b.querySelector('.guide-meta>span');if(meta){const words=guides[b.dataset.guide].body.replace(/<[^>]+>/g,' ').trim().split(/\s+/).length;meta.textContent=Math.max(1,Math.ceil(words/180))+' MIN READ';}});
$('#privacy-button').addEventListener('click',event=>openGuide('privacy',event.currentTarget));$('#privacy-button').setAttribute('aria-haspopup','dialog');
['guide-close','guide-done'].forEach(id=>$('#'+id).addEventListener('click',()=>$('#guide-dialog').close()));$('#guide-dialog').addEventListener('close',()=>guideTrigger?.focus());
$('#guide-compare').addEventListener('click',event=>{event.preventDefault();guideTrigger=null;$('#guide-dialog').close();pages.navigate('/compare');});
$('#guide-dialog').addEventListener('click',event=>{if(event.target!==$('#guide-dialog'))return;const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();});
function closeNav(focus=false){const open=$('#nav-toggle').getAttribute('aria-expanded')==='true';$('#main-nav').classList.remove('open');$('#nav-toggle').setAttribute('aria-expanded','false');$('#nav-toggle').setAttribute('aria-label','Open navigation');if(open&&focus)$('#nav-toggle').focus();}
$('#nav-toggle').addEventListener('click',()=>{const open=$('#nav-toggle').getAttribute('aria-expanded')!=='true';$('#nav-toggle').setAttribute('aria-expanded',String(open));$('#nav-toggle').setAttribute('aria-label',open?'Close navigation':'Open navigation');$('#main-nav').classList.toggle('open',open);});$$('#main-nav a').forEach(a=>a.addEventListener('click',()=>closeNav()));document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNav(true);});matchMedia('(max-width:620px)').addEventListener('change',e=>{if(!e.matches)closeNav();});
async function loadRates(){
  try{const response=await fetch('/api/auto-rates',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw new Error('Rate service unavailable');const next=await response.json();const changed=lenderPricingKey(next.snapshot)!==lenderPricingKey(feed?.snapshot);feed=next;if((changed||!currentRateStatus(next.snapshot).usable)&&comparison?.scenarios.some(s=>s.basis==='daily')){invalidate();$('#stale-banner').textContent='The current lender reference changed or is unavailable. Your saved figures are shown; compare again to use the latest reference.';}}
  catch{feed={...feed,lastError:'Current rate service unavailable.'};}
  finally{loading=false;if(step===2&&validateProfile(false))renderRateCards();}
}
async function loadBankRates(){
 try{const response=await fetch('/api/bank-auto-rates',{cache:'no-store',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('Bank check unavailable');const next=await response.json();if(next.snapshot)next.snapshot=validateBankSnapshot(next.snapshot);const changed=bankPricingKey(next.snapshot)!==bankPricingKey(bankFeed?.snapshot);bankFeed=next;if(comparison?.scenarios.some(s=>s.basis==='bank')&&(changed||bankRateStatus(next.snapshot)==='unavailable'||comparison.scenarios.some(s=>s.basis==='bank'&&bankReference(comparison.profile,s.months,next.snapshot).rate!==s.annualRate)))invalidate('The bank reference changed or needs a fresh check. Your saved comparison is kept; compare again.');}catch{if(!bankFeed?.snapshot){try{const r=await fetch('/bank-auto-rates.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});if(r.ok)bankFeed={snapshot:validateBankSnapshot(await r.json())};}catch{}}bankFeed={...bankFeed,lastError:'Live bank check unavailable; the saved verification date is retained.'};}$('#hero-rate-status').textContent=bankFeed?.snapshot?'California bank APRs checked '+stamp(bankFeed.snapshot.checkedAt):'Bank APR reference temporarily unavailable.';if(step===2&&validateProfile(false))renderRateCards();
}
async function loadTierRates(){
  try{const response=await fetch('/api/lender-tier-rates',{cache:'no-store',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('Lender table unavailable');const next=await response.json();if(next.snapshot)next.snapshot=validateTierSnapshot(next.snapshot);const changed=tierPricingKey(next.snapshot)!==tierPricingKey(tierFeed?.snapshot);tierFeed=next;if(comparison?.scenarios.some(s=>s.basis==='tier')&&(changed||comparison.scenarios.some(s=>s.basis==='tier'&&!tierReference(comparison.profile,s.months,next.snapshot).available)))invalidate('The lender table changed or needs a fresh check. Compare again to review your updated estimate.');}catch{tierFeed={...tierFeed,lastError:'Official lender table check unavailable. The last successful date is retained.'};}
  if(step===2&&validateProfile(false))renderRateSelection();
}
async function loadCreditRates(){
  try{
    const response=await fetch('/api/credit-rates',{cache:'no-store',signal:AbortSignal.timeout(18000)});
    if(!response.ok)throw Error('Report service unavailable');const next=await response.json();
    if(!next.snapshot)throw Error('No verified report');
    const changed=acceptCreditSnapshot(next.snapshot);
    if(comparison?.scenarios.some(s=>s.basis==='credit'&&s.reference.period!==RATE_DATA.period||s.basis==='credit'&&s.annualRate!==creditEstimate(comparison.profile).rate)){invalidate();$('#stale-banner').textContent='The Experian reference changed. Your saved figures are shown; compare again to use the latest report.';}
    $('#credit-update-status').textContent=next.lastError||creditCheckMessage(next.status);
    $('#rate-source-guide .details-content').outerHTML=renderRateEvidence();
    if(step===2&&validateProfile(false))renderRateCards();
  }catch{$('#credit-update-status').textContent='Report check unavailable. Last verified averages retained.';}
}
function storedDraft(value){
  const ca=value.ca;
  return {fields:value.fields,mode:value.mode,basis:value.basis,example:value.example,budgetSubmitted:value.budgetSubmitted,priceEstimate:value.priceEstimate||ca?.savedTotal||(ca?.appliedFingerprint&&ca.appliedCost?{total:ca.appliedCost.total,calculatedAt:ca.appliedAt||new Date().toISOString()}:null)};
}
function captureDeviceNumbers(){
  const fields=Object.fromEntries(SAVED_FIELD_IDS.map(id=>{const e=$('#'+id);return [id,e?.type==='checkbox'?e.checked:e?.value??''];}));
  return {category,step,activeTool,dirty,current:{fields,mode:checked('comparison-mode'),basis:checked('estimate-basis'),example,budgetSubmitted,priceEstimate:caExperience.priceSnapshot()},drafts:Object.fromEntries([...drafts].map(([key,value])=>[key,storedDraft(value)])),lastComparison:comparison&&comparisonInput?{input:comparisonInput,calculatedAt:comparisonCalculatedAt}:null};
}
function restoreDeviceNumbers(saved){
  drafts.clear();for(const [key,value] of Object.entries(saved.drafts))drafts.set(key,{...value,ca:null});
  category=saved.category;caExperience.restore(null);apply(saved.current.fields);setChoice('comparison-mode',saved.current.mode);setChoice('estimate-basis',saved.current.basis);example=saved.current.example;budgetSubmitted=saved.current.budgetSubmitted;
  configureCategory();if(saved.current.priceEstimate)caExperience.restoreSavedTotal(saved.current.priceEstimate);updateAmount();
  comparisonInput=saved.lastComparison?.input??null;comparisonCalculatedAt=saved.lastComparison?.calculatedAt??null;
  comparison=comparisonInput?buildBuyerComparison(comparisonInput,new Date(comparisonCalculatedAt)):null;
  if(comparisonInput?.bankSnapshot)bankFeed={snapshot:comparisonInput.bankSnapshot};
  if(comparisonInput?.tierSnapshot)tierFeed={snapshot:comparisonInput.tierSnapshot};
  if(comparisonInput?.snapshot)feed={snapshot:comparisonInput.snapshot,status:currentRateStatus(comparisonInput.snapshot).state};
  dirty=saved.dirty;activateStep(saved.step,false);if(step===2&&validateProfile(false))renderRateCards();
  if(comparison){
    $('#results').hidden=false;renderResults();
    $('#saved-comparison-notice').textContent='Restored comparison · calculated '+new Date(comparisonCalculatedAt).toLocaleString()+'. Original rates and source dates are kept; current APR references are checked separately.';$('#saved-comparison-notice').hidden=false;
    $('#stale-banner').hidden=!dirty;
    ['download-csv','print-comparison','math-option','rate-increase','extra-payment','check-budget'].forEach(id=>$('#'+id).disabled=dirty);
    updateToolsAvailability();if(saved.activeTool&&!dirty)openTool(saved.activeTool);
  }
}
function clearDeviceNumbers(){
  drafts.clear();category='new';comparison=null;comparisonInput=null;comparisonCalculatedAt=null;dirty=false;example=true;budgetSubmitted=false;
  apply(defaults);caExperience.restore(null);caExperience.clearNotes();configureCategory();activateStep(1,false);clearErrors();
  $('#results').hidden=true;$('#saved-comparison-notice').hidden=true;$('#budget-results').innerHTML='';$('#app-status').textContent='Loan and budget numbers cleared from this browser.';
}
setupContact();
$('#year').textContent=new Date().getFullYear();configureCategory();activateStep(1,false);deviceSaving=setupDeviceSaving({capture:captureDeviceNumbers,restore:restoreDeviceNumbers,reset:clearDeviceNumbers});loadRates();loadCreditRates();loadTierRates();loadBankRates();setInterval(()=>{loadRates();loadCreditRates();loadTierRates();loadBankRates();},3600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadRates();loadCreditRates();loadTierRates();loadBankRates();}});
