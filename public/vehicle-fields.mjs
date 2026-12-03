import {searchSelect} from './search-select.mjs';
import {MILEAGE_OPTIONS,PRICE_OPTIONS,makesForYear,modelsForYear,presetChoice} from './vehicle-options.mjs';

export function setupVehicleFields(getCategory){
  const $=id=>document.getElementById(id),make=$('vehicle-make'),model=$('vehicle-model'),year=$('model-year'),name=$('vehicle-name');
  const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const add=(select,value,label)=>{const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);};
  add(year,'','I’m not sure yet');for(let y=new Date().getFullYear()+1;y>=1886;y--)add(year,String(y),String(y));
  for(const [id,choices,label] of [['mileage',MILEAGE_OPTIONS,n=>n.toLocaleString('en-US')+' miles'],['price',PRICE_OPTIONS,money]]){
    const select=$(id+'-choice'),input=$(id);add(select,'',id==='mileage'?'Select mileage':'Select an all-in price');choices.forEach(n=>add(select,String(n),label(n)));add(select,'__exact',id==='mileage'?'Enter exact mileage…':'Enter exact price…');
    select.addEventListener('change',()=>{const exact=select.value==='__exact';if(!exact)input.value=select.value;else if(select.dataset.previous==='')input.value='';$(id+'-exact').hidden=!exact;select.dataset.previous=select.value;input.dispatchEvent(new Event('input',{bubbles:true}));if(exact)input.focus();});
  }
  const makeUI=searchSelect(make,'Search or choose a make'),modelUI=searchSelect(model,'Search or choose a model');
  let catalog=null,failed=false;
  const emit=()=>name.dispatchEvent(new Event('input',{bubbles:true}));
  function options(select,items,placeholder,selected){
    select.replaceChildren();add(select,'',placeholder);items.forEach(label=>add(select,label,label));
    if(selected&&selected!=='__custom'&&!items.includes(selected)&&!catalog)add(select,selected,selected);
    add(select,'__custom','Not listed? Enter my own');select.value=[...select.options].some(o=>o.value===selected)?selected:'';
  }
  function refresh(fields=null,notify=false){
    let selectedMake=fields?.['vehicle-make']??make.value,selectedModel=fields?.['vehicle-model']??model.value;
    if(!selectedMake&&name.value)selectedMake='__custom';
    options(make,makesForYear(catalog,year.value||null),'I’m still shopping',selectedMake);
    options(model,modelsForYear(catalog,make.value,year.value||null),'Choose a model',selectedModel);
    const manual=make.value==='__custom'||model.value==='__custom';
    model.disabled=!make.value||make.value==='__custom';$('vehicle-manual').hidden=!manual;
    if(!manual)name.value=[make.value,model.value].filter(Boolean).join(' ');
    makeUI.sync();modelUI.sync();
    if(catalog){const count=makesForYear(catalog,year.value||null).length;$('vehicle-directory-status').textContent=`${year.value?year.value+' · ':''}${count} makes${year.value?' in this model year':' across all listed years'}. ${make.value&&make.value!=='__custom'?modelsForYear(catalog,make.value,year.value||null).length+' model choices. ':''}Type to search or open the list and scroll.`;}
    else $('vehicle-directory-status').textContent=failed?'The directory is unavailable. Choose “Not listed” to enter your vehicle, or continue without it.':'Loading the U.S. vehicle directory… You can also enter a vehicle manually.';
    if(notify)emit();
  }
  make.addEventListener('change',()=>{model.value='';name.value='';refresh(null,true);});
  model.addEventListener('change',()=>refresh(null,true));
  year.addEventListener('change',()=>{const before=[make.value,model.value].join('|');refresh(null,true);if(before!==[make.value,model.value].join('|'))$('vehicle-directory-status').textContent+=' Choose again: the previous vehicle is not listed for this year.';});
  function sync(fields=null){
    for(const [id,choices] of [['mileage',MILEAGE_OPTIONS],['price',PRICE_OPTIONS]]){const select=$(id+'-choice'),value=presetChoice($(id).value,choices);select.value=value;select.dataset.previous=value;$(id+'-exact').hidden=value!=='__exact';select.disabled=id==='price'&&getCategory()==='refinance';select.required=id==='price'||getCategory()!=='new';}
    refresh(fields);
    $('prep-purchase').hidden=getCategory()==='refinance';$('prep-refinance').hidden=getCategory()!=='refinance';
  }
  sync();
  fetch('/vehicle-catalog.json').then(r=>{if(!r.ok)throw new Error('Catalog unavailable');return r.json();}).then(data=>{
    if(data.schemaVersion!==1||!data.makes||!data.years?.length)throw new Error('Invalid catalog');catalog=data;refresh();
    $('vehicle-catalog-date').textContent=`${data.makeCount} makes · ${data.modelCount.toLocaleString('en-US')} model families · ${data.years.at(-1)}–${data.years[0]}. Checked ${new Date(data.checkedAt).toLocaleDateString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric'})}.`;
  }).catch(()=>{failed=true;refresh();});
  return {sync,close:()=>{makeUI.close();modelUI.close();}};
}
