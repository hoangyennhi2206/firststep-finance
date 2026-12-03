export const MILEAGE_OPTIONS=Object.freeze([...new Set([0,100,500,1000,2500,5000,7500,...Array.from({length:60},(_,i)=>(i+1)*5000)])].sort((a,b)=>a-b));
export const PRICE_OPTIONS=Object.freeze([...Array.from({length:9},(_,i)=>(i+1)*500),...Array.from({length:146},(_,i)=>5000+i*1000),...Array.from({length:17},(_,i)=>200000+i*50000)]);
export function makesForYear(catalog,year=null){return Object.entries(catalog?.makes||{}).filter(([,models])=>!year||Object.values(models).some(years=>years.includes(Number(year)))).map(([make])=>make).sort((a,b)=>a.localeCompare(b));}
export function modelsForYear(catalog,make,year=null){return Object.entries(catalog?.makes?.[make]||{}).filter(([,years])=>!year||years.includes(Number(year))).map(([model])=>model).sort((a,b)=>a.localeCompare(b));}
export function presetChoice(value,choices){return value==null||value===''?'':choices.includes(Number(value))?String(Number(value)):'__exact';}
