export const BANK_SOURCE=Object.freeze({name:'Bank of America',provider:'bank-of-america',url:'https://www.bankofamerica.com/auto-loans/auto-loan-rates/',rulesUrl:'https://www.bankofamerica.com/auto-loans/auto-loan-faq/',feedUrl:'https://www.bankofamerica.com/salesservices/getProductById?epcCode=FSTC0000V0KWSC6XL1&state=CA',capitalOneUrl:'https://www.capitalone.com/cars/faq',capitalOneRefinanceUrl:'https://www.capitalone.com/auto-financing/refinance/',rulesReviewedOn:'2026-12-06'});
export const pacificDay=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(d);
export function validateBankSnapshot(raw,now=new Date()){
 if(raw?.schemaVersion!==1||raw.provider!==BANK_SOURCE.provider||raw.state!=='CA'||raw.referenceMonths!==60||raw.membershipRequired!==false||raw.rewardsDiscountIncluded!==false||raw.source!==BANK_SOURCE.url||raw.asOf!==null)throw Error('Unrecognized California bank reference.');
 const checked=Date.parse(raw.checkedAt);if(!Number.isFinite(checked)||checked>now.getTime()+60000)throw Error('Invalid bank check date.');
 const products={};for(const key of ['new','used']){const apr=raw.products?.[key]?.apr;if(!Number.isFinite(apr)||apr<0||apr>40)throw Error('Invalid bank APR.');products[key]={apr};}
 return {schemaVersion:1,provider:BANK_SOURCE.provider,name:BANK_SOURCE.name,state:'CA',referenceMonths:60,membershipRequired:false,rewardsDiscountIncluded:false,source:BANK_SOURCE.url,checkedAt:new Date(checked).toISOString(),asOf:null,products};
}
export function bankRateStatus(snapshot,now=new Date()){
 try{const s=validateBankSnapshot(snapshot,now),age=now-new Date(s.checkedAt);if(age<0||age>7*86400000)return 'unavailable';return pacificDay(new Date(s.checkedAt))===pacificDay(now)?'fresh':'stale';}catch{return 'unavailable';}
}
export const bankPricingKey=s=>{try{const v=validateBankSnapshot(s);return JSON.stringify(v.products);}catch{return null;}};
export function bankRuleChecks(profile,lender='bank-of-america',now=new Date()){
 const capital=lender==='capital-one',principal=profile.category==='refinance'?profile.balance:profile.price-(profile.down??0)-(profile.trade??0);
 if(profile.category==='refinance')return {lender:capital?'Capital One':BANK_SOURCE.name,rows:[{label:'Refinancing',state:'review',text:capital?'Request a refinance quote directly. Purchase rules and APRs are not used for refinancing.':'A current, consistently confirmed refinance offer is not mapped here. Use a written refinance quote.'}],quoteUrl:capital?BANK_SOURCE.capitalOneRefinanceUrl:BANK_SOURCE.rulesUrl};
 const age=profile.year==null?null:now.getFullYear()-profile.year,limit=capital?120000:125000,min=capital?4000:7500;
 return {lender:capital?'Capital One Auto Navigator':BANK_SOURCE.name,quoteUrl:capital?BANK_SOURCE.capitalOneUrl:BANK_SOURCE.rulesUrl,rows:[
  {label:'Membership',state:'context',text:'No credit-union membership required. Approval and other lender conditions still apply.'},
  {label:'Amount borrowed',state:principal>=min?'within':'outside',text:`Published minimum $${min.toLocaleString('en-US')}. `+(principal>=min?'Your entered amount meets this one condition.':'Your entered amount is below this minimum.')},
  {label:'Model year',state:age==null?'review':(capital?age<10:age<=10)?'within':'outside',text:age==null?'Add the model year in Your details.':capital?'Standard guidance: within the last 10 model years; exceptions may be considered.':'Vehicles older than 10 calendar years are excluded.'},
  {label:'Mileage',state:profile.mileage==null?'review':profile.mileage<limit?'within':'outside',text:profile.mileage==null?'Add mileage in Your details.':`Standard guidance: fewer than ${limit.toLocaleString('en-US')} miles.`+(capital?' Exceptions may be considered.':'')},
  {label:'Seller & vehicle',state:'review',text:capital?'Participating dealer; personal-use car, truck, minivan or SUV. Ask Capital One about exceptions.':'Approved dealer; eligible personal-use vehicle and acceptable title. Published minimum vehicle value is $6,000 using the bank’s valuation, not your tax-inclusive price.'},
  {label:'Your rate',state:'review',text:'No complete public FICO-by-term price table is mapped for this bank. Get a quote for your own credit, income, vehicle and term.'}
 ]};
}
export function bankReference(profile,months,snapshot,now=new Date()){
 const unavailable=reason=>({available:false,reason});const status=bankRateStatus(snapshot,now);
 if(status==='unavailable')return unavailable('The bank reference needs a successful source check. Enter written offers or use another verified source.');
 if(profile.state!=='CA')return unavailable('This bank example is configured for California.');
 if(profile.channel!=='direct')return unavailable('This is a direct-bank alternative. For dealer-arranged pricing, enter the dealer’s written offer.');
 if(!['new','used'].includes(profile.category))return unavailable('Purchase APRs are not used for refinancing. Enter a written refinance offer.');
 if(![36,48,60,72].includes(months))return unavailable('Choose a supported loan length.');
 if(profile.price-(profile.down??0)-(profile.trade??0)<7500)return unavailable('The bank publishes a $7,500 minimum amount financed. Use a quote from a lender that supports your amount.');
 if(profile.year!=null&&now.getFullYear()-profile.year>10||profile.mileage!=null&&profile.mileage>=125000)return unavailable('This vehicle is outside the bank’s published age or mileage limits. Use a lender-specific written quote.');
 const s=validateBankSnapshot(snapshot,now);let kind=profile.category;
 // A previous-year vehicle purchased from July onward is in the bank’s used-rate category.
 if(kind==='new'&&(profile.mileage>=10000||profile.year!=null&&profile.year<now.getFullYear()&&now.getMonth()>=6))kind='used';
 return {available:true,rate:s.products[kind].apr,source:BANK_SOURCE.name,url:BANK_SOURCE.url,checkedAt:s.checkedAt,asOf:null,status,referenceMonths:60,months,kind,termIllustration:months!==60,sourceType:'bank-advertisement',rateType:months===60?'Bank advertised APR example':'Same-rate term illustration',rateMeasure:'apr',proxy:true,feesKnown:false,membershipRequired:false,rewardsDiscountIncluded:false,reason:(kind!==profile.category?'Bank used-rate classification applies to the entered year/mileage. ':'')+(months===60?'California 60-month advertised minimum, without a Rewards discount. Assumes excellent credit; no numeric FICO threshold is published. Other approval and vehicle conditions apply.':'Illustration only: holds the bank’s 60-month advertised APR fixed to compare loan lengths. This is not a published or quoted APR for this term.')};
}
