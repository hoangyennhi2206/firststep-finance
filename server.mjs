import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRateService } from './lib/rate-feed.mjs';
import {createCaDirectService,lookupCaAddress} from './lib/ca-services.mjs';
import {fetchSavedNavy,fetchSavedGolden} from './lib/rate-backup.mjs';
import {createCreditService} from './lib/credit-service.mjs';
import {pageFile} from './public/page-routes.mjs';
import {createTierService} from './lib/lender-tier-feed.mjs';
import {createBankService} from './lib/bank-rate-feed.mjs';
import {fetchSavedBank} from './lib/rate-backup.mjs';
import {fetchSavedTier} from './lib/rate-backup.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const rates=createRateService({cacheFile:path.join(root,'current-auto-rates.json'),fetchFallback:fetchSavedNavy});
const caDirect=createCaDirectService({cacheFile:path.join(root,'ca-lender-reference.json'),fetchFallback:fetchSavedGolden});
const credit=createCreditService({directory:new URL('./public/',import.meta.url)});
const tierRates=createTierService({cacheFile:path.join(root,'lender-tier-rates.json'),fetchFallback:fetchSavedTier});
const bankRates=createBankService({cacheFile:path.join(root,'bank-auto-rates.json'),fetchFallback:fetchSavedBank});
let taxWindowStarted=Date.now(),taxRequests=0,taxPending=0;
rates.refresh();
caDirect.refresh();
credit.refresh();
tierRates.refresh();
bankRates.refresh();
setInterval(()=>{rates.refresh();caDirect.refresh();credit.refresh();tierRates.refresh();bankRates.refresh();},15*60*1000).unref();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if(pathname==='/api/bank-auto-rates'){
      if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(await bankRates.get()));return;
    }
    if(pathname==='/api/lender-tier-rates'){
      if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(await tierRates.get()));return;
    }
    if(pathname==='/api/credit-rates'){
      if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(await credit.get()));return;
    }
    if(pathname==='/api/ca-lender-reference'){
      if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(await caDirect.get()));return;
    }
    if(pathname==='/api/ca-tax-address'){
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
      if(req.method!=='POST'){res.writeHead(405,{'Allow':'POST'}).end(JSON.stringify({error:'Use POST for address lookup.'}));return;}
      if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host){res.writeHead(403).end(JSON.stringify({error:'Use the form on this website.'}));return;}
      if(!String(req.headers['content-type']||'').startsWith('application/json')){res.writeHead(415).end(JSON.stringify({error:'JSON is required.'}));return;}
      if(Date.now()-taxWindowStarted>=60000){taxWindowStarted=Date.now();taxRequests=0;}
      if(taxRequests>=60||taxPending>=6){res.writeHead(429,{'Retry-After':'60'}).end(JSON.stringify({error:'Address lookup is busy. Try again in a minute, or use the official CDTFA lookup.'}));return;}
      taxRequests++;taxPending++;
      let body='';try{for await(const chunk of req){body+=chunk;if(body.length>4096)throw new Error('Address request too large.');}const result=await lookupCaAddress(JSON.parse(body));res.writeHead(200).end(JSON.stringify(result));}
      catch(e){res.writeHead(400).end(JSON.stringify({error:e instanceof SyntaxError?'Invalid address request.':e.message}));}finally{taxPending--;}return;
    }
    if(pathname==='/api/auto-rates') {
      if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'}).end();return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(await rates.get()));return;
    }
    const page=pageFile(pathname);
    const file = path.resolve(root, '.' + (page?'/'+page:pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(Number(process.env.PORT || 4173), process.env.HOST||'127.0.0.1', () => console.log('FirstStep Finance is ready at http://127.0.0.1:'+(process.env.PORT||4173)));
