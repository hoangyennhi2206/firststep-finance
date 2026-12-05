import {resolvePage} from './page-routes.mjs';

// Keep the existing calculator in memory while switching visible pages. No loan,
// address, or budget data is stored in history or a URL. The separate device-saving
// module stores only the explicitly allowed loan/budget fields in localStorage.
export function setupPageNavigation(){
  let renderedHref=null;
  const currentHref=()=>location.pathname+location.hash;
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  function render({focus=true}={}){
    const route=resolvePage(location.pathname,location.hash);if(!route)return;
    if(currentHref()!==route.href)history.replaceState({firstStepPage:true},'',route.href);
    renderedHref=route.href;
    document.querySelectorAll('main > [data-page]').forEach(section=>section.hidden=section.dataset.page!==route.page);
    document.body.dataset.currentPage=route.page;document.title=route.title;
    document.querySelectorAll('#main-nav a').forEach(link=>{
      const target=new URL(link.href,location.href),selected=target.pathname===route.path&&(!target.hash||target.hash===route.hash);
      if(selected)link.setAttribute('aria-current',route.page==='home'?'location':'page');else link.removeAttribute('aria-current');
    });
    requestAnimationFrame(()=>{
      if(renderedHref!==route.href)return;
      let anchor=null;try{if(route.hash)anchor=document.getElementById(decodeURIComponent(route.hash.slice(1)));}catch{}
      if(anchor?.id==='main-content'){
        if(focus)anchor.focus({preventScroll:true});window.scrollTo({top:0,left:0,behavior:'instant'});return;
      }
      if(anchor&&!anchor.closest('[hidden]')){
        const heading=anchor.matches('h1,h2,h3')?anchor:anchor.querySelector('h1,h2,h3');
        if(focus&&heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
        anchor.scrollIntoView({block:'start',behavior:'instant'});
      }else{
        if(focus){const heading=document.querySelector(route.heading);if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
        window.scrollTo({top:0,left:0,behavior:'instant'});
      }
    });
  }
  function navigate(href){
    const url=new URL(href,location.href);if(url.origin!==location.origin||!resolvePage(url.pathname,url.hash))return false;
    const route=resolvePage(url.pathname,url.hash);
    if(currentHref()!==route.href)history.pushState({firstStepPage:true},'',route.href);
    render();return true;
  }
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest?.('a[href]');if(!link||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
    const url=new URL(link.href,location.href);if(url.origin!==location.origin||!resolvePage(url.pathname,url.hash))return;
    // Skip links use native focus/anchor behavior inside the current document.
    if(link.classList.contains('skip-link'))return;
    event.preventDefault();navigate(url.href);
  });
  window.addEventListener('popstate',()=>render());
  window.addEventListener('hashchange',()=>{if(currentHref()!==renderedHref)render();});
  render({focus:false});
  return {navigate};
}
