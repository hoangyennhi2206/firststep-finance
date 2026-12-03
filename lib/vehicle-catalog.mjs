import {inflateRawSync} from 'node:zlib';

export const VEHICLE_SOURCE = {
  name: 'FuelEconomy.gov · U.S. EPA vehicle data',
  url: 'https://www.fueleconomy.gov/feg/download.shtml',
  download: 'https://www.fueleconomy.gov/feg/epadata/vehicles.csv.zip'
};

export function vehicleCsvFromZip(bytes){
  const data=Buffer.from(bytes);let end=-1;
  for(let i=data.length-22;i>=Math.max(0,data.length-65557);i--)if(data.readUInt32LE(i)===0x06054b50){end=i;break;}
  if(end<0)throw new Error('Invalid vehicle data archive.');
  let cursor=data.readUInt32LE(end+16);const count=data.readUInt16LE(end+10);
  for(let i=0;i<count;i++){
    if(data.readUInt32LE(cursor)!==0x02014b50)throw new Error('Invalid archive directory.');
    const method=data.readUInt16LE(cursor+10),size=data.readUInt32LE(cursor+20),expanded=data.readUInt32LE(cursor+24),nameLength=data.readUInt16LE(cursor+28),extraLength=data.readUInt16LE(cursor+30),commentLength=data.readUInt16LE(cursor+32),offset=data.readUInt32LE(cursor+42);
    const name=data.toString('utf8',cursor+46,cursor+46+nameLength);cursor+=46+nameLength+extraLength+commentLength;
    if(!/(^|\/)vehicles\.csv$/i.test(name))continue;
    if(expanded>100000000||!expanded||data.readUInt32LE(offset)!==0x04034b50)throw new Error('Unsupported vehicle archive.');
    const start=offset+30+data.readUInt16LE(offset+26)+data.readUInt16LE(offset+28),compressed=data.subarray(start,start+size);
    const csv=method===0?compressed:method===8?inflateRawSync(compressed,{maxOutputLength:100000000}):null;
    if(!csv||csv.length!==expanded)throw new Error('Incomplete vehicle archive.');
    return csv.toString('utf8');
  }
  throw new Error('Vehicle CSV is missing from the archive.');
}

// A record can contain commas, escaped quotes, or newlines inside a quoted field.
export function* csvRecords(text) {
  let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(char==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(char===','&&!quoted){row.push(field);field='';}
    else if((char==='\n'||char==='\r')&&!quoted){
      if(char==='\r'&&text[i+1]==='\n')i++;
      row.push(field);if(row.some(Boolean))yield row;row=[];field='';
    }else field+=char;
  }
  if(quoted)throw new Error('Incomplete quoted CSV record.');
  if(field||row.length){row.push(field);yield row;}
}

export function buildVehicleCatalog(csv,checkedAt=new Date().toISOString()){
  const rows=csvRecords(csv),header=rows.next().value;
  if(!header)throw new Error('Empty vehicle source.');
  const columns=Object.fromEntries(header.map((name,i)=>[name.replace(/^\uFEFF/,'').trim().toLowerCase(),i]));
  if(['year','make','model'].some(name=>columns[name]===undefined))throw new Error('Vehicle source columns changed.');
  const grouped=new Map();let records=0;
  for(const row of rows){
    const year=Number(row[columns.year]),make=row[columns.make]?.trim();
    // Base models avoid separate engine/drive variants when EPA supplies a family name.
    const model=(row[columns.basemodel]?.trim()||row[columns.model]?.trim());
    if(!Number.isInteger(year)||year<1984||year>new Date(checkedAt).getUTCFullYear()+1||!make||!model)throw new Error('Invalid vehicle source record.');
    if(!grouped.has(make))grouped.set(make,new Map());
    const models=grouped.get(make);if(!models.has(model))models.set(model,new Set());models.get(model).add(year);records++;
  }
  const makes={};const allYears=new Set();let modelCount=0;
  for(const [make,models] of [...grouped].sort(([a],[b])=>a.localeCompare(b))){
    makes[make]={};
    for(const [model,years] of [...models].sort(([a],[b])=>a.localeCompare(b))){makes[make][model]=[...years].sort((a,b)=>b-a);years.forEach(y=>allYears.add(y));modelCount++;}
  }
  return {schemaVersion:1,source:VEHICLE_SOURCE,checkedAt,records,makeCount:grouped.size,modelCount,years:[...allYears].sort((a,b)=>b-a),makes};
}
