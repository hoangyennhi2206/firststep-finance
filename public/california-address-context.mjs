import {CA_COUNTIES} from './california-government-fees.mjs';

export const SMOG_AREA_RULES=Object.freeze({reviewedOn:'2026-12-04',partialListRevisedOn:'2011-11',
 countySource:'https://www.dmv.ca.gov/portal/vehicle-registration/smog-inspections/',
 zipSource:'https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1c-partial-biennial-smog-counties-zip-codes/'});
const countywide=new Set(['Alameda','Butte','Colusa','Contra Costa','Fresno','Glenn','Kern','Kings','Los Angeles','Madera','Marin','Merced','Monterey','Napa','Nevada','Orange','Sacramento','San Benito','San Francisco','San Joaquin','San Luis Obispo','San Mateo','Santa Barbara','Santa Clara','Santa Cruz','Shasta','Solano','Stanislaus','Sutter','Tehama','Tulare','Ventura','Yolo','Yuba']);
const nonBiennial=new Set(['Alpine','Amador','Calaveras','Del Norte','Humboldt','Imperial','Inyo','Lake','Lassen','Mariposa','Mendocino','Modoc','Mono','Plumas','Sierra','Siskiyou','Trinity','Tuolumne']);
// Published DMV Appendix 1C ranges, not an address geocoder. Unlisted ZIPs in
// partial counties stay unknown because the published list is dated 2011.
const ranges={
 'El Dorado':'95613-14 95619 95623 95629 95633-36 95643 95651 95656 95664 95667 95672 95682 95684 95709 95720-21 95735 95762',
 'Placer':'95602-04 95626 95631 95648 95650 95658 95661 95663 95668 95677-78 95681 95692 95701 95703 95713-15 95717 95722 95736 95746-47 95765 96161',
 'Riverside':'91718-20 91752 91760 92028 92201-03 92210-11 92220 92223 92230 92234-36 92240-41 92247-48 92253-55 92258 92260-64 92270 92274 92276 92282 92292 92302-03 92306 92313 92320 92324 92330-31 92337 92343-44 92348-49 92353 92355 92360-62 92367 92370 92373 92380-81 92383 92387-88 92390 92395-96 92399 92501-23 92530-32 92536 92539 92543-46 92548-49 92551-57 92561-64 92567 92570-72 92581-87 92589-93 92595-96 92599 92860 92877-83',
 'San Bernardino':'91701 91708-10 91729-30 91737 91739 91743 91758-59 91761-64 91766 91784-86 92301 92304-05 92307-12 92313-19 92321-22 92324-27 92329 92331 92333-42 92344-47 92350 92352 92354 92356-59 92365 92368-69 92371-78 92382 92385-86 92391-93 92394-95 92397-99 92400-18 92420 92423-24 92427 92880 93516 93555 93558 93562 93592',
 'San Diego':'91901-03 91908-15 91917 91921 91932-33 91935 91941-47 91950-51 91976-79 92003 92007-11 92013-14 92018-30 92033 92037-40 92046 92049 92051-58 92061 92064-65 92067-69 92071-75 92078-79 92081-85 92088 92090-93 92100-40 92142-45 92147 92149-50 92152-55 92158-99',
 'Sonoma':'94515 94926-28 94931 94951-55 94972 94975 94999 95401-09 95416 95431 95433 95439 95442 95444 95452 95472-73 95476 95487 95492'
};
const expand=list=>list.split(' ').flatMap(token=>{const [first,last]=token.split('-'),end=last?Number(first.slice(0,5-last.length)+last):Number(first);return Array.from({length:end-Number(first)+1},(_,i)=>String(Number(first)+i));});
export const PARTIAL_BIENNIAL_ZIPS=Object.freeze(Object.fromEntries(Object.entries(ranges).map(([county,list])=>[county,Object.freeze(expand(list))])));
export function normalizeCaCounty(value){
 if(typeof value!=='string')return null;
 const key=value.trim().replace(/^city\s+and\s+county\s+of\s+|^county\s+of\s+/i,'').replace(/\s+county\s*$/i,'').replace(/\s+/g,' ').toLowerCase();
 return CA_COUNTIES.find(name=>name.toLowerCase()===key)||null;
}
export function matchedCaliforniaZip(formattedAddress){
 return typeof formattedAddress==='string'?formattedAddress.match(/,\s*CA\s+(9[0-6]\d{3})(?:-\d{4})?\b/i)?.[1]||null:null;
}
export function classifyCaSmogArea(countyValue,zip){
 const county=normalizeCaCounty(countyValue),base={area:'unknown',addressExempt:false,source:SMOG_AREA_RULES.countySource,reviewedOn:SMOG_AREA_RULES.reviewedOn};
 if(!county||!/^9[0-6]\d{3}$/.test(zip||''))return {...base,reason:'A matched California county and ZIP are needed. Choose manually if unsure.'};
 if(zip==='90704')return county==='Los Angeles'?{...base,area:'no',addressExempt:true,source:SMOG_AREA_RULES.zipSource,reason:'DMV lists the Catalina Island 90704 address exception. Confirm your DMV record.'}:{...base,reason:'The matched county and Catalina ZIP conflict. Confirm the address before choosing an area.'};
 if(countywide.has(county))return {...base,area:'yes',reason:'DMV lists this county for biennial smog checks. Vehicle exemptions still apply.'};
 if(nonBiennial.has(county))return {...base,area:'no',reason:'Suggested non-biennial: this county is not on DMV’s biennial county lists. Transfer / first-registration checks can still apply.'};
 const found=PARTIAL_BIENNIAL_ZIPS[county]?.includes(zip);
 return {...base,area:found?'yes':'unknown',source:SMOG_AREA_RULES.zipSource,referenceRevisedOn:SMOG_AREA_RULES.partialListRevisedOn,reason:found?'This ZIP appears in DMV’s partial-county biennial list (revised November 2011). Review against your DMV record.':'This ZIP is not in DMV’s dated partial-county list. We have not assumed an exemption; confirm manually.'};
}
export function addressContextFromLookup(lookup,selected){
 if(lookup?.confidence!=='High'||!Array.isArray(lookup.candidates)||selected==null||selected==='')return null;
 const index=Number(selected);if(!Number.isInteger(index)||index<0)return null;
 const row=lookup.candidates[index],county=normalizeCaCounty(row?.county),zip=matchedCaliforniaZip(lookup.formattedAddress);
 if(!row||!county||!zip)return null;
 if(lookup.matchedZip&&lookup.matchedZip!==zip)return null;
 return {county,zip,smog:classifyCaSmogArea(county,zip)};
}
