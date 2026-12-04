import {CONTACT_SETTINGS} from './contact-settings.mjs';

export function getContactDetails(settings=CONTACT_SETTINGS){
  if(settings?.verified!==true)return null;
  const email=String(settings.email||'').trim();
  const parts=email.split('@');
  if(email.length>254||parts.length!==2||parts[0].length>64||!/^[-A-Za-z0-9_+.]+$/.test(parts[0])||parts[0].startsWith('.')||parts[0].endsWith('.')||parts[0].includes('..'))throw new Error('Enter a valid contact email address.');
  const domain=parts[1].toLowerCase(),labels=domain.split('.');
  if(labels.length<2||labels.some(label=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/.test(label))||['example','invalid','test','localhost'].includes(labels.at(-1)))throw new Error('Use a real email domain.');
  const address=parts[0]+'@'+domain;
  const subject='Question about FirstStep Finance';
  const body='Hello FirstStep Finance,\n\nI have a question about comparing car loans.\n\n';
  return {email:address,mailto:'mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)};
}

export function setupContact({doc=document,clipboard=globalThis.navigator?.clipboard,settings=CONTACT_SETTINGS}={}){
  let details;try{details=getContactDetails(settings);}catch{return false;}
  if(!details)return false;
  const link=doc.getElementById('contact-email'),box=doc.getElementById('contact-email-box'),address=doc.getElementById('contact-email-address'),copy=doc.getElementById('copy-contact-email'),status=doc.getElementById('contact-copy-status');
  if(!link||!box||!address||!copy||!status)return false;
  link.href=details.mailto;address.textContent=details.email;box.hidden=false;
  const note=doc.getElementById('contact-availability');
  if(note)note.textContent='Opens your email app. Your comparison and budget are not attached automatically.';
  copy.addEventListener('click',async()=>{
    try{if(!clipboard?.writeText)throw new Error('Clipboard unavailable');await clipboard.writeText(details.email);status.textContent='Email address copied.';}
    catch{status.textContent='Select the email address above and copy it, then paste it into your email app.';}
  });
  return true;
}
