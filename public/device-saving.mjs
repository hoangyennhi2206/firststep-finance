import {createDeviceStore,DEVICE_STATE_KEY,DEVICE_PREFERENCE_KEY} from './device-state.mjs';

export function setupDeviceSaving({capture,restore,reset}){
 const $=id=>document.getElementById(id);let storage=null;try{storage=window.localStorage;}catch{}
 const store=createDeviceStore(storage);let timer=null,pending=false,notice=null;
 function render(){
  const s=store.status();$('device-save-enabled').checked=s.enabled;$('device-save-enabled').disabled=!s.available;
  $('device-save-status').textContent=notice||s.error||(!s.enabled?'Saving is off. Numbers stay in this tab only.':s.savedAt?'Saved on this browser · '+new Date(s.savedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'. Street addresses aren’t saved.':'Loan and budget numbers save only in this browser. Street addresses aren’t saved.');
 }
 function cancel(){clearTimeout(timer);timer=null;pending=false;}
 function flush(){if(!pending)return;cancel();notice=null;try{store.save(capture());}catch{notice='These numbers could not be saved. Keep this tab open or download your comparison.';}render();}
 function schedule(){if(!store.status().enabled||!store.status().available)return;pending=true;clearTimeout(timer);timer=setTimeout(flush,180);}
 const saved=store.load();if(saved){try{restore(saved);}catch{notice='Some saved numbers could not be restored. Check your entries and compare again.';}}
 $('device-save-enabled').addEventListener('change',()=>{cancel();notice=null;if(store.setEnabled($('device-save-enabled').checked)&&store.status().enabled){pending=true;flush();}render();});
 $('clear-device-numbers').addEventListener('click',()=>{$('device-clear-dialog').showModal();$('device-clear-cancel').focus();});
 $('device-clear-cancel').addEventListener('click',()=>$('device-clear-dialog').close());
 $('device-clear-confirm').addEventListener('click',()=>{cancel();if(store.clear()){reset();notice='Saved numbers cleared from this browser.';$('device-clear-dialog').close();$('clear-device-numbers').focus();}render();});
 for(const event of ['input','change','submit'])document.addEventListener(event,e=>{if(e.target.closest('#buyer-form,#budget-form,#payment-tools'))queueMicrotask(schedule);});
 document.addEventListener('click',e=>{if(e.target.closest('#buyer-form button,#payment-tools button,[data-category],[data-step]'))queueMicrotask(schedule);});
 window.addEventListener('pagehide',flush);
 window.addEventListener('storage',event=>{
  if(event.key===DEVICE_PREFERENCE_KEY){cancel();store.reloadPreference();notice=null;render();}
  if(event.key===DEVICE_STATE_KEY&&event.newValue===null){cancel();if(store.status().enabled)reset();notice='Saved numbers were cleared in another tab.';render();}
  else if(event.key===DEVICE_STATE_KEY){notice='Numbers were saved in another tab. Refresh to load that saved copy.';render();}
 });
 render();return {schedule,flush};
}
