export const PAGES=Object.freeze({
  home:Object.freeze({path:'/',file:'index.html',title:'FirstStep Finance California — Your next ride. Your best move.',heading:'.hero h1'}),
  compare:Object.freeze({path:'/compare',file:'compare.html',title:'Compare car loans — FirstStep Finance California',heading:'#compare-page-title'}),
  tools:Object.freeze({path:'/payment-tools',file:'payment-tools.html',title:'Payment tools — FirstStep Finance California',heading:'#payment-tools-title'})
});
const aliases=Object.freeze({'/index.html':'/','/compare.html':'/compare','/payment-tools.html':'/payment-tools'});
export function resolvePage(pathname,hash=''){
  let path=pathname==='/'?'/':pathname.replace(/\/+$/,'');path=aliases[path]||path;
  // Preserve links shared before Compare and Payment tools had their own pages.
  if(path==='/'&&['#compare','#payment-tools'].includes(hash)){path=hash==='#compare'?'/compare':'/payment-tools';hash='';}
  const entry=Object.entries(PAGES).find(([,definition])=>definition.path===path);
  return entry?{page:entry[0],...entry[1],hash,href:path+hash}:null;
}
export const pageFile=pathname=>resolvePage(pathname)?.file??null;
