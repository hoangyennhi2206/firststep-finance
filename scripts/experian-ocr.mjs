// Use the same pinned engine and English model in local and cloud verification.
import {createRequire} from 'node:module';import {readFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {tmpdir} from 'node:os';import path from 'node:path';
const require=process.env.EXPERIAN_OCR_MODULE?createRequire(process.env.EXPERIAN_OCR_MODULE):createRequire(import.meta.url);
const pkg=require('tesseract.js/package.json'),core=require('tesseract.js-core/package.json');
if(pkg.version!=='7.0.0'||core.version!=='7.0.0')throw Error('Unexpected chart-reader version.');
const {createWorker}=require('tesseract.js'),cachePath=path.join(tmpdir(),'firststep-ocr-data');await mkdir(cachePath,{recursive:true});
const worker=await createWorker('eng',1,{cachePath});
try{
 const model=await readFile(path.join(cachePath,'eng.traineddata'));
 if(createHash('sha256').update(model).digest('hex')!=='5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747')throw Error('English recognition model changed; review required.');
 if(process.argv.includes('--prepare'))console.log('Pinned chart reader and English model ready.');
 else{
  const mode=process.argv[process.argv.indexOf('--psm')+1];if(!['6','11'].includes(mode))throw Error('Unsupported recognition mode.');
  await worker.setParameters({tessedit_pageseg_mode:mode});const r=await worker.recognize(process.argv[2],{},{text:true,tsv:true});
  process.stdout.write('level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n'+r.data.tsv);
 }
}finally{await worker.terminate();}
