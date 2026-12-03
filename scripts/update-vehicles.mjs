import {writeFile,rename} from 'node:fs/promises';
import {buildVehicleCatalog,VEHICLE_SOURCE,vehicleCsvFromZip} from '../lib/vehicle-catalog.mjs';

const response=await fetch(VEHICLE_SOURCE.download,{signal:AbortSignal.timeout(60000),headers:{Accept:'*/*','User-Agent':'FirstStepFinance/5.1 (public vehicle catalog refresh)'}});
if(!response.ok)throw new Error('The vehicle data source is unavailable: '+response.status);
const catalog=buildVehicleCatalog(vehicleCsvFromZip(await response.arrayBuffer()));
if(catalog.makeCount<80||catalog.modelCount<1000||catalog.records<40000||!catalog.makes.Toyota?.Corolla||!catalog.makes.Honda?.Civic)throw new Error('Incomplete vehicle catalog; the existing file was kept.');
const target=new URL('../public/vehicle-catalog.json',import.meta.url),temporary=new URL('../public/vehicle-catalog.json.tmp',import.meta.url);
await writeFile(temporary,JSON.stringify(catalog));await rename(temporary,target);
console.log(`Verified ${catalog.makeCount} makes and ${catalog.modelCount} model families, ${catalog.years.at(-1)}–${catalog.years[0]}, from ${catalog.records} EPA vehicle records.`);
