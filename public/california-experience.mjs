import {estimateCaliforniaPurchase,requireCalifornia,validateCaPricing,checkCaQuote,summarizeCaQuotes,quoteKey} from './california-model.mjs';
import {estimateGovernmentExtras} from './california-government-fees.mjs';
import {addressContextFromLookup} from './california-address-context.mjs';
import {createAddressAutofill} from './california-address-autofill.mjs';
import {rateKindLabel} from './rate-evidence.mjs';
const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const optional=id=>$(id).value===''?null:Number($(id).value),num=id=>Number($(id).value||0),addressKey=()=>['ca-address','ca-city','ca-zip'].map(id=>$(id).value.trim().toLowerCase()).join('|');
const channelName=c=>c==='dealer'?'Dealer-arranged':'Direct lender';
export function setupCalifornia({getCategory,getComparison,isDirty,onDirty,onPrice}){
  let taxLookup=null,taxKey='',pendingCost=null,pendingFingerprint=null,appliedCost=null,appliedFingerprint=null,forecast=null,golden=null,savedTotal=null,appliedAt=null;
  const records=[];
  const addressAutofill=createAddressAutofill({countyInput:$('ca-county'),smogInput:$('ca-smog-area'),statusElements:[$('ca-address-prefill-status'),$('ca-address-area-status')],reapplyButton:$('ca-use-address-suggestions'),detailsElement:$('ca-address-area-note')});
  $('ca-fee-year').innerHTML=$('model-year').innerHTML;
  function governmentInput(){const context=addressAutofill.matchingContext();return {fuel:({'no':'gas','yes':'electric','hybrid':'hybrid','diesel':'diesel'})[$('ca-zero-emission').value]||'unknown',county:$('ca-county').value,countyTotal:optional('ca-county-total'),smogArea:$('ca-smog-area').value,plate:$('ca-plate').value,certificate:$('ca-smog-certificate').value,replacementTitle:$('ca-replacement-title').checked,addressExempt:context?.smog.addressExempt===true,matchedZip:context?.zip||null};}
  function syncAddressSuggestions(force=false){
    const fresh=taxLookup&&Number.isFinite(Date.parse(taxLookup.checkedAt))&&new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(taxLookup.checkedAt))===today();
    const context=$('ca-tax-mode').value==='lookup'&&taxKey===addressKey()&&fresh?addressContextFromLookup(taxLookup,$('ca-tax-candidate').value):null;
    addressAutofill.apply(context,{force});
  }
  function governmentPreview(){const result=estimateGovernmentExtras({category:getCategory(),renewal:$('ca-renewal').value,modelYear:optional('model-year'),governmentFees:governmentInput()});const range=result.low===result.high?money(result.total):money(result.low)+'–'+money(result.high);$('ca-government-summary').textContent='Extra government fees: '+range+'. '+(result.low!==result.high?'Upper end included for planning. ':'')+result.warnings.filter(w=>/^(Choose|Select)/.test(w)).join(' ')+' Unconfirmed charges may increase this amount.';}
  $('ca-observed-date').max=today();
  const showError=(id,e)=>{$(id).textContent=e.message||String(e);$(id).hidden=false;};
  function renderTaxCandidates(selected=''){
    $('ca-tax-candidate').replaceChildren(new Option('Choose the matching jurisdiction',''));
    taxLookup?.candidates.forEach((c,i)=>$('ca-tax-candidate').append(new Option(`${c.jurisdiction} · ${(c.rate*100).toFixed(3).replace(/0+$/,'').replace(/\.$/,'')}% · ${c.county}`,String(i))));
    $('ca-tax-candidate').value=selected;$('ca-tax-candidates-field').hidden=!taxLookup;
    $('ca-tax-status').textContent=taxLookup?`${taxLookup.formattedAddress}. Checked ${new Date(taxLookup.checkedAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})} PT. Confirm the jurisdiction before using it.`:'';
  }
  async function lookup(){
    taxLookup=null;taxKey='';$('ca-tax-confirm').checked=false;addressAutofill.clear();invalidateCosts();configure();
    $('ca-tax-status').textContent='Looking up this address with CDTFA…';$('ca-lookup-tax').disabled=true;
    try{
      const request={address:$('ca-address').value.trim(),city:$('ca-city').value.trim(),zip:$('ca-zip').value.trim(),consent:$('ca-tax-consent').checked};
      if(!request.consent)throw new Error('Check the consent box before sending an address to CDTFA.');
      const requestedKey=addressKey(),r=await fetch('/api/ca-tax-address',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(20000)}),data=await r.json();
      if(!r.ok)throw new Error(data.error||'Tax lookup unavailable.');
      if(addressKey()!==requestedKey)throw new Error('The address changed during lookup. Check it again.');
      taxLookup=data;taxKey=requestedKey;$('ca-tax-confirm').checked=false;renderTaxCandidates(data.candidates.length===1?'0':'');invalidateCosts();configure();
    }catch(e){taxLookup=null;taxKey='';renderTaxCandidates();addressAutofill.clear();configure();$('ca-tax-status').textContent=(e.name==='AbortError'?'The tax service timed out. Use the official lookup or try again.':e.message)+' You can select “I checked a rate with CDTFA” instead.';}
    finally{$('ca-lookup-tax').disabled=false;}
  }
  function taxEvidence(){
    if($('ca-tax-mode').value==='manual')return {rate:optional('ca-manual-tax-rate')==null?null:num('ca-manual-tax-rate')/100,source:'Self-entered from CDTFA; not independently verified'};
    if(!taxLookup||taxKey!==addressKey()||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(taxLookup.checkedAt))!==today())throw new Error('Look up and confirm the current rate for this registration address.');
    const selected=$('ca-tax-candidate').value;if(selected==='')throw new Error('Choose the applicable tax jurisdiction.');
    const candidate=taxLookup.candidates[Number(selected)];if(!candidate)throw new Error('Choose a valid tax jurisdiction.');
    return {rate:candidate.rate,source:`CDTFA address lookup · ${candidate.jurisdiction} · checked ${taxLookup.checkedAt}`};
  }
  function costInput(){
    const evidence=taxEvidence(),items=[];
    for(let i=0;i<6;i++){
      if($('ca-item-row-'+i).hidden)continue;
      const label=$('ca-item-label-'+i).value.trim(),amount=optional('ca-item-amount-'+i);
      if(label||amount!=null&&amount!==0){if(!label||amount==null)throw new Error('Give every added dealer charge a label and amount.');items.push({label,amount,taxable:$('ca-item-tax-'+i).value==='taxable'});}
    }
    return {state:$('ca-state').value,seller:$('ca-seller').value,category:getCategory(),salePrice:optional('ca-sale-price'),discount:num('ca-discount'),rebate:num('ca-rebate'),docFee:optional('ca-doc-fee'),bpa:$('ca-bpa').value,items,taxRate:evidence.rate,taxSource:evidence.source,taxConfirmed:$('ca-tax-confirm').checked,chargesConfirmed:$('ca-charges-confirmed').checked,vehicleType:$('ca-vehicle-type').value,modelYear:optional('model-year'),renewal:$('ca-renewal').value,zeroEmission:$('ca-zero-emission').value==='yes',override:$('ca-dmv-mode').value==='entered'?optional('ca-dmv-override'):null,otherFees:optional('ca-other-dmv'),governmentFees:governmentInput(),newTires:num('ca-new-tires')};
  }
  const fingerprint=()=>JSON.stringify(costInput());
  function invalidateCosts(){savedTotal=null;pendingCost=null;pendingFingerprint=null;appliedFingerprint=null;$('ca-apply-costs').disabled=true;$('ca-cost-error').hidden=true;if(!$('ca-cost-result').hidden)$('ca-cost-result').innerHTML='<p class="ca-notice">Purchase inputs changed. Re-estimate and apply the total to update your loan.</p>';onDirty();}
  function renderReceipt(result){
    const rows=[['MSRP / asking price before tax & fees',result.startingPrice],...(result.discount?[['Dealer discount',-result.discount]]:[]),['Taxable document processing charge',result.docFee],...result.items.map(i=>[i.label+(i.taxable?' · taxable':' · entered non-taxable'),i.amount]),[`Sales/use tax · ${(result.taxRate*100).toFixed(3).replace(/0+$/,'').replace(/\.$/,'')}% on ${money(result.taxableBase)}`,result.tax],...result.dmv.lines.map(l=>[l.label+(l.low!=null&&l.low!==l.high?' · '+money(l.low)+'–'+money(l.high)+'; upper end included':'')+' · government',l.amount]),['California new-tire fee · not taxed',result.tireFee],...(result.rebate?[['Manufacturer rebate · after tax',-result.rebate]]:[])];
    $('ca-cost-result').innerHTML=`<span class="ca-badge">YOUR CALIFORNIA COST RECEIPT</span><dl>${rows.map(([label,amount])=>`<div><dt>${esc(label)}</dt><dd>${money(amount)}</dd></div>`).join('')}<div class="ca-total"><dt>Estimated out-the-door total</dt><dd>${money(result.total)}</dd></div></dl><p class="helper">Before down payment or trade equity. Tax source: ${esc(result.taxSource)}. Loan origination fees are entered separately with each financing offer.</p><details class="ca-receipt-assumptions"><summary>What still needs confirming?</summary><ul class="ca-assumptions">${[...result.warnings,...(result.dmv.governmentExtras?.notes||[])].map(w=>`<li>${esc(w)}</li>`).join('')}<li>California does not deduct trade-in equity from the taxable selling price.</li></ul></details>`;
    $('ca-cost-result').hidden=false;$('ca-cost-result').tabIndex=-1;
    if(result.warnings.length)$('ca-cost-result').insertAdjacentHTML('afterbegin','<p class="ca-receipt-caution">Some dealer or government charges still need confirmation. This total may increase.</p>');
  }
  function calculateCosts(){
    $('ca-cost-error').hidden=true;
    try{if($('ca-dmv-mode').value==='entered'&&optional('ca-dmv-override')==null)throw new Error('Enter the total from the DMV calculator or your itemized quote.');pendingCost=estimateCaliforniaPurchase(costInput());pendingFingerprint=fingerprint();renderReceipt(pendingCost);$('ca-apply-costs').disabled=false;applyCosts();$('ca-cost-result').focus({preventScroll:true});$('ca-cost-result').scrollIntoView({behavior:'smooth',block:'start'});}
    catch(e){pendingCost=null;$('ca-apply-costs').disabled=true;showError('ca-cost-error',e);}
  }
  function applyCosts(){
    try{if(!pendingCost||fingerprint()!==pendingFingerprint)throw new Error('Re-estimate the current purchase inputs first.');appliedCost=pendingCost;appliedAt=new Date().toISOString();savedTotal=null;appliedFingerprint=pendingFingerprint;onPrice(appliedCost.total);configure();$('ca-cost-error').hidden=true;}
    catch(e){showError('ca-cost-error',e);}
  }
  function configure(){
    const refi=getCategory()==='refinance',builder=!refi&&$('ca-cost-mode').value==='estimate',direct=$('ca-channel').value==='direct';
    $('ca-purchase-section').hidden=refi;$('purchase-start').hidden=refi;$('ca-cost-builder').hidden=!builder;$('price-choice').disabled=refi||builder;$('price').readOnly=builder;$('price-choice').closest('.field').hidden=builder;document.querySelector('.workspace').classList.toggle('ca-build-costs',builder);$('ca-price-label').textContent=getCategory()==='used'?'Used-car asking price before tax & fees':'MSRP before tax & fees';$('ca-price-help').textContent=getCategory()==='used'?'Use today’s asking price—not the car’s original MSRP. Add any discount below.':'The manufacturer’s suggested price. Add a dealer discount below if you have one.';
    $('ca-address-fields').hidden=$('ca-tax-mode').value!=='lookup';$('ca-manual-tax').hidden=$('ca-tax-mode').value!=='manual';
    syncAddressSuggestions();
    $('ca-fee-year').value=$('model-year').value;
    $('ca-certificate-field').hidden=getCategory()!=='used';
    try{governmentPreview();}catch(e){$('ca-government-summary').textContent=e.message;}
    const override=$('ca-dmv-mode').value==='entered';$('ca-dmv-override-field').hidden=!override;document.querySelectorAll('.ca-dmv-model-field').forEach(e=>e.hidden=override);$('ca-renewal-field').hidden=override||getCategory()!=='used';
    $('ca-direct-membership').hidden=!direct||!document.querySelector('input[name="estimate-basis"][value="daily"]').checked;$('ca-local-lender').hidden=!direct;
    document.querySelector('.lender-card').hidden=!direct;document.querySelector('.workspace').classList.toggle('ca-dealer-channel',!direct);
    $('ca-scope-message').hidden=$('ca-state').value!=='other';
    $('ca-channel-explainer').textContent=direct?'Direct lender: compare a bank or credit union’s written quote. Advertised minima are benchmarks, not approvals.':'Dealer financing: use your written dealer offer. No dealer-channel feed is connected; retail lender minima are kept separate.';
    const daily=document.querySelector('input[name="estimate-basis"][value="daily"]');daily.disabled=!direct;if(!direct&&daily.checked){daily.checked=false;document.querySelector('input[name="estimate-basis"][value="bank"]').checked=true;}
    if(refi){$('ca-golden-rate').textContent='Golden 1 offers California refinancing online or in a branch. A separately verified refinance APR/term schedule is not mapped here; get a written refinance quote. Purchase minima are not substituted for refinance pricing.';}
    else if(golden?.snapshot&&golden.status!=='unavailable'){
      const s=golden.snapshot;$('ca-golden-rate').textContent=`Published new-car minimum ${s.minimumApr.new.toFixed(2)}% APR · used-car minimum ${s.minimumApr.used.toFixed(2)}% APR. Checked ${new Date(s.checkedAt).toLocaleString('en-US',{timeZone:'America/Los_Angeles'})} PT.${golden.status==='stale'?' Saved data; a current-day check has not succeeded.':''} No auto-product effective date or exact term band is supplied on this rate section.`;
    }else $('ca-golden-rate').textContent='Current Golden 1 data is unavailable. Check the official rate page; no cached number is presented as current.';
  }
  function validate(){
    try{requireCalifornia($('ca-state').value);if(getCategory()!=='refinance'&&$('ca-cost-mode').value==='estimate'&&!(savedTotal&&Math.abs(num('price')-savedTotal.total)<0.005)&&(!appliedFingerprint||appliedFingerprint!==fingerprint()||Math.abs(num('price')-appliedCost.total)>0.005))throw new Error('Calculate and apply your current California purchase estimate before continuing.');return null;}
    catch(e){return {input:$('ca-state').value!=='CA'?$('ca-state'):$('ca-calculate-costs'),message:e.message};}
  }
  function validatePricing(basis){validateCaPricing({state:$('ca-state').value,channel:$('ca-channel').value,basis,navyMembership:$('ca-navy-member').value});}
  function afterComparison(c){
    const planning=c?.scenarios.find(s=>s.basis!=='quote');$('ca-freeze-estimate').disabled=!planning||isDirty();
    if($('ca-result-note'))$('ca-result-note').textContent=`California · ${channelName($('ca-channel').value)} planning route · ${getCategory()==='refinance'?'existing balance':$('ca-cost-mode').value==='estimate'?(savedTotal?'saved California purchase estimate · tax and fees not rechecked':'estimated California purchase costs'):'all-in total entered by you'}.`;
    renderRecords();
  }
  function freeze(){
    try{const c=getComparison(),s=c?.scenarios.find(s=>s.basis!=='quote');if(!s||isDirty())throw new Error('Create a current planning comparison first.');forecast={capturedAt:new Date().toISOString(),state:'CA',category:getCategory(),channel:$('ca-channel').value,method:s.basis,principal:s.principal,months:s.months,apr:s.annualRate,payment:s.payment,otd:$('ca-cost-mode').value==='estimate'&&getCategory()!=='refinance'?appliedCost?.total??savedTotal?.total??null:null};
      forecast.creditTier=s.basis==='tier'?JSON.stringify([s.reference.scoreRange,s.reference.adjustments]):c.profile.credit;
      forecast.referencePeriod=s.reference?.period??null;forecast.referenceVerified=s.reference?.verified??null;
      forecast.rateMeasure=s.basis==='credit'?'loan-rate':s.basis==='bank'&&s.reference.termIllustration?'illustration':'apr';
      $('ca-frozen-summary').textContent=`Frozen ${new Date(forecast.capturedAt).toLocaleString()}: ${channelName(forecast.channel)} · ${forecast.category} · ${money(forecast.principal)} · ${forecast.months} months · ${forecast.apr.toFixed(2)}% ${rateKindLabel(forecast.method)}${forecast.referencePeriod?' ('+forecast.referencePeriod+')':''} · ${money(forecast.payment)}/month. This reference stays fixed while you enter an offer.`;
      $('ca-observed-inputs').hidden=false;$('ca-observed-category').value=forecast.category;$('ca-observed-date').value='';$('ca-quote-error').hidden=true;renderRecords();
    }catch(e){showError('ca-quote-error',e);}
  }
  function recordQuote(){
    try{$('ca-observed-date').max=today();const invalid=[...$('ca-observed-inputs').querySelectorAll('input,select')].find(e=>!e.checkValidity());if(invalid){invalid.focus();throw new Error((invalid.labels?.[0]?.textContent||'Quote field')+': '+invalid.validationMessage);}
      const record=checkCaQuote(forecast,{id:String(records.length+1),lender:$('ca-observed-lender').value,date:$('ca-observed-date').value,state:$('ca-observed-state').value,channel:$('ca-observed-channel').value,category:$('ca-observed-category').value,principal:optional('ca-observed-principal'),months:optional('ca-observed-term'),monthly:optional('ca-observed-payment'),noteRate:optional('ca-observed-note'),apr:optional('ca-observed-apr'),fees:optional('ca-observed-fees'),otd:optional('ca-observed-otd'),sameVehicle:$('ca-observed-same').checked});
      if(records.some(r=>quoteKey(r)===quoteKey(record)))throw new Error('This written offer is already in your notes; it is not counted twice.');
      records.push(record);$('ca-quote-error').hidden=true;renderRecords();
    }catch(e){showError('ca-quote-error',e);}
  }
  const signedMoney=n=>n==null?'Not matched':(n>=0?'+':'−')+money(Math.abs(n));
  function renderRecords(){
    const summary=summarizeCaQuotes(records,forecast);
    $('ca-quote-summary').textContent=forecast?`${summary.matched} matched self-entered offer(s) in this ${forecast.category} / ${channelName(forecast.channel)} / ${forecast.months}-month / ${forecast.method==='daily'?'advertised-minimum':forecast.method==='tier'?'lender-credit-tier':forecast.method==='bank'?'bank-advertised-example':'historical-credit-context'} group with the same selected credit tier. ${summary.excluded} excluded from matching.${summary.aprCount?' Mean absolute APR gap: '+summary.aprMae.toFixed(2)+' percentage points; signed average gap: '+(summary.aprBias>=0?'+':'')+summary.aprBias.toFixed(2)+' points.':''}${summary.paymentMae!=null?' Mean absolute monthly payment gap: '+money(summary.paymentMae)+'.':''} These observations do not establish a population accuracy level.`:records.length?`${records.length} self-entered offer note(s) remain in this session. Freeze an estimate for this category to see its matched group. No independent accuracy claim is made.`:'No actual offers recorded. An advertised rate is not evidence of estimation accuracy.';
    $('ca-quote-records').innerHTML=records.map(r=>`<article class="ca-observed-card"><strong>${esc(r.lender)} · ${esc(r.date)} · ${channelName(r.channel)} · ${esc(r.category)}</strong><p>${r.matched?'Matched inputs for a descriptive gap check.':esc(r.reasons.join(' '))}</p><dl><div><dt>Written payment − frozen estimate</dt><dd>${signedMoney(r.paymentGap)}</dd></div><div><dt>Disclosed APR − reference APR</dt><dd>${r.aprGap==null?(r.forecast.rateMeasure==='loan-rate'?'Industry source supplies no fee-inclusive APR':'No matched disclosed APR'):(r.aprGap>=0?'+':'')+r.aprGap.toFixed(2)+' pp'}</dd></div>${r.otdGap!=null?`<div><dt>Written purchase total − estimated total</dt><dd>${signedMoney(r.otdGap)}</dd></div>`:''}</dl></article>`).join('');$('ca-export-quotes').disabled=!records.length;
  }
  function exportRecords(){
    const rows=[['FirstStep Finance California — self-entered quote checks'],['Not independently validated. No population accuracy claim. No street address or household budget included.'],['Offer label','Quote date','Category','Channel','Reference method','Selected credit tier','Reference report period','Report validated','Frozen at','Estimated amount financed','Quoted amount financed','Estimated term','Quoted term','Reference rate (%)','Reference rate type','Disclosed quote APR (%)','Quoted note rate (%)','Estimated payment','Written payment','Payment gap','APR gap (pp)','Estimated OTD','Written OTD','OTD gap','Lender fees','Matched','Exclusion reasons']];
    records.forEach(r=>rows.push([r.lender,r.date,r.category,r.channel,r.forecast.method,r.forecast.creditTier??'unspecified',r.forecast.referencePeriod??'',r.forecast.referenceVerified??'',r.forecast.capturedAt,r.forecast.principal,r.principal,r.forecast.months,r.months,r.forecast.apr,rateKindLabel(r.forecast.method),r.apr??'',r.noteRate,r.forecast.payment,r.monthly,r.paymentGap??'',r.aprGap??'',r.forecast.otd??'',r.otd??'',r.otdGap??'',r.fees,r.matched,r.reasons.join(' ')]));
    const cell=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';},url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='firststep-california-quote-checks.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $('ca-lookup-tax').addEventListener('click',lookup);$('ca-calculate-costs').addEventListener('click',calculateCosts);$('ca-apply-costs').addEventListener('click',applyCosts);$('ca-freeze-estimate').addEventListener('click',freeze);$('ca-record-quote').addEventListener('click',recordQuote);$('ca-export-quotes').addEventListener('click',exportRecords);
  $('ca-add-charge').addEventListener('click',()=>{const next=[...document.querySelectorAll('.ca-item-row')].find(e=>e.hidden);if(next){next.hidden=false;next.querySelectorAll('input,select').forEach(e=>e.disabled=false);next.querySelector('input').focus();}if(![...document.querySelectorAll('.ca-item-row')].some(e=>e.hidden))$('ca-add-charge').disabled=true;});
  $('ca-cost-builder').addEventListener('input',event=>{
    if(event.target.id==='ca-fee-year')return;
    if(event.target.id==='ca-estimate-ack')return;
    if(['ca-address','ca-city','ca-zip'].includes(event.target.id)){taxLookup=null;taxKey='';$('ca-tax-confirm').checked=false;renderTaxCandidates();addressAutofill.clear({resetManual:true});}
    if(event.target.id==='ca-tax-consent'&&!event.target.checked){taxLookup=null;taxKey='';$('ca-tax-confirm').checked=false;renderTaxCandidates();addressAutofill.clear();}
    if(['ca-tax-candidate','ca-tax-mode'].includes(event.target.id))$('ca-tax-confirm').checked=false;
    if(event.target.id==='ca-county')addressAutofill.manual('county');
    if(event.target.id==='ca-smog-area')addressAutofill.manual('smog');
    invalidateCosts();configure();
  });
  $('ca-use-address-suggestions').addEventListener('click',()=>{syncAddressSuggestions(true);$('ca-tax-confirm').checked=false;invalidateCosts();configure();});
  ['ca-state','ca-channel','ca-navy-member','ca-cost-mode'].forEach(id=>$(id).addEventListener('change',()=>{configure();onDirty();}));
  $('ca-fee-year').addEventListener('change',()=>{$('model-year').value=$('ca-fee-year').value;$('model-year').dispatchEvent(new Event('change',{bubbles:true}));});
  $('model-year').addEventListener('change',()=>{if($('ca-cost-mode').value==='estimate')invalidateCosts();configure();});
  $('ca-quote-check').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT'&&event.target.type!=='checkbox'){event.preventDefault();recordQuote();}});
  function capture(){return {savedTotal,appliedAt,taxLookup,taxKey,taxSelected:$('ca-tax-candidate').value,addressAutofill:addressAutofill.capture(),pendingCost,pendingFingerprint,appliedCost,appliedFingerprint,forecast,visibleRows:[...document.querySelectorAll('.ca-item-row')].filter(e=>!e.hidden).length};}
  function restore(saved){
    savedTotal=null;appliedAt=saved?.appliedAt??null;
    ({taxLookup=null,taxKey='',pendingCost=null,pendingFingerprint=null,appliedCost=null,appliedFingerprint=null,forecast=null}=saved||{});
    addressAutofill.restore(saved?.addressAutofill);
    document.querySelectorAll('.ca-item-row').forEach((e,i)=>{e.hidden=i>=(saved?.visibleRows||2);e.querySelectorAll('input,select').forEach(input=>input.disabled=e.hidden);});$('ca-add-charge').disabled=(saved?.visibleRows||2)>=6;
    if(!saved&&getCategory()!=='new')$('ca-new-tires').value='0';
    renderTaxCandidates(saved?.taxSelected||'');$('ca-cost-result').hidden=!pendingCost;if(pendingCost)renderReceipt(pendingCost);$('ca-apply-costs').disabled=!pendingCost;
    $('ca-observed-inputs').hidden=!forecast;$('ca-frozen-summary').textContent=forecast?`Frozen ${forecast.category} / ${channelName(forecast.channel)} estimate: ${money(forecast.principal)}, ${forecast.months} months, ${forecast.apr.toFixed(2)}% ${rateKindLabel(forecast.method)}, ${money(forecast.payment)}/month.`:'No estimate captured yet.';
    configure();renderRecords();
  }
  function priceSnapshot(){return savedTotal||appliedFingerprint&&appliedCost?{total:savedTotal?.total??appliedCost.total,calculatedAt:savedTotal?.calculatedAt??appliedAt??new Date().toISOString()}:null;}
  function restoreSavedTotal(value){
    if(!value||!Number.isFinite(value.total)||value.total<=0||!Number.isFinite(Date.parse(value.calculatedAt)))return;
    savedTotal={total:value.total,calculatedAt:value.calculatedAt};pendingCost=null;pendingFingerprint=null;appliedCost=null;appliedFingerprint=null;
    $('ca-cost-result').hidden=false;$('ca-apply-costs').disabled=true;
    $('ca-cost-result').innerHTML='<p class="ca-badge">SAVED PURCHASE ESTIMATE</p><p class="ca-total">'+money(savedTotal.total)+'</p><p class="helper">Calculated '+esc(new Date(savedTotal.calculatedAt).toLocaleString())+'. This final price is saved; the street address and detailed receipt are not. Recheck tax and fees by estimating again before buying.</p>';
  }
  const loadGolden=()=>fetch('/api/ca-lender-reference',{cache:'no-store',signal:AbortSignal.timeout(20000)}).then(r=>r.ok?r.json():null).then(data=>{golden=data;configure();}).catch(()=>configure());
  loadGolden();setInterval(loadGolden,3600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadGolden();});
  configure();
  return {priceSnapshot,restoreSavedTotal,clearNotes:()=>{records.splice(0);forecast=null;renderRecords();},configure,validate,validatePricing,afterComparison,capture,restore,onInvalidate:()=>{$('ca-freeze-estimate').disabled=true;},receipt:()=>appliedCost,purchasePending:()=>getCategory()!=='refinance'&&$('ca-cost-mode').value==='estimate'&&!appliedFingerprint&&!savedTotal};
}
