/* Contextual combat choices. Each confirmation submits one real legal action. */
window.KGameCombatSelection=hooks=>{
  const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text)n.textContent=text;return n;};
  const root=el('section','combat-choice');root.id='combat-choice';root.hidden=true;root.setAttribute('aria-label','交锋中选牌');hooks.shell.append(root);
  let stamp='',chosen=-1,model=null,working=false;
  const routes={DiscardToHand:['弃牌堆','手牌','取回手牌'],PotionDiscardToHand:['弃牌堆','手牌','取回手牌'],DrawPileToHand:['抽牌堆','手牌','取入手牌'],DiscardToDrawPileTop:['弃牌堆','抽牌堆顶','确认置顶'],HandToDrawPileTop:['手牌','抽牌堆顶','确认置顶'],ExhaustFromHand:['手牌','消耗','确认消耗'],ExhaustFromHandRepeated:['手牌','消耗','确认消耗'],DiscardFromHand:['手牌','弃牌堆','确认弃牌'],DiscardAnyThenDraw:['手牌','弃牌堆','确认弃牌'],GeneratedCardToHand:['候选招式','手牌','收入手牌'],DualWield:['手牌','复制','确认复制'],PotionFreeInHand:['手牌','本场免费','确认选择'],TransformHandToMinionStrike:['手牌','垫步扑击','确认变化'],TransformDrawToMinionDiveBomb:['抽牌堆','垫步猛扑','确认变化'],TransformHandToMinionSacrifice:['手牌','垫步格架','确认变化']};
  async function submit(action,button){
    if(working||hooks.busy())return;
    const s=model.combat.selection,revision=model.revision,toHand=['DiscardToHand','PotionDiscardToHand','DrawPileToHand','GeneratedCardToHand'].includes(s.kind);
    let ghost;
    if(button&&toHand&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      const c=button.querySelector('canvas'),b=c.getBoundingClientRect();ghost=el('canvas','combat-choice-flight');ghost.width=c.width;ghost.height=c.height;ghost.getContext('2d').drawImage(c,0,0);Object.assign(ghost.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px'});document.body.append(ghost);
    }
    working=true;root.inert=true;
    try{await hooks.act(action);if(ghost&&hooks.view()?.revision>revision){const a=ghost.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${innerWidth*.54-parseFloat(ghost.style.left)}px,${innerHeight*.88-parseFloat(ghost.style.top)}px) scale(.45)`,opacity:0}],{duration:320,easing:'cubic-bezier(.2,.65,.3,1)'});await a.finished.catch(()=>{});}}
    finally{ghost?.remove();working=false;root.inert=false;}
  }
  function show(v,terms={}){
    const s=v?.combat?.selection;model=v;
    if(v?.phase!=='Combat'||!s){root.hidden=true;stamp='';return;}
    const key=JSON.stringify([v.revision,s]);if(stamp===key)return;stamp=key;chosen=-1;root.style.setProperty('--choice-count',String(Math.max(1,s.cards.length)));root.replaceChildren();root.hidden=false;
    const words=terms?.[s.kind]||{},route=routes[s.kind],head=el('header'),identity=el('div'),source=hooks.source(s.source),fill=t=>String(t||'').replaceAll('{amount}',s.amount).replaceAll('{source}',source);
    identity.append(el('small','combat-choice-source',source?'正在使出 · '+source:'交锋中选牌'),el('h2',null,route?route[0]+' → '+route[1]:words.title||'选择招式'));
    const remaining=['DiscardToHand','ExhaustFromHandRepeated','DiscardFromHandRepeated','RetainForNextTurn','TransformDrawToMinionDiveBomb'].includes(s.kind)&&s.amount>0;
    const count=el('strong','combat-choice-count',remaining?(s.skippable?'还可选 ':'还需选 ')+s.amount+' 张':'选择一式');head.append(identity,count);
    const lead=el('p','combat-choice-lead',s.kind==='DiscardToHand'?'':fill(words.lead));
    const grid=el('div','combat-choice-cards'),footer=el('footer'),confirm=el('button','combat-choice-confirm',words.confirm||route?.[2]||'确认选择');confirm.type='button';confirm.disabled=true;
    const cards=s.cards.map((c,i)=>{const b=hooks.card(c,grid,()=>{chosen=i;cards.forEach((x,j)=>{x.classList.toggle('is-chosen',j===i);x.setAttribute('aria-pressed',String(j===i));});confirm.disabled=false;});b.dataset.combatChoice=String(i);b.setAttribute('aria-label',hooks.name(c));b.setAttribute('aria-pressed','false');b.disabled=!v.actions.includes(i);let hold,start,held=false;const stop=()=>clearTimeout(hold);b.addEventListener('pointerdown',e=>{held=false;start={x:e.clientX,y:e.clientY};if(e.pointerType==='touch')hold=setTimeout(()=>{held=true;hooks.details(c);},550);});b.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12)stop();});for(const type of ['pointerup','pointercancel','pointerleave'])b.addEventListener(type,stop);b.addEventListener('click',e=>{if(held){held=false;e.preventDefault();e.stopImmediatePropagation();}},true);b.addEventListener('contextmenu',e=>{e.preventDefault();stop();hooks.details(c);});return b;});
    // Draw-pile choices are laid out like the pile reader, not in draw order; each card still answers with its own index,
    // and copies of one card are ordered by a fixed scramble of that index, so the first copy shown says nothing about the top of the pile.
    if(['DrawPileToHand','TransformDrawToMinionDiveBomb','TransformDrawPileToSoul','ExhaustFromDrawPile'].includes(s.kind)){const key=i=>JSON.stringify([s.cards[i].key,s.cards[i].upgraded,s.cards[i].enchantment]),mix=i=>Math.imul(i+1,0x9E3779B1)>>>0;[...cards.keys()].sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:mix(a)-mix(b)).forEach(i=>grid.append(cards[i]));}
    confirm.onclick=()=>{if(chosen>=0)submit(chosen,cards[chosen]);};
    footer.append(el('span','combat-choice-hint','点选一式，再确认'),confirm);
    if(s.skippable&&v.actions.includes(s.cards.length)){const done=el('button','combat-choice-done',words.skipLabel||'不再选择');done.type='button';done.onclick=()=>submit(s.cards.length);footer.append(done);}
    root.append(head);if(lead.textContent)root.append(lead);root.append(grid,footer);
  }
  return {show,update(v){if(v?.phase!=='Combat'||!v.combat?.selection){root.hidden=true;stamp='';return;}root.hidden=hooks.reading();},debug:()=>({active:!root.hidden,chosen,working})};
};

 



G.render.combatTools=(()=>{
  const A=G.render.assets,root='assets/ui/hud-20261128/',plaque='assets/ui/belt-20261128/relic-tile.png';
  const paths={status:root+'status.png',relic:root+'relics.png'};
  [...Object.values(paths),plaque].forEach(p=>A.getImageEntry(p));
  const loaded=p=>{if(!p)return false;const e=A.getImageEntry(p);return !!(e?.loaded&&!e.failed);};
  const ready=kind=>loaded(paths[kind]);
  function icon(ctx,kind,b){
    if(!ready(kind))return false;
    const img=A.getImageEntry(paths[kind]).image,s=Math.min(b.width/img.width,b.height/img.height);
    ctx.drawImage(img,b.x+(b.width-img.width*s)/2,b.y+(b.height-img.height*s)/2,img.width*s,img.height*s);return true;
  }
  function paint(ctx,b,kind){
    const hover=G.render.woodcut.hovered(b),size=Math.min(window.KGAME_MOBILE?58:42,b.width-10,b.height-30),x=b.x+b.width/2,y=b.y+size/2+4;
    if(ready(kind)&&loaded(plaque)){
      const big=size+8;ctx.save();if(hover)ctx.filter='brightness(1.2)';
      ctx.drawImage(A.getImageEntry(plaque).image,x-big/2,y-big/2,big,big);
      icon(ctx,kind,{x:x-big*.38,y:y-big*.38,width:big*.76,height:big*.76});ctx.restore();
    }else{
      ctx.save();ctx.translate(x,y);ctx.fillStyle=hover?'#4b3d2d':'#20231fee';ctx.strokeStyle=hover?'#e3c391':'#a48c65';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(-size/2,-size/2,size,size,5);ctx.fill();ctx.stroke();ctx.strokeStyle='#e3d3b4';ctx.lineWidth=2.3;ctx.lineCap='round';ctx.lineJoin='round';
      if(kind==='status'){ctx.beginPath();ctx.moveTo(-15,-16);ctx.lineTo(13,12);ctx.moveTo(-9,-18);ctx.lineTo(-17,-10);ctx.moveTo(15,-16);ctx.lineTo(-13,12);ctx.moveTo(9,-18);ctx.lineTo(17,-10);ctx.moveTo(-18,8);ctx.lineTo(-8,18);ctx.moveTo(8,18);ctx.lineTo(18,8);ctx.stroke();}
      else G.render.journeyMaterials.resourceIcon(ctx,'relic',0,-1,'#e3d3b4');
      ctx.restore();
    }
    ctx.save();ctx.fillStyle=hover?'#f1dfbc':'#c9b895';ctx.textAlign='center';ctx.font=`${window.KGAME_MOBILE?21:15}px "KGame Song",SimSun,serif`;ctx.fillText(kind==='status'?'战况':'旧物',x,y+size/2+(window.KGAME_MOBILE?29:23));ctx.restore();
  }
  return {paint,icon,ready,paths};
})();
