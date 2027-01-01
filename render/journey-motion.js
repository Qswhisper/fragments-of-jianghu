/* Transient choreography for the full journey. No animation state enters a save. */
(function () {
  'use strict';
  const canvas=document.getElementById('game-canvas'),shell=document.getElementById('game-shell');
  const values=new Map(),surfaceEntries=new Map(),flights=[],notices=[],resourceChanges=new Map();let surfaceDepth=0;
  let state=null,key='',age=1000,clock=0,bridge=null,ghost=null,hasFrame=false,receiptFrom=null,poseBlend=null,panelReveal=false;
  const clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>1-Math.pow(1-clamp(t),3),mix=(a,b,t)=>a+(b-a)*t;
  const panelDuration=160;
  // One live MediaQueryList follows OS preference changes without allocating
  // and evaluating a new query for every letter, card and HUD paint.
  const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const disabled=s=>!!s?.settings?.reducedMotion||motionPreference.matches;
  function phase(s){
    if(s.scene==='reward'&&!s.reviewPanel&&!s.reviewReceipt&&s.reward?.referenceUpgrade){
      return Number.isInteger(s.reward.reviewSelectedIndex)?'reward:upgrade:compare':'reward:upgrade:list';
    }
    return s.scene+':'+(s.scene==='title'?s.title?.mode:s.scene==='arrival'?s.arrival?.stage:s.reviewPanel?'deck':s.reviewReceipt?'receipt':s.scene==='rest'?s.rest?.mode+':'+(Number.isInteger(s.rest?.reviewUpgradeIndex)?'compare':'list'):s.scene==='reward'?s.reward?.mode:s.scene==='event'?s.event?.mode:s.scene==='shop'?s.shop?.mode+':'+(s.shop?.removePage||0)+':'+(s.shop?.browsePage||0)+':'+(s.shop?.purchaseSelection?.type||'')+':'+(s.shop?.purchaseSelection?.index??s.shop?.removeSelectedIndex??''):s.map?.passage?'passage:'+s.map.passage.act:s.map?.actNumber||'');
  }
  function sync(s){state=s;document.documentElement.classList.toggle('motion-reduced',disabled(s));if(disabled(s))stopControls();}
  function clearGhost(){ghost?.remove();ghost=null;const ui=document.getElementById('entry-ui');if(ui)ui.style.opacity='';}
  function reset(s){G.render.rewardDraftMotion?.reset();G.render.placeMotion?.reset();sync(s);key=phase(s);age=1000;bridge=null;receiptFrom=null;poseBlend=null;panelReveal=false;values.clear();surfaceEntries.clear();resourceChanges.clear();flights.length=notices.length=0;clearGhost();}
  function value(id,target,start=target){let v=values.get(id);if(!v){v={value:start,target,velocity:0};values.set(id,v);}v.target=target;return v.value;}
  function hovered(b){const p=G.main?.getPointer();return !!p&&(p.type!=='touch'||p.isDown)&&!G.main.isPaused()&&p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;}
  function hover(id,b,enabled=true){return disabled(state)?(enabled&&hovered(b)?1:0):value('hover:'+id,enabled&&hovered(b)?1:0,0);}
  function enter(delay=0,duration=420){return disabled(state)?1:ease((age-delay)/duration);}
  function panelOpacity(){return panelReveal ? .25+.75*enter(0,panelDuration) : 1;}
  function panel(ctx,paint){
    if(!panelReveal){paint();return;}
    ctx.save();ctx.globalAlpha*=panelOpacity();
    try{paint();}finally{ctx.restore();}
  }
  function proseOpacity(){return bridge&&!bridge.region?ease(bridge.age/bridge.duration):panelOpacity();}
  function surface(ctx,id,b,options,paint){
    if(disabled(state)){paint();return;}
    const o=options||{},p=G.main.getPointer(),h=hover(id,b,o.enabled!==false),down=o.enabled!==false&&hovered(b)&&p.isDown&&p.startX>=b.x&&p.startX<=b.x+b.width&&p.startY>=b.y&&p.startY<=b.y+b.height;
    // A local mode/selection change must not replay entry on persistent paper,
    // stock or controls. New surfaces still enter on the current phase clock;
    // a genuine scene change clears these per-surface start times below.
    if(!surfaceEntries.has(id))surfaceEntries.set(id,clock-age);
    const released=value('press:'+id,down?1:0,0),pressed=down?1:released;
    const t=o.entry===false||state?.scene==='combat'?1:ease((clock-surfaceEntries.get(id)-(o.delay||0))/(o.duration||360));
    if(down){const v=values.get('press:'+id);if(v){v.value=1;v.velocity=0;}}
    const x=b.x+b.width/2,y=b.y+b.height/2;
    ctx.save();ctx.translate(x,y+(1-t)*(o.distance??16)-h*(o.lift??3)+pressed*2);ctx.rotate((1-t)*(o.angle||0));ctx.scale(1+h*.004-pressed*.012,1+h*.004-pressed*.012);ctx.translate(-x,-y);ctx.globalAlpha*=.4+.6*t;
    surfaceDepth++;try{paint();}finally{surfaceDepth--;ctx.restore();}
  }
  function layers(pose,ready=()=>true){
    if(!poseBlend||disabled(state))return [{pose,alpha:1}];
    // Keep the already visible pose while the next image decodes. The blend
    // clock begins at readiness, rather than expiring behind a missing image.
    if(!ready(pose))return [{pose:poseBlend.from,alpha:1}];
    if(poseBlend.waiting){poseBlend.waiting=false;poseBlend.age=0;}
    if(poseBlend.bandage&&ready('lift')){
      // Lift the loose gauze, hold it across the knee, then draw it taut.
      const age=poseBlend.age;
      if(age<210)return [{pose:'idle',alpha:1},{pose:'lift',alpha:ease(age/115)}];
      return [{pose:'lift',alpha:1},{pose:'heal',alpha:ease((age-210)/155)}];
    }
    const t=ease(poseBlend.age/260);return [{pose:poseBlend.from,alpha:1-t},{pose,alpha:t}];
  }
  function pose(ctx,paint){if(disabled(state)){paint();return;}const breath=Math.sin(clock/1450);ctx.save();ctx.translate(240,720);ctx.scale(1+breath*.0008,1+breath*.0014);ctx.translate(-240,-720);paint();ctx.restore();}
  function rect(id,b){if(id!=='receipt-card'||!receiptFrom||disabled(state))return b;const t=ease(receiptFrom.age/420),f=receiptFrom.box;return {...b,x:mix(f.x,b.x,t),y:mix(f.y,b.y,t),width:mix(f.width,b.width,t),height:mix(f.height,b.height,t)};}
  function receiptContent(ctx,paint){ctx.save();if(receiptFrom&&!disabled(state))ctx.globalAlpha*=ease((receiptFrom.age-240)/160);try{paint();}finally{ctx.restore();}}
  function fly(card,from,type='card',shop=false){flights.push({card,from:{...from},type,age:0,duration:shop?460:620,to:shop?{x:from.x+from.width/2,y:790}:{x:1110,y:52},shop});}
  function receiptBox(s){return s.scene==='reward'&&G.render.journeyRedesign?G.render.journeyRedesign.receiptCardBox(s):rect('receipt-card',{x:614,y:234,width:218,height:326});}
  function transitionRegion(s){
    if(s.scene==='rest')return {x:578,y:130,width:662,height:502};
    if(s.scene==='reward')return {x:426,y:150,width:804,height:484};
    if(s.scene==='shop')return {x:70,y:144,width:1140,height:496};
    if(s.scene==='event')return {x:638,y:90,width:602,height:600};
    return null;
  }
  function change(previous,next){
    // A restored run already owns its receipt/resources. Loading it is not a
    // new transaction and has no card source on the title screen.
    if(previous.scene==='title'&&!['title','arrival'].includes(next.scene)||next.scene==='title'&&previous.scene!=='title'){reset(next);return;}
    const sourceRect=!previous.reviewReceipt&&next.reviewReceipt?.cardName?(previous.scene==='reward'?G.render.realisticJourney.cardBox(previous.reward,previous.reward.reviewSelectedIndex):{x:908,y:224,width:236,height:346}):null;
    const departingReceipt=previous.reviewReceipt?.cardName&&!next.reviewReceipt?receiptBox(previous):null;
    const departingCard=departingReceipt&&(G.render.placeMotion?.receiptCard(previous)||G.cards.getCardByName(previous.reviewReceipt.cardName));
    sync(next);if(disabled(next)){reset(next);return;}
    if(next.scene!=='combat'&&previous.player&&next.player){
      for(const [type,a,b] of [['health',previous.player.hp,next.player.hp],['gold',previous.player.gold,next.player.gold],['deck',previous.player.masterDeckNames?.length,next.player.masterDeckNames?.length]]){
        if(Number.isFinite(a)&&Number.isFinite(b)&&a!==b){
          const from=resourceChanges.get(type)?.from??a;
          resourceChanges.set(type,{age:0,from,to:b,delta:b-from,gain:b>from,fromRatio:type==='health'?a/previous.player.maxHp:null});
        }
      }
    }
    const place=G.render.placeMotion?.change(previous,next),draft=G.render.rewardDraftMotion?.change(previous,next);
    const local=place||draft;
    const oldKey=phase(previous),newKey=phase(next);
    if(oldKey!==newKey){
      if(previous.scene!==next.scene)surfaceEntries.clear();
      // Keep the scene painting when its panels change. A bitmap of the old
      // panel would superimpose both sets of titles and controls.
      const billClosing=next.scene==='shop'&&(previous.shop?.purchaseSelection||Number.isInteger(previous.shop?.removeSelectedIndex))&&
        !next.shop?.purchaseSelection&&!Number.isInteger(next.shop?.removeSelectedIndex);
      panelReveal=!local&&!!(previous.referenceView&&next.referenceView&&previous.scene===next.scene&&
        !previous.reviewPanel&&!next.reviewPanel&&(billClosing||next.scene==='rest'||(next.scene==='reward'&&previous.referenceRewardArt===next.referenceRewardArt)));
      // Capture only on a transition, before main renders the incoming scene.
      const canCapture=hasFrame&&!local&&!panelReveal&&!window.KGameSceneHandoff?.covering()&&!previous.referenceDomScene&&!next.referenceDomScene;
      const old=canCapture?G.render.canvasUtils.createLayer(1280,720,canvas.renderScale||1):null;if(old)old.getContext('2d').drawImage(canvas,0,0,1280,720);
      const opening=previous.scene==='arrival'||(previous.scene==='title'&&['menu','styles'].includes(previous.title?.mode)&&((next.scene==='title'&&['menu','styles'].includes(next.title?.mode))||next.scene==='arrival'));
      const checkoutOpening=previous.scene==='shop'&&next.scene==='shop'&&(!previous.shop.purchaseSelection&&next.shop.purchaseSelection||!Number.isInteger(previous.shop.removeSelectedIndex)&&Number.isInteger(next.shop.removeSelectedIndex));
      bridge=canCapture&&!checkoutOpening?{old,age:0,duration:opening?380:previous.scene===next.scene?190:280,opening,region:previous.scene===next.scene?transitionRegion(next):null}:null;
      if(bridge&&previous.scene!==next.scene&&G.render.sceneEntry?.active())bridge.duration=140;
      if(bridge&&previous.scene==='reward'&&next.scene==='reward'&&!previous.reviewReceipt&&next.reviewReceipt){
        bridge.regions=previous.reward.options.map((_,i)=>i===previous.reward.reviewSelectedIndex&&next.reviewReceipt.cardName?null:G.render.realisticJourney.cardBox(previous.reward,i)).filter(Boolean).map(b=>({x:b.x-10,y:b.y-10,width:b.width+20,height:b.height+20}));
      }
      clearGhost();const ui=document.getElementById('entry-ui');
      if(ui&&!ui.hidden&&bridge){ghost=ui.cloneNode(true);ghost.removeAttribute('id');ghost.classList.add('journey-motion-ghost');ghost.setAttribute('aria-hidden','true');ghost.inert=true;ghost.querySelectorAll('*').forEach(e=>{e.style.animation='none';e.removeAttribute('id');});shell.append(ghost);}
      age=0;key=newKey;values.clear();
    }
    if(previous.scene==='rest'&&next.scene==='rest'){
      const a=G.render.realisticJourney.restPose(previous),b=G.render.realisticJourney.restPose(next);if(a!==b)poseBlend={bandage:next.referenceView&&a==='idle'&&b==='heal',from:poseBlend?.waiting?poseBlend.from:a,age:0,waiting:true};
    }
    if(!local&&!previous.reviewReceipt&&next.reviewReceipt?.cardName){
      const from=sourceRect;receiptFrom={box:{...from},age:0};
      if(bridge)bridge.old.getContext('2d').clearRect(from.x-16,from.y-16,from.width+32,from.height+32);
    }
    if(!local&&previous.scene==='shop'&&next.scene==='shop'&&previous.shop&&next.shop){
      for(const field of ['cardOffers','relicOffers'])next.shop[field].forEach((offer,i)=>{if(offer.sold&&!previous.shop[field][i]?.sold){const selected=previous.shop.purchaseSelection,b=selected?.index===i&&selected.type===(field==='cardOffers'?'card':'relic')&&G.render.journeyRedesign?G.render.journeyRedesign.checkoutCardBox(field==='relicOffers'):(field==='cardOffers'?G.scenes.shop.getCardBoxes:G.scenes.shop.getRelicBoxes)(G.scenes.shop.getLayout())[i];if(bridge)bridge.old.getContext('2d').clearRect(b.x-20,b.y-20,b.width+40,b.height+40);fly(offer,b,field==='cardOffers'?'card':'relic',true);}});
    }
    if(previous.scene==='reward'&&next.scene==='reward'&&previous.reward?.mode==='relic'&&next.reward?.mode==='card'){
      const selected=previous.reward.options[previous.reward.reviewSelectedIndex];
      if(selected&&!previous.player.relics.includes(selected.id)&&next.player.relics.includes(selected.id)){
        const b=G.render.realisticJourney.cardBox(previous.reward,previous.reward.reviewSelectedIndex),from={x:b.x+24,y:b.y+20,width:b.width-48,height:114};
        if(bridge)bridge.old.getContext('2d').clearRect(from.x-2,from.y-2,from.width+4,from.height+4);
        fly(selected,from,'relic');const flight=flights[flights.length-1];flight.to={x:1194,y:152};flight.duration=580;flight.scaleTo=28/from.width;flight.rewardRelic=true;
      }
    }
    if(departingCard&&next.scene!==previous.scene){
      const from=departingReceipt;
      if(bridge)bridge.old.getContext('2d').clearRect(from.x-16,from.y-16,from.width+32,from.height+32);
      fly(departingCard,from);
    }
  }
  function update(delta,s){
    sync(s);if(disabled(s)){G.render.placeMotion?.reset();G.render.rewardDraftMotion?.reset();if(bridge||ghost||receiptFrom||poseBlend||panelReveal||resourceChanges.size||flights.length||notices.length)reset(s);return;}
    G.render.rewardDraftMotion?.advance(delta);
    G.render.placeMotion?.advance(delta);
    clock+=delta;age+=delta;if(bridge){bridge.age+=delta;if(bridge.age>=bridge.duration){bridge=null;clearGhost();}}
    if(panelReveal&&age>=panelDuration)panelReveal=false;
    if(receiptFrom){receiptFrom.age+=delta;if(receiptFrom.age>=420)receiptFrom=null;}
    if(poseBlend&&!poseBlend.waiting){poseBlend.age+=delta;if(poseBlend.age>=(poseBlend.bandage?420:260))poseBlend=null;}
    const dt=Math.min(delta,32)/1000;
    values.forEach((v,id)=>{const tactile=id.startsWith('press:');v.velocity+=(v.target-v.value)*(tactile?480:260)*dt;v.velocity*=Math.exp(-(tactile?19:24)*dt);v.value+=v.velocity*dt;if(Math.abs(v.target-v.value)<.001&&Math.abs(v.velocity)<.001)v.value=v.target;});
    for(const list of [flights,notices]){list.forEach(f=>f.age+=delta);for(let i=list.length-1;i>=0;i--)if(list[i].age>=list[i].duration)list.splice(i,1);}
    resourceChanges.forEach((v,k)=>{v.age+=delta;if(v.age>=1080)resourceChanges.delete(k);});
  }
  function resourceRatio(type,ratio){const cue=resourceChanges.get(type);return cue&&Number.isFinite(cue.fromRatio)&&!disabled(state)?mix(cue.fromRatio,ratio,ease(cue.age/460)):ratio;}
  function relicOpacity(id){const f=flights.find(f=>f.rewardRelic&&f.card.id===id);return f?ease((f.age-300)/280):1;}
  function resourceCue(ctx,type,b,options={}){
    const cue=resourceChanges.get(type);if(!cue||disabled(state))return;
    const t=clamp(cue.age/1080),alpha=Math.min(1,cue.age/55,(1080-cue.age)/260),color=cue.gain?(type==='health'?'#c8d4ab':'#dec18d'):'#d79b81';
    ctx.save();ctx.globalAlpha*=alpha;
    G.render.woodcut.text(ctx,(cue.delta>0?'+':'−')+Math.abs(cue.delta),options.x??b.x+8,(options.y??b.y-5)-ease(t)*5,options.size??20,color,'left',600);
    ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.globalAlpha*=.58*(1-t);
    ctx.beginPath();ctx.moveTo(b.x+7,b.y+b.height-3);ctx.lineTo(b.x+7+(b.width-18)*ease(cue.age/300),b.y+b.height-3);ctx.stroke();ctx.restore();
  }
  function ambient(ctx,s){
    if(disabled(s)||s.scene==='combat'||s.scene==='map')return;
    ctx.save();
    if(s.scene==='rest'){
      const flicker=.58+.16*Math.sin(clock*.005)+.08*Math.sin(clock*.011);
      const {x,y}=G.render.realisticJourney?.restLamp||{x:103,y:427};
      const glow=ctx.createRadialGradient(x,y,4,x,y,108);glow.addColorStop(0,'rgba(218,155,78,'+(.075*flicker)+')');glow.addColorStop(1,'rgba(160,94,44,0)');ctx.fillStyle=glow;ctx.fillRect(x-108,y-108,216,216);
      for(let i=0;i<5;i++){const t=(clock/4500+i*.19)%1;ctx.globalAlpha=(1-t)*.24;ctx.fillStyle='#d6ae76';ctx.beginPath();ctx.ellipse(x+Math.sin(t*5+i)*9,y-7-t*48,.75,1.1,0,0,Math.PI*2);ctx.fill();}
    }else{
      for(let i=0;i<12;i++){const t=(clock/18000+i*.173)%1,x=(i*137+clock*.008)%1280,y=210+(i*79)%380-t*28;ctx.globalAlpha=Math.sin(t*Math.PI)*.13;ctx.fillStyle='#b8b4a6';ctx.beginPath();ctx.arc(x,y,i%3===0?1.1:.65,0,Math.PI*2);ctx.fill();}
    }ctx.restore();
  }
  function render(ctx,s,opacity=1){
    if(disabled(s))return;
    ambient(ctx,s);if(!opacity)return;ctx.save();
    if(bridge){const t=clamp(bridge.age/bridge.duration),out=opacity*(1-ease(t));ctx.save();if(bridge.regions||bridge.region){ctx.beginPath();(bridge.regions||[bridge.region]).forEach(b=>ctx.rect(b.x,b.y,b.width,b.height));ctx.clip();}ctx.globalAlpha=out;ctx.drawImage(bridge.old,0,0,1280,720);ctx.restore();
      if(ghost){ghost.style.opacity=out;ghost.style.transform=bridge.opening?'none':'translateX('+(-t*6)+'px)';}const ui=document.getElementById('entry-ui');if(ui&&!ui.hidden)ui.style.opacity=ease(t);
    }
    flights.forEach(f=>{
      const t=ease(f.age/f.duration),x=mix(f.from.x+f.from.width/2,f.to.x,t),y=mix(f.from.y+f.from.height/2,f.to.y,t)-Math.sin(t*Math.PI)*(f.shop?16:70),scale=mix(1,f.scaleTo??(f.shop?.62:.12),t);
      ctx.save();ctx.globalAlpha=opacity*clamp((1-t)*4);ctx.translate(x,y);ctx.rotate((f.shop?-.055:-.025)*(1-t)+Math.sin(t*Math.PI)*.06);ctx.scale(scale,scale);
      if(f.type==='relic')G.render.woodcut.image(ctx,G.render.assets.getRelicPath(f.card.id),{x:-f.from.width/2,y:-f.from.height/2,width:f.from.width,height:f.from.height});
      else if(G.render.journeyBook)G.render.journeyBook.card(ctx,f.shop?{...f.card,counterFrame:true}:f.card,{x:-f.from.width/2,y:-f.from.height/2,width:f.from.width,height:f.from.height});
      else G.render.woodcut.card(ctx,{...f.card,sourceCard:f.card,x:-f.from.width/2,y:-f.from.height/2,width:f.from.width,height:f.from.height,playable:true,skipMotion:true,disableBaseShadow:true});
      ctx.restore();
      if(!f.shop&&!f.rewardRelic&&t>.6){ctx.globalAlpha=opacity*clamp((1-t)*3);G.render.woodcut.text(ctx,f.type==='relic'?'+1 旧物':'+1 招式',1096,83-18*(t-.6),14,'#d4bc93','center');ctx.globalAlpha=1;}
    });
    notices.forEach(n=>{const t=clamp(n.age/n.duration);ctx.globalAlpha=opacity*Math.min(1,t*6,(1-t)*4);G.render.woodcut.text(ctx,n.text,n.x,n.y-ease(t)*25,19,'#d2d9b6','center');});ctx.restore();
  }
  function closeDialog(dialog){
    if(disabled(state))return;
    const clone=document.createElement('div'),b=dialog.getBoundingClientRect();clone.className=dialog.className+' journey-dialog-ghost';clone.innerHTML=dialog.innerHTML;clone.inert=true;clone.setAttribute('aria-hidden','true');
    const original=[dialog,...dialog.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
    copies.forEach((e,i)=>{if(e.id)e.removeAttribute('id');const css=getComputedStyle(original[i]);for(const property of ['font','color','padding','border','background','box-shadow','display','align-items','justify-content','gap','box-sizing','overflow'])e.style.setProperty(property,css.getPropertyValue(property));});
    Object.assign(clone.style,{position:'fixed',left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px',margin:'0',maxHeight:'none',pointerEvents:'none',zIndex:'12',animation:'none'});
    const frame=document.createElement('div');frame.className='journey-dialog-departure';Object.assign(frame.style,{position:'fixed',inset:'0',overflow:'hidden',contain:'strict',pointerEvents:'none',zIndex:'12'});frame.append(clone);document.body.append(frame);
    clone.animate([{opacity:Number(getComputedStyle(dialog).opacity),transform:'translateY(0)'},{opacity:0,transform:'translateY(5px)'}],{duration:120,easing:'ease-out'}).finished.then(()=>frame.remove(),()=>frame.remove());
  }
  function capture(){hasFrame=true;}
  // A short, bounded release spring belongs to controls, never to prose or portraits.
  const controlAnimations=new Map();
  function settleControl(event){
    const button=event.target.closest?.('button');
    if(!button||button.closest('.fire-decision-scene')||button.disabled||disabled(state)||event.type==='keyup'&&!['Enter',' '].includes(event.key))return;
    controlAnimations.get(button)?.cancel();
    const animation=button.animate([{scale:'.985',offset:0},{scale:'1.003',offset:.65},{scale:'1',offset:1}],{duration:170,easing:'ease-out'});
    controlAnimations.set(button,animation);animation.finished.catch(()=>{}).finally(()=>{if(controlAnimations.get(button)===animation)controlAnimations.delete(button);});
  }
  document.addEventListener('pointerdown',event=>{
    const button=event.target.closest?.('button');
    if(!button||button.disabled||event.button!==0)return;
    // The completed action owns its cue. A global down sound doubled menu,
    // dialog and purchase feedback, and also sounded on cancelled touches.
    G.audio?.handleUserGesture();
  });
  document.addEventListener('pointerup',settleControl);
  document.addEventListener('pointercancel',()=>stopControls());
  document.addEventListener('keyup',settleControl);
  function stopControls(){controlAnimations.forEach(a=>a.cancel());controlAnimations.clear();}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopControls();});
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',stopControls);
  function hasVisuals(){return !disabled(state)&&(G.render.placeMotion?.active()||!!bridge||!!receiptFrom||!!poseBlend||resourceChanges.size>0||flights.length>0||notices.length>0||age<600||Array.from(values.values()).some(v=>Math.abs(v.target-v.value)>.001||Math.abs(v.velocity)>.001));}
  G.render.journeyMotion={inSurface:()=>surfaceDepth>0,change,update,render,capture,reset,value,hover,hovered,enter,panel,proseOpacity,surface,layers,pose,rect,receiptContent,closeDialog,resourceCue,resourceRatio,relicOpacity,hasVisuals,acceptsInput:()=>!bridge||bridge.age>=Math.min(90,bridge.duration*.25),disabled:()=>disabled(state),debug:()=>({phase:key,age,poseShifting:!!poseBlend,transition:bridge?{age:bridge.age,duration:bridge.duration,region:bridge.region}:panelReveal?{age,duration:panelDuration,panel:true}:null,flights:flights.length,flightDetails:flights.map(f=>({from:f.from,to:f.to,age:f.age,shop:f.shop,type:f.type})),notices:notices.length,resources:[...resourceChanges.keys()],resourceDetails:[...resourceChanges].map(([type,v])=>({type,...v})),receipt:receiptFrom?.age??null,reduced:disabled(state)})};
})();

/* In-place transitions for shop checkout and rest upgrades. */
(() => {
  'use strict';
  const motion=G.render.journeyMotion, journey=G.render.realisticJourney;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ramp=(age,start,end)=>{
    const t=clamp((age-start)/(end-start));
    return t*t*(3-2*t);
  };
  const lerp=(a,b,t)=>a+(b-a)*t;
  const box=(x,y,width,height)=>({x,y,width,height});
  const move=(from,to,t)=>box(lerp(from.x,to.x,t),lerp(from.y,to.y,t),lerp(from.width,to.width,t),lerp(from.height,to.height,t));
  const restDuration=435, shopDuration=340;
  let cue=null, trace={}, receipt=null;
  const api={
    ramp, move, change, reset:()=>{cue=null;trace={};receipt=null;},
    advance(delta){
      if(!cue)return;
      // A missed frame can hold the pose, but must not skip the handoff.
      cue.age+=Math.min(delta,34);
      if(cue.age>=cue.duration)cue=null;
    },
    active:()=>!!cue,
    current:()=>cue,
    debug:()=>({cue:cue?.kind??null,age:cue?.age??null,trace}),
    begin:()=>{trace={};},
    note(name,value){trace[name]=value;},
    layer(context,name,alpha,paint,y=0){
      trace[name]=alpha;
      if(alpha<=0)return;
      context.save();
      context.globalAlpha*=alpha;
      context.translate(0,y);
      try{paint();}finally{context.restore();}
    },
    shopPose, restPose,
    receiptCard(state){return receipt&&state.reviewReceipt===receipt.view?receipt.card:null;}
  };
  G.render.placeMotion=api;

  function selected(state){
    const selection=state.shop?.purchaseSelection;
    if(!selection)return null;
    const shop=G.scenes.shop,L=shop.getLayout(),relic=selection.type==='relic';
    const offer=(relic?state.shop.relicOffers:state.shop.cardOffers)[selection.index];
    const slot=(relic?(G.render.journeyRedesign.shopGoodsLayout(state)?.boxes||shop.getRelicBoxes(L)):shop.getCardBoxes(L))[selection.index];
    if(!offer||!slot||slot.hidden)return null;
    return {selection,offer,origin:relic?box(slot.x+15,slot.y,slot.width-30,82):slot,
      target:G.render.journeyRedesign.checkoutCardBox(relic),rotation:relic?0:slot.rotation||0};
  }

  function change(before,after){
    const previous=cue;
    cue=null;
    if(!before.referenceView||!after.referenceView||before.scene!==after.scene||before.reviewPanel||after.reviewPanel)return false;
    if(after.scene==='shop'&&before.shop?.mode==='browse'&&after.shop?.mode==='browse'){
      const old=selected(before),next=selected(after);
      if(next&&!old){
        const returning=previous?.kind==='shop-close'&&previous.item.offer.action===next.offer.action;
        cue={kind:'shop-open',duration:shopDuration,age:0,from:returning?shopPose(before,previous):null};
      }else if(old&&!next){
        const stock=old.selection.type==='relic'?after.shop.relicOffers:after.shop.cardOffers;
        const sold=stock.some(item=>item?.action===old.offer.action&&item.sold);
        const pose=shopPose(before,previous);
        const state=sold?{...before,player:after.player}:before;
        cue={kind:sold?'shop-buy':'shop-close',duration:sold?660:290,age:0,item:old,state,pose};
      }
    }
    if(after.scene==='rest'&&before.rest&&after.rest){
      const from=before.rest?.reviewUpgradeIndex,to=after.rest?.reviewUpgradeIndex;
      if(Number.isInteger(from)&&after.reviewReceipt?.cardName&&!before.reviewReceipt){
        const entry=before.rest.deckEntries[from];
        if(!entry?.referenceUpgrade)return false;
        receipt={view:after.reviewReceipt,card:entry.referenceUpgrade};
        const comparison=previous?.kind==='rest-select'?previous:null;
        cue={kind:'rest-confirm',duration:485,age:0,entry,row:comparison?.row,
          progress:comparison?restAmount(comparison):1};
      }else if(before.rest.mode==='upgrade'&&after.rest.mode==='upgrade'&&Number.isInteger(from)!==Number.isInteger(to)){
        const opening=Number.isInteger(to),index=opening?to:from,list=opening?before:after;
        const row=journey.upgradeBoxes(list).find(item=>item.deckIndex===index);
        if(row){
          const former=previous?.kind==='rest-select'&&previous.index===index?restAmount(previous):opening?0:1;
          cue={kind:'rest-select',duration:restDuration,age:0,opening,index,list,row,former};
        }
      }
    }
    trace={};
    return !!cue;
  }

  function shopPose(state,transition=cue){
    if(!state.referenceView||state.scene!=='shop'||state.shop?.mode!=='browse'||motion.disabled())return null;
    const live=selected(state);
    if(live){
      const opening=transition?.kind==='shop-open'?transition:null,age=opening?.age??shopDuration,from=opening?.from;
      const item=ramp(age,0,260);
      return {...live,shape:move(from?.shape||live.origin,live.target,item),tilt:lerp(from?.tilt??live.rotation,-.055,item),itemAlpha:1,
        shade:lerp(from?.shade??0,1,ramp(age,0,165)),
        light:Math.max((from?.light??0)*(1-ramp(age,0,135)),ramp(age,0,135))*(1-.53*ramp(age,145,315)),
        bill:lerp(from?.bill??0,1,ramp(age,115,302)),buttons:lerp(from?.buttons??0,1,ramp(age,208,shopDuration)),note:0};
    }
    if(!transition||!['shop-buy','shop-close'].includes(transition.kind))return null;
    const {item,age,state:billState,pose}=transition,settled=transition.kind==='shop-buy';
    const interval=ramp(age,0,settled?385:290);
    const start=pose.shape;
    const destination=settled?box(start.x+start.width*.16,742,start.width*.56,start.height*.56):item.origin;
    return {...item,settled,billState,shape:move(start,destination,interval),
      tilt:lerp(pose.tilt,settled?-.16:item.rotation,interval),itemAlpha:settled?1-ramp(age,252,385):1,
      shade:pose.shade*(1-ramp(age,settled?240:48,settled?560:290)),
      light:pose.light*(1-ramp(age,0,settled?240:290)),
      bill:pose.bill*(1-ramp(age,settled?190:0,settled?470:205)),
      buttons:pose.buttons*(1-ramp(age,0,105)),note:settled?ramp(age,448,625):1,
      maskStock:!settled,soldTag:settled?ramp(age,225,385):1};
  }

  function restAmount(transition){
    return lerp(transition.former,transition.opening?1:0,ramp(transition.age,0,transition.duration));
  }
  function restPose(){
    if(motion.disabled()||cue?.kind!=='rest-select')return null;
    return {...cue,amount:restAmount(cue)};
  }
})();
