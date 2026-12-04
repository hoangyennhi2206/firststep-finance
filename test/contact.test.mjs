import test from 'node:test';
import assert from 'node:assert/strict';
import {getContactDetails,setupContact} from '../public/contact.mjs';

test('pending inboxes never become customer contact links',()=>{
  assert.equal(getContactDetails({email:'',verified:false}),null);
  assert.equal(getContactDetails({email:'proposed@example.com',verified:false}),null);
  assert.equal(setupContact({doc:{getElementById(){throw new Error('Pending setup must not touch the page');}},settings:{email:'',verified:false}}),false);
});

test('the published contact address matches the mailbox confirmed by the owner',()=>{
  const details=getContactDetails();
  assert.equal(details.email,'firststepfinanceca@gmail.com');
  assert.equal(new URL(details.mailto).pathname,'firststepfinanceca@gmail.com');
});

test('verified contact links use a generic draft and exclude customer financial data',()=>{
  const details=getContactDetails({email:'owner@realmail.com',verified:true,income:945782,loan:756483,address:'PRIVATE STREET'});
  assert.equal(details.email,'owner@realmail.com');
  const draft=new URL(details.mailto);assert.equal(draft.protocol,'mailto:');
  assert.equal(draft.searchParams.get('subject'),'Question about FirstStep Finance');
  assert.ok(!details.mailto.includes('945782'));assert.ok(!details.mailto.includes('PRIVATE'));assert.ok(!details.mailto.includes('756483'));
});

test('email header injection, fake domains and invalid addresses are rejected',()=>{
  for(const email of ['x@example.test','x@localhost','hello@firststepfinance.example','x@a.com?bcc=attacker@a.com','x@a.com\r\nBcc:attacker@a.com','<script>@a.com','a..b@gmail.com','x@-domain.com','x@a..com','x@@a.com'])assert.throws(()=>getContactDetails({email,verified:true}));
});

test('connected contact controls copy only the public business address',async()=>{
  const nodes=Object.fromEntries(['contact-email','contact-email-box','contact-email-address','copy-contact-email','contact-copy-status','contact-availability'].map(id=>[id,{hidden:true,textContent:'',addEventListener(type,handler){this.handler=handler;}}]));
  let copied;
  const connected=setupContact({doc:{getElementById:id=>nodes[id]},clipboard:{writeText:async text=>{copied=text;}},settings:{email:'owner@realmail.com',verified:true}});
  assert.equal(connected,true);assert.equal(nodes['contact-email-box'].hidden,false);assert.equal(nodes['contact-email-address'].textContent,'owner@realmail.com');
  await nodes['copy-contact-email'].handler();assert.equal(copied,'owner@realmail.com');assert.equal(nodes['contact-copy-status'].textContent,'Email address copied.');
});
