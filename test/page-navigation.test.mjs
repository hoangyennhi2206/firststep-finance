import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {resolvePage,pageFile,PAGES} from '../public/page-routes.mjs';
test('Compare loans and Payment tools have independent direct-visit routes',()=>{
 assert.equal(resolvePage('/compare').page,'compare');assert.equal(pageFile('/compare'),'compare.html');assert.equal(resolvePage('/payment-tools').page,'tools');assert.equal(pageFile('/payment-tools'),'payment-tools.html');
 assert.equal(resolvePage('/').page,'home');assert.equal(resolvePage('/','#learn').page,'home');assert.equal(resolvePage('/','#contact').page,'home');
});
test('existing shared links and normal filename/trailing-slash forms resolve without losing their destination',()=>{
 for(const [path,hash,expected] of [['/','#compare','/compare'],['/','#payment-tools','/payment-tools'],['/compare/','','/compare'],['/payment-tools/','','/payment-tools'],['/compare.html','','/compare'],['/payment-tools.html','','/payment-tools'],['/index.html','#contact','/#contact']])assert.equal(resolvePage(path,hash).href,expected);
});
test('unknown paths remain unknown instead of serving a misleading calculator page',()=>{
 for(const path of ['/does-not-exist','/compare/anything','/api/unknown','/payment-tools/extra','/../private']){assert.equal(resolvePage(path),null);assert.equal(pageFile(path),null);}
});
test('generated documents expose only their own page, with matching title and working navigation destinations',async()=>{
 for(const [key,definition] of Object.entries(PAGES)){
  const html=await readFile(new URL('../public/'+definition.file,import.meta.url),'utf8');
  assert.ok(html.includes('<title>'+definition.title+'</title>'));assert.ok(html.includes('<body data-current-page="'+key+'">'));
  const sections=[...html.matchAll(/<section\b[^>]*\bdata-page="(home|compare|tools)"[^>]*>/g)];assert.deepEqual([...new Set(sections.map(m=>m[1]))].sort(),['compare','home','tools']);
  for(const [tag,owner] of sections)assert.equal(/\shidden(?:\s|>)/.test(tag),owner!==key);
  assert.ok(html.includes('href="/compare"'));assert.ok(html.includes('href="/payment-tools"'));assert.ok(html.includes('href="/#learn"'));assert.ok(html.includes('href="/#contact"'));
  assert.ok(!html.includes('href="#compare"'));assert.ok(!html.includes('href="#payment-tools"'));assert.ok(!html.includes('<!-- PLANNING_TOOLS -->'));
 }
});
