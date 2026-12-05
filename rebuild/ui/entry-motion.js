/* The product entrance shares the native painters and their existing controls. */
window.KGameEntryMotion=(()=>{
  const shell=document.getElementById('game-shell'),canvas=document.getElementById('game-canvas');
  const entry=document.getElementById('entry-ui'),pause=document.getElementById('open-pause');
  const {reduced}=window.KGameSceneHandoff;
  let pose=null,retired=null,gateWait=null,trace={};
  const ramp=(age,start,end)=>{
    const p=Math.max(0,Math.min(1,(age-start)/(end-start)));
    return p*p*(3-2*p);
  };
  const fade=(age,start,end)=>1-ramp(age,start,end);

  function begin(kind){
    pose={kind,age:0};trace={};shell.dataset.entryMotion=kind;
  }
  function hold(group,amount){
    trace[group]=amount;
    return amount;
  }
  function setAmount(element,name,value){
    if(!element)return;
    if(!retired.has(element)){
      retired.set(element,[element.style.opacity,element.style.getPropertyPriority('opacity')]);
      for(const effect of element.getAnimations()){
        if(effect instanceof CSSAnimation)effect.finish();
      }
    }
    element.style.setProperty('opacity',value,'important');
    hold(name,value);
  }
  function clear(){
    for(const [element,[opacity,priority]] of retired||[])element.style.setProperty('opacity',opacity,priority);
    retired=null;pose=null;trace={};
    delete shell.dataset.entryMotion;
  }
  function paddedSnapshot(){
    const frame=document.createElement('div'),layer=document.createElement('canvas');
    layer.width=canvas.width;layer.height=canvas.height;
    layer.getContext('2d').drawImage(canvas,0,0);
    const stage=canvas.getBoundingClientRect(),bounds=shell.getBoundingClientRect();
    frame.className='entry-motion-art';
    frame.inert=true;frame.setAttribute('aria-hidden','true');
    Object.assign(frame.style,{left:stage.left-bounds.left+'px',top:stage.top-bounds.top+'px',
      width:stage.width+'px',height:stage.height+'px'});
    frame.append(layer);
    shell.append(frame);
    return {frame,layer};
  }
  function animate(kind,duration,draw){
    begin(kind);
    const playing=pose;
    return new Promise(resolve=>{
      let previous=performance.now(),raf=0;
      const interrupt=()=>settle(false);
      function settle(completed){
        cancelAnimationFrame(raf);
        removeEventListener('resize',interrupt);
        document.removeEventListener('visibilitychange',interrupt);
        resolve(completed);
      }
      function frame(now){
        if(pose!==playing||reduced()){interrupt();return;}
        pose.age=Math.min(duration,pose.age+Math.min(34,Math.max(0,now-previous)));previous=now;
        draw(pose.age);
        if(pose.age>=duration)settle(true);else raf=requestAnimationFrame(frame);
      }
      addEventListener('resize',interrupt,{once:true});
      document.addEventListener('visibilitychange',interrupt,{once:true});
      draw(0);raf=requestAnimationFrame(frame);
    });
  }
  function styleAlpha(group,index=0){
    const {kind,age}=pose||{};
    if(group==='selection'){
      if(kind)hold(group,trace['row'+index]??1);
      return 1; // The marker is painted inside the selected row.
    }
    const key=group==='row'?'row'+index:group;
    let alpha=1;
    if(kind==='style-in'){
      alpha=['start','tools','back'].includes(group)?ramp(age,438,622):ramp(age,323,536);
    }
    if(kind==='gate-wait'){
      if(group==='back'||group==='tools')alpha=fade(age,0,162);
      if(group==='row'&&index!==pose.selected)alpha=1-.36*ramp(age,22,162);
    }
    if(kind==='gate-out'){
      alpha=fade(age,0,166);
      if(group==='row'){
        const chosen=index===pose.selected;
        const initial=pose.warmed&&!chosen ? .64 : 1;
        alpha=initial*fade(age,chosen?86:0,chosen?272:166);
      }
      if(group==='description')alpha=fade(age,86,272);
      if(group==='start')alpha=fade(age,30,166);
      if(pose.warmed&&['back','tools'].includes(group))alpha=0;
    }
    if(kind)return hold(key,alpha);
    return 1;
  }
  function selectedSchool(){
    return [...entry.querySelectorAll('[data-style]')].findIndex(button=>button.getAttribute('aria-pressed')==='true');
  }
  function waitForGate(){
    if(reduced()||!entry.classList.contains('street-preparation'))return null;
    const wait={selected:selectedSchool(),inert:entry.inert};
    gateWait=wait;entry.inert=true;
    wait.slow=setTimeout(()=>{if(gateWait===wait)shell.dataset.entryMotionDelay='true';},700);
    wait.promise=animate('gate-wait',162,()=>{
      pose.selected=wait.selected;G.render.stylePreparation.repaint();
    });
    return wait;
  }
  function endGateWait(wait){
    if(!wait||gateWait!==wait)return;
    clearTimeout(wait.slow);
    gateWait=null;
    delete shell.dataset.entryMotionDelay;
    clear();
    entry.inert=wait.inert;
    G.render.stylePreparation.repaint();
  }
  function storyGroups(){
    const story=document.getElementById('reference-story-stage');
    if(story&&!story.hidden){
      return {root:story,heading:story.querySelector('.story-stage-heading'),
        body:story.querySelector('.story-stage-prose'),forward:story.querySelector('.story-stage-content footer'),
        page:story.querySelector('.story-stage-status'),hint:null};
    }
    return {root:entry,heading:entry.querySelector('.cinematic-heading'),
      body:entry.querySelector('.cinematic-story-body'),forward:entry.querySelector('.entry-start'),
      page:null,hint:entry.querySelector('.product-prose-hint')};
  }
  async function present(styles,prepare,commit,cancelled){
    const waiting=styles?null:gateWait;
    let frame=null,savedArt=null,threshold=null,incomingRoot=null,incomingInert=false;
    const previousInert=waiting?.inert??entry.inert,pauseInert=pause.inert;
    retired=new Map();
    try{
      if(!waiting)begin(styles?'title-ready':'gate-ready');
      entry.inert=true;
      const [,waitCompleted]=await Promise.all([prepare(),waiting?.promise]);
      if(waiting){clearTimeout(waiting.slow);delete shell.dataset.entryMotionDelay;}
      if(cancelled())return;
      if(waitCompleted===false||reduced()){commit();return;}
      let departureComplete;
      if(styles){
        const buttons=[...entry.querySelectorAll('.entry-menu-button')];
        const title=entry.querySelector('.entry-title'),subtitle=entry.querySelector('.entry-subtitle');
        ({frame,layer:savedArt}=paddedSnapshot());
        frame.classList.add('beneath-interface');
        savedArt.style.transformOrigin='78% 59%';
        departureComplete=await animate('title-out',265,age=>{
          buttons.forEach((button,i)=>setAmount(button,i===0?'menuPrimary':'menu'+i,
            i===0?fade(age,43,185):fade(age,0,130)));
          const ink=fade(age,79,265);
          setAmount(title,'title',ink);
          setAmount(subtitle,'subtitle',ink);
          const scale=1+.037*ramp(age,0,265);
          savedArt.style.transform=`scale(${scale})`;
          hold('cameraApproach',scale);
        });
      }else{
        const selected=waiting?.selected??selectedSchool();
        departureComplete=await animate('gate-out',272,()=>{
          pose.selected=selected;pose.warmed=!!waiting;
          G.render.stylePreparation.repaint();
        });
      }
      if(cancelled())return;
      if(!departureComplete||reduced()){commit();return;}
      if(!frame)({frame,layer:savedArt}=paddedSnapshot());
      frame.classList.remove('beneath-interface');
      threshold=document.createElement('div');
      threshold.className='entry-motion-shadow';
      savedArt.before(threshold);
      // Arm the incoming painter before the product's real commit.
      begin(styles?'style-in':'gate-in');
      commit();
      if(styles){
        await animate('style-in',636,age=>{
          G.render.stylePreparation.repaint();
          const p=ramp(age,0,384),edge=-26+160*p;
          threshold.style.maskImage=`linear-gradient(97deg, transparent ${edge-24}%, #000 ${edge-3}%)`;
          savedArt.style.maskImage=`linear-gradient(97deg, transparent ${edge-20}%, #000 ${edge+21}%)`;
          savedArt.style.transform=`scale(${1.037+.018*p})`;
          hold('artReveal',p);
        });
      }else{
        const incoming=storyGroups();
        incomingRoot=incoming.root;
        incomingInert=incomingRoot.inert;
        incomingRoot.inert=true;pause.inert=true;
        if(incomingRoot!==entry){
          for(const animation of incomingRoot.querySelector('.story-stage-content')?.getAnimations()||[])animation.finish();
        }
        await animate('gate-in',805,age=>{
          const p=ramp(age,0,485),edge=-25+154*p;
          const shape='ellipse farthest-corner at 27% 63%';
          threshold.style.maskImage=`radial-gradient(${shape}, transparent ${edge-23}%, #000 ${edge-3}%)`;
          savedArt.style.maskImage=`radial-gradient(${shape}, transparent ${edge-13}%, #000 ${edge+19}%)`;
          savedArt.style.transform=`scale(${1+.058*p})`;
          threshold.style.transform=savedArt.style.transform;
          hold('artReveal',p);
          const prose=ramp(age,488,713),actions=ramp(age,568,790);
          setAmount(incoming.heading,'prologueTitle',prose);
          setAmount(incoming.page,'prologueStatus',prose);
          setAmount(incoming.body,'prologueBody',prose);
          setAmount(incoming.hint||entry.querySelector('.product-prose-hint'),'readingHint',actions);
          setAmount(incoming.forward,'prologueForward',actions);
          setAmount(pause,'pause',actions);
        });
      }
    }finally{
      frame?.remove();
      clear();
      if(waiting&&gateWait===waiting)gateWait=null;
      if(waiting)clearTimeout(waiting.slow);
      delete shell.dataset.entryMotionDelay;
      entry.inert=previousInert;pause.inert=pauseInert;
      if(incomingRoot&&incomingRoot!==entry)incomingRoot.inert=incomingInert;
      G.render.stylePreparation.repaint();
    }
  }
  return {styleAlpha,waitForGate,endGateWait,present,
    debug:()=>({kind:pose?.kind??null,age:pose?.age??null,trace:{...trace}})};
})();
