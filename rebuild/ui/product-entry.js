/* Reading affordance only. Scrolling never commits a game action. */
(() => {
  'use strict';
  if(!window.KGAME_PRODUCT_MODE)return;
  const entry=document.querySelector('#entry-ui');
  let body=null,hint=null;
  const resize=window.ResizeObserver?new ResizeObserver(refresh):null;
  function refresh(){
    if(!body||!hint)return;
    hint.hidden=body.scrollHeight<=body.clientHeight+2||body.scrollTop+body.clientHeight>=body.scrollHeight-2;
  }
  function bind(){
    const next=entry.matches('.cinematic-passage')?entry.querySelector('.cinematic-story-body'):null;
    if(next===body){refresh();return;}
    if(body){body.removeEventListener('scroll',refresh);resize?.unobserve(body);}
    hint?.remove();body=next;hint=null;
    if(!body)return;
    const height=body.style.height;
    body.style.height='calc('+height+' - 18px)';
    hint=document.createElement('span');hint.className='product-prose-hint';
    hint.textContent='向下阅读 ↓';hint.setAttribute('aria-hidden','true');
    Object.assign(hint.style,{left:body.style.left,top:'calc('+body.style.top+' + '+height+' - 16px)',width:body.style.width});
    entry.append(hint);body.addEventListener('scroll',refresh,{passive:true});resize?.observe(body);refresh();
  }
  new MutationObserver(bind).observe(entry,{childList:true,subtree:true});
  window.addEventListener('resize',refresh);
  document.fonts.ready.then(bind);
})();
