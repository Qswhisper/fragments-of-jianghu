/* Scene art and right-hand reading are composed together, not as subtitles.
   This layer reads production descriptions and delegates the same actions. */
window.KGameStoryStage = function (hooks) {
  const shell=document.querySelector('#game-shell'), root=document.createElement('section');
  root.id='reference-story-stage'; root.hidden=true; shell.append(root);
  const eventArts=KGameStoryStage.eventArts;
  const chen=KGameStoryStage.chenArt;
  let model=null, content=null, mode='', selection=null, pageIndex=0, pageKey='';
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
  const action=(text,fn,cls='')=>{const b=node('button',text,cls);b.type='button';b.onclick=e=>{if(!hooks.busy()){G.audio.handleUserGesture();fn(e);}};return b;};
  const eligible=v=>v?.continuity?.schema===1;
  const readingKey=()=>window.KGAME_STORAGE_NAMESPACE+'-scene-reading';
  function remember(bookmark=pageIndex){try{const all=JSON.parse(localStorage.getItem(readingKey())||'{}');delete all[pageKey];all[pageKey]=bookmark;localStorage.setItem(readingKey(),JSON.stringify(Object.fromEntries(Object.entries(all).slice(-24))));}catch{}}
  function base(v,data,type,art){
    model=v;content=data;mode=type;selection=null;pageIndex=0;
    root.hidden=false;root.className='story-stage '+type;root.dataset.storyEvent=data.eventId||'';root.replaceChildren();
    // Reuse the decoded asset. A second <img src> would fetch again under the
    // local host's no-store policy and expose an empty scene during that fetch.
    let entry=G.render.assets.getImageEntry(art);
    if(entry.failed&&art===chen&&data.art)entry=G.render.assets.getImageEntry(data.art);
    const picture=entry.image;picture.className='story-stage-art';picture.alt='';
    root.append(picture,node('div',null,'story-stage-shade'));
    const header=node('header',null,'story-stage-heading');header.append(node('span','第 '+v.act+' 程','story-stage-act'),node('h1',data.title));if(data.date)header.append(node('p',data.date,'story-stage-date'));root.append(header);
    if(data.context?.startsWith('echo:')){const cause=action('前尘起因',()=>hooks.causes(data.context),'story-stage-cause');cause.dataset.cause='';root.append(cause);}
    if(type!=='passage'){const status=node('div','气血 '+v.hp+' / '+v.maxHp+'　铜钱 '+v.gold,'story-stage-status');root.append(status);}
  }
  function section(cls,animate=true){moreWatch?.disconnect();root.querySelector('.story-stage-content')?.remove();const n=node('div',null,'story-stage-content '+cls);root.append(n);if(animate&&!KGameSceneHandoff.reduced()&&!KGameSceneHandoff.settlingScene()){const a=n.animate([{opacity:0},{opacity:1}],{duration:160,easing:'ease-out'});a.finished.catch(()=>{});n.addEventListener('pointerdown',()=>a.finish(),{once:true,capture:true});}return n;}
  function prose(text,cls='story-stage-prose'){const p=node('div',null,cls);p.tabIndex=0;p.setAttribute('aria-label','完整正文');String(text||'').split('\n').filter(Boolean).forEach(t=>p.append(node('p',t)));return p;}
  // An event's reading box that runs past its space says so, in the words the opening
  // passages already use (product-entry.js 向下阅读). On a 20:9 phone five echo pages ran a line past the box.
  // It sits at the left of the footer row, so showing it never takes height from the box it measures.
  // It asks whether the last line's glyphs are out of sight, not the box's scroll size: a last line whose
  // leading alone runs past the box is read in full. A resize or the fonts arriving re-check it, and so
  // does scrolling, so it goes once the end is in view.
  const moreChecks=new WeakMap(),moreWatch=window.ResizeObserver?new ResizeObserver(list=>{for(const e of list)moreChecks.get(e.target)?.();}):null;
  function more(box,footer){
    const hint=node('span','向下阅读 ↓','story-stage-more');hint.setAttribute('aria-hidden','true');footer.prepend(hint);
    const check=()=>{
      // Once scrolled, the box's top edge fades (story-stage.css), so a line rolled out of
      // the top leaves no cut glyph feet along it (the phone result page).
      box.classList.toggle('story-stage-scrolled',box.scrollTop>1);
      let last=null;const walk=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);while(walk.nextNode())if(walk.currentNode.nodeValue.trim())last=walk.currentNode;
      if(!last||!box.isConnected){hint.hidden=true;return;}
      const range=document.createRange();range.selectNodeContents(last);const lines=range.getClientRects(),r=box.getBoundingClientRect();
      hint.hidden=!lines.length||lines[lines.length-1].bottom<=r.top+box.clientTop+box.clientHeight+1;
    };
    moreChecks.set(box,check);box.addEventListener('scroll',check,{passive:true});moreWatch?.observe(box);document.fonts?.ready.then(check);check();
  }
  // The fire scene keeps the choice in place as the consequence settles.
  const fireScene='act1_child_in_embers';
  const fireAnimations=new Set();
  const fireLocks=new WeakMap();
  let fireControls=null;

  function fireAnimate(target,frames,{duration,delay=0,fill='backwards'}){
    if(KGameSceneHandoff.reduced())return null;
    const animation=target.animate(frames,{duration,delay,fill,easing:'cubic-bezier(.34,0,.22,1)'});
    fireAnimations.add(animation);
    animation.finished.then(()=>fireAnimations.delete(animation),()=>fireAnimations.delete(animation));
    return animation;
  }
  const fadeFire=(target,from,to,duration,delay=0,fill='backwards')=>
    fireAnimate(target,[{opacity:from},{opacity:to}],{duration,delay,fill});
  function fireUnlock(element,animation){
    if(!animation)return;
    element.inert=true;
    fireLocks.set(element,animation);
    const unlock=()=>{
      if(fireLocks.get(element)!==animation)return;
      fireLocks.delete(element);
      element.inert=false;
    };
    animation.finished.then(unlock,unlock);
  }
  function fireShade(opacity,duration){
    const layer=root.querySelector('.fire-pressure');
    const current=Number(getComputedStyle(layer).opacity);
    for(const animation of layer.getAnimations())animation.cancel();
    layer.style.opacity=opacity;
    fadeFire(layer,current,opacity,duration);
  }
  function fireCancelAnimations(){
    for(const animation of fireAnimations)animation.cancel();
    fireAnimations.clear();
    root.querySelectorAll('.fire-outgoing').forEach(panel=>panel.remove());
  }
  function firePanel(name){
    const old=root.querySelector('.fire-panel:not(.fire-outgoing)');
    if(old){
      old.classList.add('fire-outgoing');
      old.inert=true;
      old.setAttribute('aria-hidden','true');
    }
    const panel=node('div',null,'story-stage-content fire-panel '+name);
    root.append(panel);
    return {old,panel};
  }
  function fireRetire(target,duration,delay=0){
    if(!target)return;
    const animation=fadeFire(target,Number(getComputedStyle(target).opacity),0,duration,delay,'both');
    if(animation)animation.finished.then(()=>target.remove(),()=>target.remove());
    else target.remove();
  }
  function fireRead(reenter=false){
    const {old,panel}=firePanel('fire-reading');
    root.classList.remove('choosing','has-selection');
    root.dataset.fireBeat='read';
    fireControls=null;selection=null;
    const body=prose(content.body),footer=node('footer');
    const forward=action('查看选项',fireChoices,'story-stage-forward');
    footer.append(forward);
    panel.append(body,footer);
    if(reenter){
      fireRetire(old,225);
      fadeFire(body,0,1,270,150);
      fireUnlock(forward,fadeFire(forward,0,1,185,260));
      fireShade(0,420);
    }
  }
  function fireChoices(){
    const {old,panel}=firePanel('fire-decision');
    root.classList.add('choosing');
    root.dataset.fireBeat='options';
    const options=node('nav',null,'story-stage-options fire-options');
    options.setAttribute('aria-label','事件选择');
    const buttons=content.options.map((option,index)=>{
      const button=action('',event=>fireSelect(index,event.detail===0),'story-stage-option');
      button.append(node('span',option.label,'fire-option-label'));
      sealRemembered(button,option);
      button.dataset.referenceAction='event-'+option.action;
      button.setAttribute('aria-pressed','false');
      options.append(button);
      return button;
    });
    const detail=node('section',null,'fire-consequence');
    detail.setAttribute('aria-live','polite');
    const footer=node('footer');
    const back=action('重读此事',()=>{if(selection==null)fireRead(true);else fireSelect(null);},'story-stage-back');
    const confirm=action('确认选择',()=>content.options[selection]?.run(),'story-stage-confirm');
    confirm.hidden=true;
    footer.append(back,confirm);
    panel.append(options,detail,footer);
    fireControls={buttons,detail,back,confirm};
    fireRetire(old,220);
    fireUnlock(options,fadeFire(options,0,1,300,208));
    fireUnlock(back,fadeFire(back,0,1,190,330));
    fireShade(.23,490);
  }
  function fireSelect(index,keyboard=false){
    if(index===selection)return;
    const {buttons,detail,back,confirm}=fireControls;
    selection=index;
    root.classList.toggle('has-selection',index!=null);
    root.dataset.fireBeat=index==null?'options':'consider';
    for(const [i,button] of buttons.entries())button.setAttribute('aria-pressed',String(i===index));
    const old=detail.querySelector('.story-stage-effects:not(.fire-effect-out)');
    if(old){
      old.inert=true;old.setAttribute('aria-hidden','true');
      old.classList.add('fire-effect-out');
      fireRetire(old,150);
    }
    back.textContent=index==null?'重读此事':'返回选项';
    if(index==null){
      const exiting=fadeFire(confirm,1,0,155,0,'both');
      if(exiting){
        confirm.inert=true;
        exiting.finished.then(()=>{
          if(selection==null)confirm.hidden=true;
        },()=>{});
      }else confirm.hidden=true;
      fireShade(.23,365);
      return;
    }
    const option=content.options[index];
    const effect=prose(option.detail||'离开此处，继续赶路。','story-stage-effects');
    effect.setAttribute('aria-label','眼前的得失');
    detail.append(effect);
    fadeFire(effect,0,1,275,old?155:100);
    const wasHidden=confirm.hidden||confirm.inert;
    for(const animation of confirm.getAnimations())animation.cancel();
    confirm.hidden=false;
    confirm.textContent=option.previewCard?'查看本牌':'确认选择';
    confirm.dataset.storyConfirm=String(option.action);
    confirm.setAttribute('aria-description',[option.label,option.detail].filter(Boolean).join(' '));
    if(wasHidden)fireUnlock(confirm,fadeFire(confirm,0,1,215,285));
    fireShade(.56,510);
    if(keyboard)effect.focus({preventScroll:true});
  }
  function fireLedger(status,v){
    const update=()=>{status.textContent='气血 '+v.hp+' / '+v.maxHp+'　铜钱 '+v.gold;};
    const animation=fadeFire(status,1,.27,157,595,'both');
    if(!animation){update();return;}
    animation.finished.then(()=>{
      update();animation.cancel();fadeFire(status,.27,1,200);
    },update);
  }
  function fireResult(v,data){
    if(mode!=='event'||root.dataset.storyEvent!==fireScene||data.eventId!==fireScene||selection==null)return false;
    const previous=fireControls.buttons[selection],rect=previous.getBoundingClientRect();
    const previousLabel=previous.querySelector('.fire-option-label').getBoundingClientRect();
    const {old,panel}=firePanel('fire-result');
    const group=panel.getBoundingClientRect();
    root.classList.remove('choosing');
    root.classList.add('result');
    root.dataset.fireBeat='result';
    mode='result';model=v;content=data;fireControls=null;selection=null;
    const title=node('h2',data.choice||previous.textContent,'fire-resolved-choice');
    title.style.setProperty('--row-offset',(rect.top-group.top)+'px');
    title.style.setProperty('--row-height',rect.height+'px');
    title.style.setProperty('--label-inset',(previousLabel.left-rect.left)+'px');
    panel.append(title);
    // Repaint the same sentence at its measured resting position. The other
    // options remain visible through their exit but are no longer actionable.
    previous.style.visibility='hidden';
    for(const child of [...old.children]){
      fireRetire(child,child.matches('footer')?147:260);
    }
    fireRetire(old,1,270);
    fireShade(.86,610);

    const result=prose(data.body);
    result.setAttribute('aria-label','选择结果');
    const names=new Set((data.goods||[]).map(g=>g.name));
    const lines=(data.lines||[]).filter(line=>![...names].some(name=>line==='获得 '+name||line==='获得旧物 '+name));
    const receipt=node('p',null,'story-stage-receipt fire-receipt');
    if(lines.length){
      for(const [i,line] of lines.entries()){
        if(i)receipt.append(document.createTextNode('　'));
        receipt.append(node('span',line,/[−-]\d/.test(line)?'fire-cost':'fire-after'));
      }
      result.append(receipt);
    }
    for(const good of data.goods||[]){
      const row=node('div',null,'story-stage-good');
      row.append(node('strong',good.name),node('p',good.description));result.append(row);
    }
    const footer=node('footer'),forward=action('继续上路',data.next,'story-stage-forward');
    footer.append(forward);
    panel.append(result,footer);
    // The fire page's result reads like the others: its gains below the fold say 向下阅读, and once
    // scrolled its top edge fades (on a 20:9 phone the 救人出巷 gains sat under the box with no sign of them).
    more(result,footer);
    for(const child of [...result.children]){
      if(child===receipt)fadeFire(child,0,1,265,690);
      else fireAnimate(child,[{opacity:0,clipPath:'inset(0 0 25% 0)'},{opacity:1,clipPath:'inset(0)'}],{duration:385,delay:360});
    }
    fireUnlock(forward,fadeFire(forward,0,1,230,820));
    fireLedger(root.querySelector('.story-stage-status'),v);
    return true;
  }

  function event(v,data){
    const art=data.art||eventArts[data.eventId];
    if(!art||!eligible(v)&&!(data.art&&!!window.KGameRules?.modern(v.rules)))return false;
    base(v,data,'event',art);
    if(data.eventId===fireScene){
      root.classList.add('fire-decision-scene');
      root.append(node('div',null,'fire-pressure'));
      fireRead();
    }else readEvent();
    return true;
  }
  // At a 人情 root both real choices are remembered along the road (leaving is not):
  // a small seal beside them. The button keeps the option's own name. (Not `remember`: that one keeps the reading place.)
  function sealRemembered(button,o){
    const remember=String(content?.context||'').startsWith('root:')&&o.action!==3&&window.KGamePursuit;
    const spoken=[o.detail,remember&&KGamePursuit.remember].filter(Boolean).join(' ');
    if(spoken)button.setAttribute('aria-description',spoken);
    if(!remember)return;
    button.setAttribute('aria-label',o.label);
    const mark=node('span',null,'story-stage-remember');mark.setAttribute('aria-hidden','true');
    mark.append(node('i','记'),document.createTextNode(KGamePursuit.remember));button.append(mark);
  }
  function readEvent(){
    const entering=!root.querySelector('.story-stage-content');
    root.classList.remove('choosing','has-selection');const p=section('story-stage-reading',entering),body=prose(content.body);p.append(body);
    const footer=node('footer');footer.append(action('查看选项',chooseEvent,'story-stage-forward'));p.append(footer);more(body,footer);
  }
  function chooseEvent(focusIndex){
    root.classList.add('choosing');root.classList.toggle('has-selection',selection!=null);const p=section('story-stage-decision',false),choices=node('nav',null,'story-stage-options');choices.setAttribute('aria-label','事件选择');
    if(content.context?.startsWith('echo:')){
      const prior=hooks.priorChoice?.(content.context);
      if(prior){
        const memory=node('p',null,'story-stage-memory');
        const brief=hooks.priorChoice(content.context,true);
        if(brief&&brief!==prior)memory.append(node('span',prior,'story-memory-full'),node('span',brief,'story-memory-brief'));
        else memory.textContent=prior;
        p.append(memory);
      }
    }
    content.options.forEach((o,i)=>{const b=action(o.label,e=>{selection=i;chooseEvent(e.detail===0?i:undefined);},'story-stage-option');sealRemembered(b,o);b.dataset.referenceAction='event-'+o.action;b.setAttribute('aria-pressed',String(selection===i));choices.append(b);});
    const detail=node('section',null,'story-stage-consequence');detail.setAttribute('aria-live','polite');
    let confirm;
    if(selection!=null){const o=content.options[selection];detail.append(node('h2',o.label));const effect=prose(o.detail||'离开此处，继续赶路。','story-stage-effects');effect.setAttribute('aria-label','眼前的得失');detail.append(effect);confirm=action(o.previewCard?'查看本牌':'确认选择',o.run,'story-stage-confirm');confirm.dataset.storyConfirm=String(o.action);confirm.setAttribute('aria-description',[o.label,o.detail].filter(Boolean).join(' '));}
    else detail.append(node('p','点选一项，细看眼前的得失。','story-stage-prompt'));
    const footer=node('footer');footer.append(selection!=null?action('返回选项',()=>{selection=null;chooseEvent();},'story-stage-back'):action('重读此事',readEvent,'story-stage-back'));if(confirm)footer.append(confirm);p.append(choices,detail,footer);
    if(Number.isInteger(focusIndex))detail.querySelector('[tabindex]')?.focus({preventScroll:true});
  }
  function passage(v,data){
    if(!eligible(v))return false;
    const first=data.id===1&&!v.continuity.replay&&data.art===KGameStoryStage.chenArt;
    const last=(data.id===5||v.phase==='Complete'&&v.won&&v.hp>0)&&data.art==='assets/journey/story-20261002/report-victory-v2.png';
    if(!first&&!last)return false;
    base(v,data,'passage',KGameStoryStage.passageArt(v,data));
    content.pages=data.id?KGameContinuity.passagePages(data.body):String(data.body).split('\n').filter(Boolean);
    // Older bookmarks were keyed by the same pages with no internal line breaks.
    const readingText=content.pages.map(text=>text.replaceAll('\n','')).join('\n');
    pageKey=[v.seed,v.act,v.floor,data.title,readingText].join(':');
    try{pageIndex=Math.max(0,Math.min(content.pages.length-1,JSON.parse(localStorage.getItem(readingKey())||'{}')[pageKey]||0));}catch{}
    readPassage();return true;
  }
  function readPassage(turn=false){
    // Only entering a scene warrants a fade. Keep text and controls visible on turns.
    const p=section('story-stage-reading',!turn);p.append(prose(content.pages[pageIndex]));
    const footer=node('footer'),prev=action('上一页',()=>{pageIndex--;remember();readPassage(true);},'story-stage-back');prev.disabled=pageIndex===0;
    const last=pageIndex===content.pages.length-1,next=action(last?content.button:'继续',()=>{if(last){remember(0);content.next();}else{pageIndex++;remember();readPassage(true);}},'story-stage-forward');next.dataset.storyNext='';
    footer.append(prev,node('span',(pageIndex+1)+' / '+content.pages.length,'story-stage-page'),next);p.append(footer);
  }
  function result(v,data){
    if(!eligible(v)||!eventArts[data.eventId])return false;
    if(fireResult(v,data))return true;
    base(v,data,'result',eventArts[data.eventId]);const p=section('story-stage-reading',false);
    const body=prose(data.body);body.setAttribute('aria-label','选择结果');
    if(data.choice)body.prepend(node('h2',data.choice));
    const names=new Set((data.goods||[]).map(g=>g.name)),lines=(data.lines||[]).filter(line=>![...names].some(name=>line==='获得 '+name||line==='获得旧物 '+name));
    if(lines.length)body.append(node('p',lines.join('　'),'story-stage-receipt'));
    // Many reference objects still share unrelated legacy miniatures. This scene
    // receipt keeps the actual name/effect, without presenting a false object.
    for(const g of data.goods||[]){const entry=node('div',null,'story-stage-good');entry.append(node('strong',g.name),node('p',g.description));body.append(entry);}
    p.append(body);const footer=node('footer');footer.append(action('继续上路',data.next,'story-stage-forward'));p.append(footer);more(body,footer);return true;
  }
  function hide(toResult=false){if(toResult&&mode==='event'&&root.classList.contains('fire-decision-scene'))return;fireCancelAnimations();fireControls=null;moreWatch?.disconnect();root.hidden=true;root.replaceChildren();mode='';model=null;}
  function cancel(){if(mode==='event'&&root.classList.contains('choosing')){if(root.classList.contains('fire-decision-scene'))fireRead(true);else{selection=null;readEvent();}return true;}return false;}
  function controls(){if(root.hidden)return [];const frame=shell.getBoundingClientRect();return [...root.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label')||b.textContent,id:b.dataset.referenceAction,x:(r.x-frame.x)*1280/frame.width,y:(r.y-frame.y)*720/frame.height,width:r.width*1280/frame.width,height:r.height*720/frame.height,disabled:b.disabled};});}
  return {event,passage,result,hide,cancel,controls,get active(){return !root.hidden;}};
};
// One anonymous back view leaves the ending open to the player's imagination.
window.KGameStoryStage.endingArt = () => 'assets/journey/ending-gpt4k-20261110/scroll-delivered.png';
window.KGameStoryStage.chenArt = 'assets/journey/scene-style-20261110/chen-handoff.png';
window.KGameStoryStage.eventArts = {
  act1_child_in_embers:'assets/journey/fire-gpt4k-20261111/fire-family.png',
  act2_overturned_caravan:"assets/journey/ambush-20261214/caravan.webp",
  echo_school_fellowship:"assets/journey/encounters-20270102/school-manual.png",
  echo_school_divided:"assets/journey/art-refresh-20261013/echo_school_divided.png",
  echo_informer_allies:"assets/journey/polish-20270101/under-counter.png",
  act1_teahouse_poison:"assets/journey/s6-content-20261111/school-root.png",
  act3_informer_confession:"assets/journey/ambush-20261214/kiln.webp",
  echo_family_shelter:"assets/journey/s6-content-20261111/potion-cart.png",
  echo_transport_joined:"assets/journey/s6-content-20261111/potion-cart.png",
  echo_family_distance:"assets/journey/s6-content-20261111/ruined-store.png",
  echo_transport_bargain:"assets/journey/s6-content-20261111/ruined-store.png",
  echo_informer_receipt:"assets/journey/s6-content-20261111/ruined-store.png",
  echo_transport_crossing:"assets/journey/s6-content-20261111/hidden-boxes.png",
  echo_informer_tracked:"assets/journey/s6-content-20261111/hidden-boxes.png",
  echo_school_closed:"assets/journey/s6-content-20261111/tea-stove.png",
  echo_family_watched:'assets/journey/identity-repair-20261110/watched-family.jpg'
};
window.KGameStoryStage.passageArt = (v,data) => {

  if((data.id===5||v.phase==='Complete'&&v.won&&v.hp>0)&&data.art==='assets/journey/story-20261002/report-victory-v2.png')return KGameStoryStage.endingArt(v.character);
  return data.art;
};
