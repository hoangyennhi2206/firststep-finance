export function createAddressAutofill({countyInput,smogInput,statusElements,reapplyButton,detailsElement}){
 let state={context:null,autoCounty:null,autoSmog:null,manualCounty:false,manualSmog:false};
 function render(){
  const c=state.context;
  const text=!c?'Look up your registration address above to fill county and smog area. You can also choose both manually.':
   `Address suggestion: ${c.county} County · ZIP ${c.zip}. ${c.smog.area==='unknown'?'Smog area needs checking.':c.smog.area==='yes'?'Biennial smog area.':c.smog.addressExempt?'Catalina address exception.':'Suggested non-biennial area.'} ${state.manualCounty||state.manualSmog?'Your manual choices are kept. ':''}Review the county and smog fields before calculating.`;
  statusElements.forEach(el=>el.textContent=text);
  if(detailsElement)detailsElement.textContent=c?c.smog.reason+(c.smog.referenceRevisedOn?' The partial ZIP list is dated November 2011; this is a suggestion, not a current DMV record check.':' This is area guidance, not a vehicle-specific smog determination.'):'The county comes from your selected CDTFA address match. Smog guidance uses that county and matched ZIP with published DMV lists. No address is sent to a second provider.';
  reapplyButton.hidden=!c||!(state.manualCounty||state.manualSmog);
 }
 function clear({resetManual=false}={}){
  if(resetManual){countyInput.value='';smogInput.value='unknown';state.manualCounty=false;state.manualSmog=false;}
  if(state.autoCounty!==null&&!state.manualCounty&&countyInput.value===state.autoCounty)countyInput.value='';
  if(state.autoSmog!==null&&!state.manualSmog&&smogInput.value===state.autoSmog)smogInput.value='unknown';
  state.context=null;state.autoCounty=null;state.autoSmog=null;render();
 }
 function apply(context,{force=false}={}){
  if(!context){clear();return;}
  if(force){state.manualCounty=false;state.manualSmog=false;}
  state.context=context;
  if(!state.manualCounty){countyInput.value=context.county;state.autoCounty=context.county;}
  if(!state.manualSmog){const area=countyInput.value===context.county?context.smog.area:'unknown';smogInput.value=area;state.autoSmog=area;}
  render();
 }
 function manual(field){
  if(field==='county'){state.manualCounty=true;state.autoCounty=null;if(!state.manualSmog&&state.context){smogInput.value=countyInput.value===state.context.county?state.context.smog.area:'unknown';state.autoSmog=smogInput.value;}}
  else{state.manualSmog=true;state.autoSmog=null;}
  render();
 }
 function matchingContext(){const c=state.context;return c&&countyInput.value===c.county&&smogInput.value===c.smog.area?c:null;}
 function capture(){return structuredClone(state);}
 function restore(saved){state=saved?structuredClone(saved):{context:null,autoCounty:null,autoSmog:null,manualCounty:false,manualSmog:false};render();}
 render();return {apply,clear,manual,matchingContext,capture,restore};
}
