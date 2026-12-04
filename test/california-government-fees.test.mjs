import test from 'node:test';
import assert from 'node:assert/strict';
import {CA_COUNTIES,estimateCountyFees,estimateGovernmentExtras} from '../public/california-government-fees.mjs';
import {estimateCaliforniaPurchase,estimateCaDmv} from '../public/california-model.mjs';
const now=new Date('2026-12-04T20:00:00Z');
const profile=(changes={},fees={})=>({category:'new',modelYear:2026,renewal:'current',vehicleType:'passenger',vehiclePrice:30000,otherFees:0,governmentFees:{county:'Orange',fuel:'gas',smogArea:'yes',plate:'auto',...fees},...changes});
test('all 58 counties have distinct numeric fee components and bounded ranges',()=>{
 assert.equal(CA_COUNTIES.length,58);assert.equal(new Set(CA_COUNTIES).size,58);
 for(const name of CA_COUNTIES){const result=estimateCountyFees(name,now);assert.ok(result.low>=0);assert.ok(result.high>=result.low);assert.equal(result.high,result.details.reduce((n,l)=>n+l.amount,0));}
 assert.equal(estimateCountyFees('Not a California county',now),null);
});
test('county estimates respect published non-commercial amounts and ended programs',()=>{
 assert.equal(estimateCountyFees('Orange',now).high,11);
 assert.equal(estimateCountyFees('Fresno',now).high,21);
 assert.equal(estimateCountyFees('Glenn',now).high,6);
 assert.equal(estimateCountyFees('Shasta',now).high,4);
 assert.equal(estimateCountyFees('Santa Clara',now).high,21);
 assert.equal(estimateCountyFees('San Francisco',now).high,21);
});
test('district differences and past or unclear sunsets remain explicit ranges',()=>{
 assert.deepEqual([estimateCountyFees('Kern',now).low,estimateCountyFees('Kern',now).high],[10,23]);
 assert.deepEqual([estimateCountyFees('Los Angeles',now).low,estimateCountyFees('Los Angeles',now).high],[10,11]);
 assert.deepEqual([estimateCountyFees('Alameda',now).low,estimateCountyFees('Alameda',now).high],[21,22]);
 assert.equal(estimateCountyFees('Amador',new Date('2032-05-01T20:00Z')).low,4);
});
test('new gas car adds county, one smog amount and original reflectorization',()=>{
 const r=estimateGovernmentExtras(profile(),now);assert.equal(r.total,32);assert.equal(r.low,32);
 assert.equal(r.lines.filter(l=>/Smog abatement/.test(l.label)).length,1);
 assert.equal(r.lines.find(l=>/Smog abatement/.test(l.label)).amount,20);
 assert.ok(!r.lines.some(l=>/technology/.test(l.label)));
});
test('model-year counting uses current year minus model year plus one at 6/7/8/9 boundaries',()=>{
 for(const [year,expected] of [[2027,20],[2021,20],[2020,25],[2019,25],[2018,0]]){
  const r=estimateGovernmentExtras(profile({category:'used',renewal:'due',modelYear:year}),now);
  assert.equal(r.lines.filter(l=>/Smog abatement/.test(l.label)).reduce((n,l)=>n+l.amount,0),expected);
 }
});
test('used transfer four-model-year exemption ends before the fifth model year',()=>{
 for(const [year,expected] of [[2026,8],[2023,8],[2022,0]]){
  const r=estimateGovernmentExtras(profile({category:'used',modelYear:year}),now);
  assert.equal(r.lines.filter(l=>/Smog transfer/.test(l.label)).reduce((n,l)=>n+l.amount,0),expected);
 }
});
test('current used registration does not duplicate annual county or abatement fees',()=>{
 const r=estimateGovernmentExtras(profile({category:'used',modelYear:2023}),now);assert.equal(r.total,8);
 assert.ok(!r.lines.some(l=>/county|abatement/.test(l.label)));
});
test('electric vehicles and diesel avoid gas smog abatement and hybrids retain it',()=>{
 assert.equal(estimateGovernmentExtras(profile({}, {fuel:'electric'}),now).total,12);
 assert.equal(estimateGovernmentExtras(profile({}, {fuel:'diesel'}),now).total,12);
 assert.equal(estimateGovernmentExtras(profile({}, {fuel:'hybrid'}),now).total,32);
 const d=estimateGovernmentExtras(profile({category:'used',modelYear:2026},{fuel:'diesel',certificate:'add'}),now);assert.equal(d.total,8.25);
});
test('unknown smog area shows an allowance, and missing inputs remain unestimated',()=>{
 const r=estimateGovernmentExtras(profile({}, {smogArea:'unknown'}),now);assert.equal(r.low,12);assert.equal(r.high,32);assert.ok(r.warnings.some(w=>/area/.test(w)));
 const missing=estimateGovernmentExtras(profile({modelYear:null},{fuel:'unknown',county:''}),now);assert.equal(missing.total,1);assert.ok(missing.warnings.some(w=>/missing/.test(w)));assert.ok(missing.warnings.some(w=>/not included/.test(w)));
 assert.equal(estimateGovernmentExtras(profile({}, {smogArea:'no'}),now).total,12);
});
test('a quoted county component replaces the whole county estimate including a confirmed zero',()=>{
 assert.equal(estimateGovernmentExtras(profile({}, {countyTotal:4.75}),now).total,25.75);
 assert.equal(estimateGovernmentExtras(profile({}, {countyTotal:0}),now).total,21);
 assert.throws(()=>estimateGovernmentExtras(profile({}, {countyTotal:-1}),now),/county total/);
});
test('certificate pass-through and replacement paperwork are opt-in and counted once',()=>{
 const r=estimateGovernmentExtras(profile({category:'used',modelYear:2018},{certificate:'add',plate:'replace',replacementTitle:true}),now);
 assert.equal(r.total,64.25);assert.equal(r.lines.filter(l=>/certificate/.test(l.label)).length,1);
 assert.equal(estimateGovernmentExtras(profile({category:'used',modelYear:2018}),now).total,0);
 assert.ok(r.warnings.some(w=>/labor/.test(w)));
 assert.ok(estimateGovernmentExtras(profile({}, {plate:'special'}),now).warnings.some(w=>/personalized/.test(w)));
});
test('government additions affect out-the-door cost without increasing sales tax',()=>{
 const p={...profile(),state:'CA',seller:'ca-dealer',salePrice:30000,discount:0,rebate:0,docFee:85,taxRate:.0875,taxConfirmed:true,chargesConfirmed:true,newTires:4,items:[]};
 const r=estimateCaliforniaPurchase(p,now),base=estimateCaliforniaPurchase({...p,governmentFees:undefined},now);
 assert.equal(r.dmv.total,469);assert.equal(r.total,33193.44);assert.equal(r.tax,base.tax);assert.equal(r.taxableBase,30085);
});
test('the full official DMV override replaces every modeled government line',()=>{
 const r=estimateCaDmv({...profile({}, {replacementTitle:true,countyTotal:300}),override:500},now);assert.equal(r.total,500);assert.equal(r.lines.length,1);assert.equal(r.method,'entered-total');
});
test('fee references are dated separately from daily APR checks',()=>{
 const r=estimateGovernmentExtras(profile(),new Date('2027-02-01T20:00Z'));assert.equal(r.checkedOn,'2026-12-04');assert.ok(r.warnings.some(w=>/daily APR/.test(w)));
});
