import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import {csvRecords,buildVehicleCatalog,vehicleCsvFromZip} from '../lib/vehicle-catalog.mjs';
import {makesForYear,modelsForYear,presetChoice,MILEAGE_OPTIONS,PRICE_OPTIONS} from '../public/vehicle-options.mjs';

const sample='\uFEFFyear,make,model,baseModel\r\n2026,Toyota,Corolla Hybrid,Corolla\r\n2026,Toyota,Corolla XSE,Corolla\r\n2025,Toyota,Corolla,Corolla\r\n1990,Oldsmobile,Cutlass,Cutlass\r\n';
const catalog=buildVehicleCatalog(sample,'2026-11-20T12:00:00Z');

test('vehicle CSV handles quoted commas, escaped quotes, CRLF, and embedded newlines',()=>{
  assert.deepEqual([...csvRecords('make,model\r\n"Comma, Inc.","A ""Sport""\nEdition"\r\n')],[['make','model'],['Comma, Inc.','A "Sport"\nEdition']]);
  assert.throws(()=>[...csvRecords('make,model\n"unclosed')],/Incomplete/);
});
test('EPA baseModel is case-insensitive and variants collapse without losing model years',()=>{
  assert.deepEqual(catalog.makes.Toyota,{Corolla:[2026,2025]});
  assert.equal(catalog.records,4);assert.equal(catalog.makeCount,2);assert.equal(catalog.modelCount,2);
  assert.equal(catalog.checkedAt,'2026-11-20T12:00:00Z');
});
test('changed columns or invalid source years fail instead of replacing a good catalog',()=>{
  assert.throws(()=>buildVehicleCatalog('year,make\n2026,Toyota'),/columns/);
  assert.throws(()=>buildVehicleCatalog('year,make,model\n1800,Toyota,Corolla'),/Invalid/);
});
test('year filtering keeps discontinued makes available in their actual years',()=>{
  assert.deepEqual(makesForYear(catalog),['Oldsmobile','Toyota']);
  assert.deepEqual(makesForYear(catalog,2026),['Toyota']);
  assert.deepEqual(modelsForYear(catalog,'Oldsmobile',1990),['Cutlass']);
  assert.deepEqual(modelsForYear(catalog,'Oldsmobile',2026),[]);
  assert.deepEqual(makesForYear(catalog,1965),[]);
});
test('preset controls preserve zero, blank, and exact non-preset amounts distinctly',()=>{
  assert.equal(presetChoice('',MILEAGE_OPTIONS),'');
  assert.equal(presetChoice(0,MILEAGE_OPTIONS),'0');
  assert.equal(presetChoice(7500,MILEAGE_OPTIONS),'7500');
  assert.equal(presetChoice(45678,MILEAGE_OPTIONS),'__exact');
  assert.equal(presetChoice(33543.27,PRICE_OPTIONS),'__exact');
  assert.equal(presetChoice(30000,PRICE_OPTIONS),'30000');
});

function zipCsv(csv){
  const name=Buffer.from('vehicles.csv'),raw=Buffer.from(csv),compressed=deflateRawSync(raw);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(8,8);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(8,10);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(name.length,28);
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(local.length+name.length+compressed.length,16);
  return Buffer.concat([local,name,compressed,central,name,end]);
}
test('the official zipped-CSV format decompresses and truncated archives fail',()=>{
  const zip=zipCsv(sample);assert.equal(vehicleCsvFromZip(zip),sample);
  assert.throws(()=>vehicleCsvFromZip(zip.subarray(0,40)),/archive/);
});
test('the shipped U.S. catalog has broad coverage, modern EVs, and historical makes',async()=>{
  const shipped=JSON.parse(await readFile(new URL('../public/vehicle-catalog.json',import.meta.url),'utf8'));
  assert.ok(shipped.makeCount>=100&&shipped.modelCount>=1000&&shipped.records>=40000);
  assert.ok(shipped.makes.Tesla['Model 3'].includes(2026));
  assert.ok(shipped.makes.Honda.Civic.includes(2022));
  assert.ok(shipped.makes.Ford&&shipped.makes.Oldsmobile&&shipped.makes.Rivian);
  assert.equal(shipped.years.at(-1),1984);
});
