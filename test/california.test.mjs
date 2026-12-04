import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateCaliforniaPurchase,estimateCaDmv,caTif,validateCaPricing,buildCaliforniaComparison,checkCaQuote,summarizeCaQuotes} from '../public/california-model.mjs';
import {calculateLoan} from '../public/calculator.mjs';
const purchase=(extra={})=>({state:'CA',seller:'ca-dealer',category:'new',salePrice:30000,discount:0,rebate:0,docFee:85,taxRate:.0875,taxConfirmed:true,chargesConfirmed:true,items:[],vehicleType:'passenger',otherFees:0,newTires:4,...extra});
const now=new Date('2026-12-02T20:00:00Z');
test('California purchase tax includes doc charges and excludes actual DMV pass-through and tire fees',()=>{
  const result=estimateCaliforniaPurchase(purchase());
  assert.equal(result.taxableBase,30085);assert.equal(result.tax,2632.44);
  assert.equal(result.dmv.total,437);assert.equal(result.tireFee,7);assert.equal(result.total,33161.44);
});
test('dealer discounts lower the tax base while manufacturer rebates are deducted after tax',()=>{
  const base=estimateCaliforniaPurchase(purchase()),rebate=estimateCaliforniaPurchase(purchase({rebate:1000})),discount=estimateCaliforniaPurchase(purchase({discount:1000}));
  assert.equal(rebate.tax,base.tax);assert.equal(rebate.total,32161.44);
  assert.equal(discount.taxableBase,29085);assert.equal(discount.tax,2544.94);
});
test('itemized taxable and confirmed non-taxable charges remain separate and are counted once',()=>{
  const r=estimateCaliforniaPurchase(purchase({override:500,items:[{label:'Accessories',amount:1000,taxable:true},{label:'Confirmed separate service',amount:50,taxable:false}]}));
  assert.equal(r.taxableBase,31085);assert.equal(r.dmv.total,500);assert.equal(r.tax,2719.94);assert.equal(r.total,34361.94);
});
test('California does not reduce taxable price for trade equity or down payment',()=>{
  const base=estimateCaliforniaPurchase(purchase()),withEquity=estimateCaliforniaPurchase(purchase({trade:5000,down:2000}));assert.equal(withEquity.tax,base.tax);assert.equal(withEquity.total,base.total);
});
test('transportation improvement fee brackets select published boundary values',()=>{
  assert.deepEqual([4999.99,5000,24999.99,25000,34999.99,35000,59999.99,60000].map(caTif),[33,66,66,132,132,198,198,231]);
});
test('used transfers do not automatically incur a full annual registration charge',()=>{
  const current=estimateCaDmv({...purchase({category:'used'}),vehiclePrice:30000,renewal:'current'}),due=estimateCaDmv({...purchase({category:'used'}),vehiclePrice:30000,renewal:'due'});
  assert.equal(current.total,15);assert.equal(due.total,452);
  assert.throws(()=>estimateCaDmv({...purchase({category:'used'}),vehiclePrice:30000,renewal:'unknown'}),/renewal/);
});
test('ZEV road improvement fees apply to modeled 2020+ renewals, not initial new registrations',()=>{
  const newZev=estimateCaliforniaPurchase(purchase({zeroEmission:true,modelYear:2026}));assert.equal(newZev.dmv.total,437);
  const used=estimateCaDmv({...purchase({category:'used'}),vehiclePrice:30000,renewal:'due',zeroEmission:true,modelYear:2020});assert.equal(used.total,573);
  assert.throws(()=>estimateCaDmv({...purchase({category:'used'}),vehiclePrice:30000,renewal:'due',zeroEmission:true}),/model year/);
});
test('special vehicles require an official DMV total, which replaces all modeled DMV lines',()=>{
  assert.throws(()=>estimateCaliforniaPurchase(purchase({vehicleType:'other'})),/DMV calculator total/);
  const r=estimateCaliforniaPurchase(purchase({vehicleType:'other',override:650}));assert.equal(r.dmv.total,650);assert.equal(r.dmv.lines.length,1);
});
test('unconfirmed local charges remain visible assumptions rather than a claim of completeness',()=>{
  const r=estimateCaliforniaPurchase(purchase({otherFees:null,chargesConfirmed:false,docFee:90,bpa:'no'}));assert.ok(r.warnings.some(s=>s.includes('partial')));assert.ok(r.warnings.some(s=>s.includes('itemized')));assert.ok(r.warnings.some(s=>s.includes('$70')));
});
test('purchase estimates reject outside-California, unsupported transactions, and unconfirmed tax evidence',()=>{
  assert.throws(()=>estimateCaliforniaPurchase(purchase({state:'NV'})),/California/);
  assert.throws(()=>estimateCaliforniaPurchase(purchase({seller:'private'})),/dealer/);
  assert.throws(()=>estimateCaliforniaPurchase(purchase({taxConfirmed:false})),/Confirm/);
  assert.throws(()=>estimateCaliforniaPurchase(purchase({docFee:null})),/document/);
});
test('direct retail minima are not assigned to dealer financing or unconfirmed members',()=>{
  assert.throws(()=>validateCaPricing({state:'CA',channel:'dealer',basis:'daily',navyMembership:'yes'}),/direct-lender/);
  assert.throws(()=>validateCaPricing({state:'CA',channel:'direct',basis:'daily',navyMembership:'unknown'}),/membership/);
  assert.doesNotThrow(()=>validateCaPricing({state:'CA',channel:'dealer',basis:'credit'}));
  assert.throws(()=>buildCaliforniaComparison({profile:{state:'NV'}}),/California/);
});
const forecast={capturedAt:'2026-12-02T19:00:00Z',channel:'direct',category:'new',method:'daily',rateMeasure:'apr',principal:30000,months:60,apr:6,payment:calculateLoan(30000,6,60).payment,otd:33000};
const quote=(extra={})=>({lender:'Anonymous bank A',date:'2026-12-01',state:'CA',channel:'direct',category:'new',principal:30000,months:60,monthly:calculateLoan(30000,7,60).payment,noteRate:7,apr:7.25,fees:0,sameVehicle:true,otd:33300,...extra});
test('recent matched written offers produce observed payment, APR, and purchase-total gaps',()=>{
  const r=checkCaQuote(forecast,quote(),now);assert.equal(r.matched,true);assert.equal(r.aprGap,1.25);assert.equal(r.otdGap,300);assert.ok(r.paymentGap>0);assert.equal(r.forecast.apr,6);
});
test('note interest is never substituted for a missing disclosed APR',()=>{
  const r=checkCaQuote(forecast,quote({apr:null}),now);assert.equal(r.aprGap,null);assert.equal(r.matched,true);
});
test('different amounts, terms, channels, and categories are excluded from matched summaries',()=>{
  for(const extra of [{principal:31000},{months:48},{channel:'dealer'},{category:'used'},{sameVehicle:false},{state:'NV'}]){const r=checkCaQuote(forecast,quote(extra),now);assert.equal(r.matched,false);assert.equal(r.paymentGap,null);assert.equal(r.aprGap,null);}
});
test('old, future, and nonstandard-payment quotes are handled explicitly',()=>{
  assert.equal(checkCaQuote(forecast,quote({date:'2026-10-01'}),now).matched,false);
  assert.throws(()=>checkCaQuote(forecast,quote({date:'2026-12-03'}),now),/future/);
  assert.equal(checkCaQuote(forecast,quote({monthly:100}),now).matched,false);
  assert.throws(()=>checkCaQuote(forecast,quote({fees:null}),now),/fees/);
});
test('quote summaries deduplicate observations, separate method/channel cohorts, and make no accuracy claim',()=>{
  const a=checkCaQuote(forecast,quote(),now),b=checkCaQuote({...forecast,channel:'dealer'},quote({lender:'Dealer B',channel:'dealer'}),now),c=checkCaQuote({...forecast,method:'credit',rateMeasure:'loan-rate'},quote({lender:'Bank C'}),now);
  const s=summarizeCaQuotes([a,a,b,c],forecast);assert.equal(s.total,1);assert.equal(s.matched,1);assert.equal(s.aprMae,1.25);assert.equal(s.independentlyValidated,false);
});
test('quote summaries keep different terms and selected credit tiers out of the current cohort',()=>{
  const f={...forecast,creditTier:'good'},a=checkCaQuote(f,quote(),now);
  const otherCredit=checkCaQuote({...f,creditTier:'fair'},quote({lender:'Different score group'}),now);
  const otherTerm=checkCaQuote({...f,months:48},quote({lender:'Different term',months:48,monthly:calculateLoan(30000,7,48).payment}),now);
  const s=summarizeCaQuotes([a,otherCredit,otherTerm],f);assert.equal(s.total,1);assert.equal(s.matched,1);
});
