// Enhances a native select without changing its value or change-event contract.
export function searchSelect(select,placeholder){
  const host=document.createElement('div');host.className='search-select';
  const input=document.createElement('input');input.type='text';input.id=select.id+'-search';input.placeholder=placeholder;input.autocomplete='off';input.dataset.uiOnly='';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',select.id+'-list');input.setAttribute('spellcheck','false');
  const toggle=document.createElement('button');toggle.type='button';toggle.className='search-toggle';toggle.tabIndex=-1;toggle.setAttribute('aria-label','Show '+placeholder.toLowerCase());toggle.textContent='⌄';
  const popup=document.createElement('div');popup.className='search-popup';popup.hidden=true;
  const status=document.createElement('div');status.className='search-count';status.setAttribute('role','status');
  const list=document.createElement('div');list.id=select.id+'-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',placeholder);
  const hint=document.createElement('div');hint.className='search-hint';hint.textContent='Type to search · ↑ ↓ to browse · Enter to select';
  popup.append(status,list,hint);host.append(input,toggle,popup);select.after(host);select.hidden=true;select.tabIndex=-1;
  const label=document.querySelector(`label[for="${select.id}"]`);if(label)label.htmlFor=input.id;
  let matches=[],active=-1;
  const labelForValue=()=>select.selectedOptions[0]?.textContent||'';
  function close(){popup.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.value=select.value?labelForValue():'';active=-1;}
  function activate(index){active=index;[...list.children].forEach((option,i)=>option.classList.toggle('active',i===index));if(index>=0){input.setAttribute('aria-activedescendant',list.children[index].id);list.children[index].scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');}
  function commit(index){const option=matches[index];if(!option)return;select.value=option.value;close();select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));input.focus({preventScroll:true});}
  function render(query=''){
    const needle=query.trim().toLocaleLowerCase();matches=[...select.options].filter(o=>!o.disabled&&(!needle||o.textContent.toLocaleLowerCase().includes(needle)||o.value==='__custom'));active=-1;list.replaceChildren();
    status.textContent=needle?`${matches.filter(o=>o.value!=='__custom').length} matching choices`:`${[...select.options].filter(o=>o.value&&o.value!=='__custom').length} choices · scroll to explore`;
    matches.forEach((option,i)=>{const row=document.createElement('div');row.id=select.id+'-option-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected',String(option.value===select.value));row.textContent=option.textContent;if(option.value==='__custom')row.className='custom-choice';row.addEventListener('pointerdown',e=>e.preventDefault());row.addEventListener('click',()=>commit(i));list.append(row);});
    if(!matches.length){const empty=document.createElement('p');empty.textContent='No matches. Try a shorter name.';empty.className='search-empty';list.append(empty);}
    input.removeAttribute('aria-activedescendant');
  }
  function position(){const rect=input.getBoundingClientRect(),below=innerHeight-rect.bottom-12,above=rect.top-90;const upward=below<300&&above>below;popup.classList.toggle('open-up',upward);list.style.maxHeight=Math.max(85,Math.min(226,(upward?above:below)-70))+'px';}
  function open(){if(input.disabled)return;popup.hidden=false;input.setAttribute('aria-expanded','true');render();position();activate(Math.max(0,matches.findIndex(o=>o.value===select.value)));}
  input.addEventListener('focus',()=>{open();input.select();});input.addEventListener('click',()=>{if(popup.hidden)open();else position();});
  input.addEventListener('input',e=>{e.stopPropagation();if(popup.hidden)open();render(input.value);position();const exact=matches.findIndex(o=>o.textContent.toLowerCase()===input.value.trim().toLowerCase());activate(exact>=0?exact:matches.length?0:-1);});
  input.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(popup.hidden)open();activate(Math.max(0,Math.min(matches.length-1,active+(e.key==='ArrowDown'?1:-1))));}
    else if(e.key==='Enter'){e.preventDefault();if(popup.hidden)open();else{const exact=matches.findIndex(o=>o.textContent.toLowerCase()===input.value.trim().toLowerCase());if(active>=0)commit(active);else if(exact>=0)commit(exact);else if(matches.length===1)commit(0);}}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
    else if(e.key==='Tab'){const exact=matches.findIndex(o=>o.textContent.toLowerCase()===input.value.trim().toLowerCase());if(!popup.hidden&&exact>=0)commit(exact);else close();}
  });
  input.addEventListener('blur',close);toggle.addEventListener('pointerdown',e=>e.preventDefault());toggle.addEventListener('click',()=>{if(popup.hidden){input.focus();open();}else close();});
  document.addEventListener('pointerdown',event=>{if(!host.contains(event.target))close();});
  window.addEventListener('resize',()=>{if(!popup.hidden)position();});
  function sync(){close();input.disabled=select.disabled;toggle.disabled=select.disabled;input.setAttribute('aria-disabled',String(select.disabled));}
  return {sync,close,input};
}
