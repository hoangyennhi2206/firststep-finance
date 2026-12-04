export const GOVERNMENT_FEE_SOURCES=Object.freeze({
  checkedOn:'2026-12-04',
  fees:'https://www.dmv.ca.gov/portal/vehicle-registration/registration-fees/',
  counties:'https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1a-county-and-city-fees/',
  partialCounties:'https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1b-air-quality-partial-counties/',
  collection:'https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/collection-and-payment-of-fees-and-penalties/city-and-county-fees/',
  smog:'https://www.bar.ca.gov/smog-check',
  smogAges:'https://www.dmv.ca.gov/portal/uploads/2020/05/18vin19.pdf'
});

// Standard non-commercial passenger vehicles only. Numbers are the listed
// theft, SAFE, fingerprint, transport, air-quality low/high, and AVA status.
// A past/unclear sunset is a 0–1 planning allowance, never a claimed extension.
// Ended and suspended programs are excluded according to the appendix notes.
const countyRows=[
 ['Alameda',2,1,2,10,6,6,'2023-05-31'],['Alpine',0,0,1,0,0,0,null],
 ['Amador',0,0,0,0,4,4,'2032-04-30'],['Butte',1,0,0,0,4,4,'2023-07-31'],
 ['Calaveras',0,0,0,0,0,0,'2036-06-30'],['Colusa',1,0,1,0,6,6,null],
 ['Contra Costa',1,1,2,0,6,6,'2032-04-30'],['Del Norte',0,1,1,0,6,6,'2027-05-31'],
 ['El Dorado',1,1,1,0,6,6,'2026-06-30'],['Fresno',1,0,1,0,19,19,null],
 ['Glenn',0,1,1,0,4,4,null],['Humboldt',1,1,1,0,6,6,'2032-04-30'],
 ['Imperial',1,1,0,0,6,6,'2023-03-31'],['Inyo',0,0,1,0,0,0,null],
 ['Kern',1,1,2,0,6,19,null],['Kings',2,0,1,0,19,19,'2027-05-31'],
 ['Lake',1,1,0,0,0,0,'2032-04-30'],['Lassen',1,0,1,0,3,3,'uncertain'],
 ['Los Angeles',2,1,1,0,6,7,null],['Madera',1,0,1,0,19,19,'2035-10-31'],
 ['Marin',2,1,1,10,6,6,'2032-04-30'],['Mariposa',0,0,0,0,0,0,null],
 ['Mendocino',1,1,1,0,6,6,null],['Merced',1,1,2,0,19,19,'2030-07-16'],
 ['Modoc',0,0,0,0,0,0,null],['Mono',1,0,1,0,0,0,null],
 ['Monterey',1,1,2,0,6,6,'2032-04-30'],['Napa',2,1,1,0,6,6,null],
 ['Nevada',1,0,0,0,4,4,'uncertain'],['Orange',2,1,1,0,7,7,null],
 ['Placer',1,0,1,0,6,6,null],['Plumas',1,0,0,0,6,6,'uncertain'],
 ['Riverside',2,1,2,0,4,7,'uncertain'],['Sacramento',2,1,1,0,6,6,'2022-04-30'],
 ['San Benito',1,1,1,0,6,6,null],['San Bernardino',2,1,2,0,4,7,null],
 ['San Diego',1,1,1,0,4,4,null],['San Francisco',1,1,2,10,6,6,'2023-05-31'],
 ['San Joaquin',2,1,1,0,19,19,'2032-04-30'],['San Luis Obispo',1,1,1,0,6,6,null],
 ['San Mateo',2,1,1,10,6,6,null],['Santa Barbara',1,1,1,0,6,6,null],
 ['Santa Clara',2,1,1,10,6,6,'2032-04-30'],['Santa Cruz',2,1,2,0,6,6,'2032-04-30'],
 ['Shasta',1,0,0,0,3,3,null],['Sierra',0,0,0,0,2,2,null],
 ['Siskiyou',2,0,1,0,0,0,null],['Solano',2,1,2,0,6,6,'2032-04-30'],
 ['Sonoma',2,1,2,0,6,6,'2035-04-30'],['Stanislaus',1,0,1,0,19,19,'2032-04-30'],
 ['Sutter',0,1,0,0,6,6,null],['Tehama',0,0,0,0,6,6,'uncertain'],
 ['Trinity',1,0,1,0,6,6,'2032-04-30'],['Tulare',1,0,1,0,19,19,'2032-04-30'],
 ['Tuolumne',1,0,1,0,4,4,'2025-06-30'],['Ventura',1,1,1,0,6,6,null],
 ['Yolo',2,1,1,0,6,6,null],['Yuba',1,1,0,0,6,6,'2032-04-30']
];
export const CA_COUNTIES=Object.freeze(countyRows.map(([name])=>name));
const money=v=>Math.round((v+Number.EPSILON)*100)/100;
const entered=(v,label)=>{if(v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>2000000)throw new RangeError('Enter a valid '+label+'.');return money(Number(v));};
const dateKey=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);

export function estimateCountyFees(county,now=new Date()){
 const row=countyRows.find(r=>r[0]===county);if(!row)return null;
 const [name,theft,safe,fingerprint,transport,airLow,airHigh,ava]=row;
 const today=dateKey(now),active=ava&&ava!=='uncertain'&&today<=ava;
 const low=theft+safe+fingerprint+transport+airLow+(active?1:0);
 const high=theft+safe+fingerprint+transport+airHigh+(ava?1:0);
 const details=[['Theft / DUI',theft],['Freeway emergency services',safe],['Fingerprint identification',fingerprint],['County transportation',transport]].filter(([,v])=>v>0).map(([label,amount])=>({label,amount}));
 if(airHigh)details.push({label:airLow===airHigh?'Air quality':'Air quality · district-dependent',amount:airHigh,low:airLow,high:airHigh});
 if(ava)details.push({label:active?'Abandoned-vehicle program':'Possible abandoned-vehicle program · status needs checking',amount:1,low:active?1:0,high:1});
 return {county:name,low,high,details,uncertain:low!==high,source:GOVERNMENT_FEE_SOURCES.counties};
}

export function estimateGovernmentExtras(p,now=new Date()){
 const f=p.governmentFees||{},lines=[],warnings=[],notes=[];
 let low=0,high=0;
 const add=(label,min,max=min)=>{min=money(min);max=money(max);lines.push({label,amount:max,low:min,high:max});low+=min;high+=max;};
 const annual=p.category==='new'||p.renewal==='due';
 if(f.countyTotal!=null&&f.countyTotal!=='')add('County / district total entered by you',entered(f.countyTotal,'county total'));
 else if(annual){
   const county=estimateCountyFees(f.county,now);
   if(county){add(county.county+' county / district estimate',county.low,county.high);notes.push('County breakdown: '+county.details.map(d=>d.label+' $'+d.amount).join('; ')+(county.details.length?'': 'no component listed in this table')+'.');if(county.uncertain)warnings.push('The county range reflects district boundaries or an unclear / expired program sunset. The upper end is included as a planning allowance, not a verified charge.');}
   else warnings.push('Choose a county or enter its quoted total. County / district charges are missing, not confirmed $0.');
 }else notes.push('Annual county / district fees are not added again when used-car registration is current. Confirm any transfer-specific assessments with DMV.');

 const fuel=f.fuel,year=Number(p.modelYear),feeYear=Number(dateKey(now).slice(0,4)),age=feeYear-year;
 const validYear=Number.isInteger(year)&&year>=1886&&year<=feeYear+1;
 if(f.addressExempt===true&&f.county==='Los Angeles'&&f.matchedZip==='90704')notes.push('Matched Catalina Island ZIP 90704: the DMV-listed address smog exception is applied. Confirm the vehicle registration record.');
 else if(fuel==='electric')notes.push('Battery-electric / hydrogen fuel-cell: no modeled smog charge. Hybrids do not qualify as zero-emission vehicles.');
 else if(!['gas','hybrid','diesel'].includes(fuel))warnings.push('Select a powertrain to estimate smog fees and any ZEV renewal fee. These amounts are not included yet.');
 else if(!validYear)warnings.push('Choose a model year to estimate smog fees. No smog amount is included yet.');
 else if((fuel==='diesel'&&year<=1997)||(fuel!=='diesel'&&year<=1975))notes.push('The selected model year is normally exempt from the modeled smog requirement.');
 else {
   if(annual&&fuel!=='diesel'&&age<8){
     const fee=age<6?20:25;
     if(f.smogArea==='yes')add('Smog abatement · '+(age<6?'six or fewer':'seven / eight')+' model years',fee);
     else if(f.smogArea==='no')notes.push('Annual smog abatement omitted: you indicated a non-biennial smog area.');
     else{add('Possible annual smog abatement · area not confirmed',0,fee);warnings.push('Smog abatement depends on the registration area. Its upper-end allowance is included until you confirm the area.');}
   }
   const needsInspection=p.category==='used'&&(fuel==='diesel'||age>=4);
   if(p.category==='used'&&fuel!=='diesel'&&age<4)add('Smog transfer · four or fewer model years',8);
   if(needsInspection){
     if(f.certificate==='add')add('Smog certificate · added only once',8.25);
     else warnings.push('A used-car smog certificate may be needed. Its $8.25 certificate fee is not added unless you choose to include it; confirm whether the seller already covers it.');
     warnings.push('Smog inspection labor is a separate shop / dealer charge, not a fixed government fee. Enter a quoted charge in dealer items only if not already included; verify its tax treatment.');
   }
 }
 const plate=f.plate||'auto';
 if(plate==='auto'){if(p.category==='new')add('Standard original plates · reflectorization',1);else notes.push('Assumes the used car keeps its existing standard plates; no extra plate charge added.');}
 else if(plate==='replace')add('Replacement standard license plates',28);
 else if(plate==='keep')notes.push('Existing standard plates retained; no replacement plate fee added.');
 else warnings.push('Special / personalized / reassigned plates need an exact DMV quote. Their extra cost is not included.');
 if(f.replacementTitle===true)add('Replacement title · only if required',28);
 notes.push('The $76 registration line already includes the $3 alternative-fuel/technology registration fee. The $20 smog abatement amount already includes its $8 technology component; neither is added twice.');
 warnings.push('Estimates assume timely payment and a standard California passenger-vehicle transaction. Vehicle-record balances, penalties, tolls, exemptions and special services require a DMV quote.');
 if(feeYear>2026)warnings.push('These government-fee references were reviewed in December 2026. Confirm the current fee schedule; daily APR checks do not refresh government fees.');
 return {total:money(high),low:money(low),high:money(high),lines,warnings,notes,checkedOn:GOVERNMENT_FEE_SOURCES.checkedOn};
}
