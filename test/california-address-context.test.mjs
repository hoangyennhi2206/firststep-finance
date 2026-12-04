import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCaCounty,matchedCaliforniaZip,classifyCaSmogArea,addressContextFromLookup,PARTIAL_BIENNIAL_ZIPS} from '../public/california-address-context.mjs';
import {createAddressAutofill} from '../public/california-address-autofill.mjs';
import {estimateGovernmentExtras} from '../public/california-government-fees.mjs';

const lookup=(extra={})=>({confidence:'High',formattedAddress:'450 N St, Sacramento, CA 95814',matchedZip:'95814',candidates:[{county:'SACRAMENTO',jurisdiction:'SACRAMENTO',rate:.0875}],...extra});
const context=(county='Sacramento',zip='95814')=>({county,zip,smog:classifyCaSmogArea(county,zip)});
test('county normalization accepts official naming variants without guessing from a city or ZIP',()=>{
 for(const name of ['  SACRAMENTO  ','Sacramento County','County of Sacramento'])assert.equal(normalizeCaCounty(name),'Sacramento');
 assert.equal(normalizeCaCounty('City and County of San Francisco'),'San Francisco');
 for(const name of ['Los Angeles City','95814','Nevada State',null,{}])assert.equal(normalizeCaCounty(name),null);
});
test('smog ZIP comes only from the matched California address, including ZIP+4',()=>{
 assert.equal(matchedCaliforniaZip('450 N St, Sacramento, CA 95814-1234'),'95814');
 for(const address of ['Sacramento 95814','123 Main St, Reno, NV 89501','CA 95814',null])assert.equal(matchedCaliforniaZip(address),null);
});
test('DMV partial-county ranges expand to the published 517 entries',()=>{
 assert.deepEqual(Object.values(PARTIAL_BIENNIAL_ZIPS).map(list=>list.length),[22,27,137,115,182,34]);
 assert.equal(Object.values(PARTIAL_BIENNIAL_ZIPS).flat().length,517);
 assert.ok(PARTIAL_BIENNIAL_ZIPS['El Dorado'].includes('95614'));
 assert.ok(!PARTIAL_BIENNIAL_ZIPS['El Dorado'].includes('95615'));
});
test('countywide and non-biennial guidance remains separate from vehicle eligibility',()=>{
 assert.equal(classifyCaSmogArea('Sacramento','95814').area,'yes');
 const result=classifyCaSmogArea('Humboldt','95501');assert.equal(result.area,'no');assert.match(result.reason,/Transfer/);assert.match(result.reason,/Suggested/);
});
test('listed partial-county ZIPs suggest yes; unlisted ZIPs never imply exemption',()=>{
 assert.equal(classifyCaSmogArea('El Dorado','95762').area,'yes');
 const unlisted=classifyCaSmogArea('El Dorado','96150');assert.equal(unlisted.area,'unknown');assert.match(unlisted.reason,/not assumed an exemption/);assert.equal(unlisted.referenceRevisedOn,'2011-11');
 assert.equal(classifyCaSmogArea('Sonoma','95492').area,'yes');
});
test('Catalina exception requires the matching county and ZIP',()=>{
 const result=classifyCaSmogArea('Los Angeles','90704');assert.equal(result.area,'no');assert.equal(result.addressExempt,true);
 assert.equal(classifyCaSmogArea('Orange','90704').area,'unknown');
 assert.equal(classifyCaSmogArea('Los Angeles','90012').area,'yes');
});
test('unknown county and malformed ZIP never produce an automatic area',()=>{
 for(const [county,zip] of [['Orange',''],['Orange','926123'],['Not a county','92612'],['Orange','10001']])assert.equal(classifyCaSmogArea(county,zip).area,'unknown');
});
test('lookup extraction uses the selected boundary candidate and the geocoded ZIP',()=>{
 const data=lookup({candidates:[{county:'SACRAMENTO'},{county:'YOLO'}]});
 assert.equal(addressContextFromLookup(data,'0').county,'Sacramento');assert.equal(addressContextFromLookup(data,'1').county,'Yolo');
 assert.equal(addressContextFromLookup(data,''),null);
});
test('ambiguous, low-confidence, conflicting and malformed lookup data is left for manual entry',()=>{
 for(const [data,selected] of [[lookup(), ''],[lookup({confidence:'Low'}),'0'],[lookup({matchedZip:'90012'}),'0'],[lookup({candidates:[{county:''}]}),'0'],[lookup({formattedAddress:'Reno, NV 89501'}),'0'],[lookup(),'2'],[lookup(),'0.5']])assert.equal(addressContextFromLookup(data,selected),null);
});
function fixture(){const countyInput={value:''},smogInput={value:'unknown'},status={textContent:''},details={textContent:''},button={hidden:true};const autofill=createAddressAutofill({countyInput,smogInput,statusElements:[status],detailsElement:details,reapplyButton:button});return {autofill,countyInput,smogInput,status,details,button};}
test('a matching address fills both fields with review guidance',()=>{
 const f=fixture();f.autofill.apply(context());assert.equal(f.countyInput.value,'Sacramento');assert.equal(f.smogInput.value,'yes');assert.match(f.status.textContent,/Review/);assert.equal(f.button.hidden,true);
});
test('manual smog selection survives repeated lookup results until the user reapplies suggestions',()=>{
 const f=fixture();f.autofill.apply(context());f.smogInput.value='no';f.autofill.manual('smog');f.autofill.apply(context());assert.equal(f.smogInput.value,'no');assert.equal(f.button.hidden,false);
 f.autofill.apply(context(),{force:true});assert.equal(f.smogInput.value,'yes');assert.equal(f.button.hidden,true);
});
test('manual county changes do not inherit an automatic smog area for a different county',()=>{
 const f=fixture();f.autofill.apply(context());f.countyInput.value='Humboldt';f.autofill.manual('county');assert.equal(f.smogInput.value,'unknown');f.autofill.apply(context());assert.equal(f.countyInput.value,'Humboldt');assert.equal(f.smogInput.value,'unknown');
});
test('address edits clear prior automatic and manual location choices',()=>{
 const f=fixture();f.autofill.apply(context());f.smogInput.value='no';f.autofill.manual('smog');f.autofill.clear({resetManual:true});assert.equal(f.countyInput.value,'');assert.equal(f.smogInput.value,'unknown');assert.equal(f.autofill.matchingContext(),null);
 f.autofill.apply(context('Orange','92612'));assert.equal(f.countyInput.value,'Orange');assert.equal(f.smogInput.value,'yes');
});
test('failed lookup clears automatic fields but retains explicitly entered manual choices',()=>{
 const f=fixture();f.autofill.apply(context());f.smogInput.value='no';f.autofill.manual('smog');f.autofill.apply(null);assert.equal(f.countyInput.value,'');assert.equal(f.smogInput.value,'no');assert.equal(f.autofill.matchingContext(),null);
});
test('category drafts preserve suggestions and overrides independently',()=>{
 const f=fixture();f.autofill.apply(context());f.smogInput.value='no';f.autofill.manual('smog');const saved=f.autofill.capture();
 f.autofill.restore(null);f.countyInput.value='Orange';f.smogInput.value='yes';f.autofill.apply(context('Orange','92612'));
 f.countyInput.value='Sacramento';f.smogInput.value='no';f.autofill.restore(saved);f.autofill.apply(context());assert.equal(f.smogInput.value,'no');assert.match(f.status.textContent,/manual choices/);
});
test('a new unknown partial ZIP cannot retain the previous address’s yes suggestion',()=>{
 const f=fixture();f.autofill.apply(context());f.autofill.apply(context('El Dorado','96150'));assert.equal(f.smogInput.value,'unknown');assert.match(f.details.textContent,/2011/);
});
test('an address exemption cannot bypass smog fees without matching Catalina evidence',()=>{
 const p={category:'used',renewal:'current',modelYear:2026,governmentFees:{county:'Los Angeles',fuel:'gas',smogArea:'no',matchedZip:'90704',addressExempt:true}};
 const now=new Date('2026-12-04T20:00Z');assert.equal(estimateGovernmentExtras(p,now).total,0);
 assert.equal(estimateGovernmentExtras({...p,governmentFees:{...p.governmentFees,matchedZip:'90012'}},now).total,8);
 assert.equal(estimateGovernmentExtras({...p,governmentFees:{...p.governmentFees,county:'Orange'}},now).total,8);
});
