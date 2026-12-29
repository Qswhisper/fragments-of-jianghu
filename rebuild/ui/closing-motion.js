/* Product chapter and ledger handoffs use the native atlas and report dialog. */
window.KGameClosingMotion=(()=>{
  const shell=document.getElementById('game-shell'),canvas=document.getElementById('game-canvas');
  const pause=document.getElementById('open-pause');
  const reduced=()=>KGameSceneHandoff.reduced();
  let phase=null,age=0,trace={},chapterAlpha={},contactAlpha={},rewardAlpha=1;
  const smooth=(time,start,end)=>{
    const n=Math.max(0,Math.min(1,(time-start)/(end-start)));
    return n*n*(3-2*n);
  };

  function track(nodes){
    return [...new Set(nodes.filter(Boolean))].map(node=>({
      node,opacity:node.style.opacity,priority:node.style.getPropertyPriority('opacity'),inert:node.inert
    }));
  }
  function restore(entries){
    for(const {node,opacity,priority,inert} of entries){
      node.style.setProperty('opacity',opacity,priority);
      node.inert=inert;
    }
  }
  function set(node,group,amount){
    if(!node)return;
    node.style.setProperty('opacity',amount,'important');
    trace[group]=amount;
  }
  function finishCss(node){
    for(const animation of node?.getAnimations()||[]){
      if(Number.isFinite(animation.effect?.getTiming().iterations))animation.finish();
    }
  }
  function play(name,duration,paint,dialog){
    phase=name;age=0;trace={};shell.dataset.closing=name;
    paint(0);
    return new Promise(resolve=>{
      let previous=performance.now(),raf=0;
      const interrupt=()=>settle(false);
      function settle(completed){
        cancelAnimationFrame(raf);
        removeEventListener('resize',interrupt);
        document.removeEventListener('visibilitychange',interrupt);
        dialog?.removeEventListener('close',interrupt);
        resolve(completed);
      }
      function next(now){
        if(reduced()||dialog&&!dialog.open){interrupt();return;}
        age=Math.min(duration,age+Math.min(40,Math.max(0,now-previous)));
        previous=now;
        paint(age);
        if(age>=duration)settle(true);else raf=requestAnimationFrame(next);
      }
      addEventListener('resize',interrupt,{once:true});
      document.addEventListener('visibilitychange',interrupt,{once:true});
      dialog?.addEventListener('close',interrupt,{once:true});
      raf=requestAnimationFrame(next);
    });
  }
  function end(){
    phase=null;trace={};chapterAlpha={};contactAlpha={};rewardAlpha=1;
    delete shell.dataset.closing;
  }
  function currentPassage(){
    const story=document.querySelector('#reference-story-stage.passage:not([hidden])');
    if(story){
      return {root:story,heading:story.querySelector('.story-stage-heading'),body:story.querySelector('.story-stage-prose'),
        forward:story.querySelector('footer'),hint:null,section:story.querySelector('.story-stage-content')};
    }
    const root=document.querySelector('#entry-ui.cinematic-passage:not([hidden])');
    return {root,heading:root?.querySelector('.cinematic-heading'),body:root?.querySelector('.cinematic-story-body'),
      forward:root?.querySelector('.entry-start'),hint:root?.querySelector('.product-prose-hint')};
  }
  function departing({root,heading,body,forward,hint,section}){
    const saved=track([root,heading,body,forward,hint,pause]);
    for(const {node} of saved)finishCss(node);
    finishCss(section);
    if(root)root.inert=true;
    pause.inert=true;
    return {saved,draw(time){
      const action=1-smooth(time,0,145);
      const words=1-smooth(time,48,222);
      set(forward,'outAction',action);
      set(hint,'outHint',action);
      set(pause,'outMenu',action);
      set(heading,'outHeading',words);
      set(body,'outBody',words);
    }};
  }
  function snapshot(){
    const frame=document.createElement('div'),printed=document.createElement('canvas'),shade=document.createElement('div');
    frame.className='closing-chapter-snapshot';frame.inert=true;frame.setAttribute('aria-hidden','true');
    shade.className='chapter-shadow';
    printed.width=canvas.width;printed.height=canvas.height;
    printed.getContext('2d').drawImage(canvas,0,0);
    frame.append(shade,printed);
    const box=canvas.getBoundingClientRect(),bounds=shell.getBoundingClientRect();
    Object.assign(frame.style,{left:box.left-bounds.left+'px',top:box.top-bounds.top+'px',
      width:box.width+'px',height:box.height+'px'});
    shell.append(frame);
    return {frame,printed,shade};
  }
  const narratives={
    contact:{tint:'#1f1b16',out:290,in:575},
    receipt:{tint:'#1d1e19',out:280,in:620},
    atlas:{tint:'#40372a',out:190,in:520},
    chapterTwo:{tint:'#22201b',out:235,in:650},
    chapterThree:{tint:'#1d2223',out:250,in:660},
    delivery:{tint:'#2a231a',out:285,in:690},
    defeat:{tint:'#171b1c',out:145,in:690},
  };
  function ink(tint){
    const veil=document.createElement('div');
    veil.className='closing-narrative-ink';
    veil.setAttribute('aria-hidden','true');
    veil.style.background=`radial-gradient(ellipse at 29% 53%,${tint},#141719)`;
    shell.append(veil);
    return veil;
  }
  function contactLayers(time,entering,duration){
    const heading=entering?smooth(time,132,392):1-smooth(time,35,218);
    const choices=entering?smooth(time,198,483):1-smooth(time,22,208);
    const action=entering?smooth(time,duration-185,duration):1-smooth(time,0,135);
    contactAlpha={heading,choices,action};
    Object.assign(trace,{contactHeading:heading,contactChoices:choices,contactAction:action});
  }
  async function narrative({kind,leavingContact=false,leavingCombat=false,draw},prepare,commit,cancelled){
    const timing=narratives[kind];
    await prepare();
    if(cancelled())return;
    if(reduced()){commit();return;}
    const old=currentPassage();
    const departure=departing(old);
    const layer=document.getElementById('reference-scene-controls');
    const panels=track([layer,old.root]);
    const veil=kind==='atlas'?null:ink(timing.tint);
    let bridge,incoming=[];
    try {
      if(layer)layer.inert=true;
      const leave=await play('narrative-'+kind+'-out',timing.out,time=>{
        // Keep the opening text on the paper until the scene itself recedes.
        departure.draw(kind==='contact'?smooth(time,95,timing.out)*220:(time/timing.out)*235);
        if(leavingContact)contactLayers(time,false,timing.out);
        if(kind==='delivery')rewardAlpha=1-smooth(time,0,195);
        if(veil)veil.style.opacity=smooth(time,leavingCombat?0:55,timing.out);
        if(leavingContact||kind==='delivery')draw();
      });
      if(cancelled())return;
      if(!leave||reduced()){commit();return;}
      if(kind==='atlas'){
        // Paper, route, notes, paging and menu are all present under the
        // outgoing frame. Revealing the frame exposes them as one surface.
        bridge=snapshot();
        bridge.frame.classList.add('closing-atlas-bridge');
        bridge.shade.style.background='radial-gradient(ellipse at 55% 66%,#6f5c40,#3c3427)';
        bridge.shade.style.zIndex='1';
        set(pause,'mapMenu',1);
        commit();
        draw();
        await play('narrative-atlas-in',timing.in,time=>{
          const reveal=smooth(time,0,timing.in);
          bridge.shade.style.opacity=String(.35*Math.sin(Math.PI*reveal));
          bridge.frame.style.opacity=String(1-reveal);
          trace.map=reveal;
        });
        return;
      }
      if(kind==='contact')contactLayers(0,true,timing.in);
      else contactAlpha={};
      commit();
      draw();
      const next=currentPassage();
      const nextLayer=document.getElementById('reference-scene-controls');
      incoming=track([next.root,next.heading,next.body,next.forward,next.hint,nextLayer]);
      for(const {node} of incoming)finishCss(node);
      finishCss(next.section);
      if(next.root)next.root.inert=true;
      if(nextLayer)nextLayer.inert=true;
      await play('narrative-'+kind+'-in',timing.in,time=>{
        const artEnd=kind==='defeat'?360:300;
        const action=smooth(time,timing.in-188,timing.in);
        const art=smooth(time,0,artEnd);
        veil.style.opacity=String(1-art);
        trace.art=art;
        set(next.heading,'heading',smooth(time,120,390));
        set(next.body,'body',smooth(time,225,timing.in-65));
        set(next.forward,'action',action);
        set(next.hint,'hint',action);
        set(pause,'menu',action);
        if(kind==='contact'){
          contactLayers(time,true,timing.in);
          draw();
        }
      });
    }finally{
      veil?.remove();
      bridge?.frame.remove();
      restore(incoming);
      restore(panels);
      restore(departure.saved);
      end();
      if(!cancelled())draw();
    }
  }
  async function chapter({id,draw},prepare,commit,cancelled){
    const intoSecond=id===2;
    // The third journey uses the original fifth atlas painting for the ferry.
    const atlasIndex=intoSecond?1:4;
    const atlas=G.render.journeyAtlas.paths[atlasIndex];
    const picture=G.render.assets.getImageEntry(atlas).image;
    await Promise.all([prepare(),picture.decode().catch(()=>{})]);
    if(cancelled())return;
    if(reduced()||!picture.naturalWidth){commit();return;}
    const outgoing=departing(currentPassage());
    let after=[],bridge;
    try{
      const departed=await play('chapter-out',230,outgoing.draw);
      if(cancelled())return;
      if(!departed||reduced()){commit();return;}
      bridge=snapshot();
      const mapParts=['mapRibbon','mapNotes','mapRoutes','mapPaging'];
      chapterAlpha=Object.fromEntries(mapParts.map(part=>[part,0]));
      commit();
      const routes=document.getElementById('reference-scene-controls');
      after=track([routes,pause]);
      // Pause is shared with the outgoing passage. Its original opacity comes
      // from the departure record, which is restored after these new elements.
      if(routes)routes.inert=true;
      await play('chapter-in',850,time=>{
        const paper=smooth(time,0,530),edge=-28+165*paper;
        const center=intoSecond?'33% 77%':'40% 83%';
        const shape='ellipse farthest-corner at '+center;
        bridge.shade.style.maskImage=`radial-gradient(${shape},transparent ${edge-26}%,#000 ${edge-7}%)`;
        bridge.printed.style.maskImage=`radial-gradient(${shape},transparent ${edge-20}%,#000 ${edge+20}%)`;
        trace.paper=paper;
        chapterAlpha.mapRibbon=smooth(time,462,665);
        chapterAlpha.mapNotes=smooth(time,508,721);
        chapterAlpha.mapRoutes=smooth(time,558,796);
        chapterAlpha.mapPaging=smooth(time,648,838);
        Object.assign(trace,chapterAlpha);
        set(pause,'mapMenu',chapterAlpha.mapRibbon);
        draw();
      });
    }finally{
      bridge?.frame.remove();
      restore(after);
      restore(outgoing.saved);
      end();
      if(!cancelled())draw();
    }
  }
  function show(dialog){
    dialog.showModal();
    dialog.querySelector('#dialog-content').scrollTop=0;
  }
  function focusReport(dialog){if(dialog.open)dialog.querySelector('#ledger-tab-0')?.focus({preventScroll:true});}
  function imageBox(view,frame,image){
    const ratio=Math.max(view.width/image.naturalWidth,view.height/image.naturalHeight);
    const width=image.naturalWidth*ratio,height=image.naturalHeight*ratio;
    return [view.left-frame.left+(view.width-width)/2,view.top-frame.top+(view.height-height)/2,width,height];
  }

  async function openLedger(dialog,artPath){
    const leaf=dialog.querySelector('.ledger-leaf'),heading=dialog.querySelector('header');
    if(!leaf||!heading||reduced()){show(dialog);focusReport(dialog);return;}
    const paper=G.render.assets.getImageEntry('assets/ui/combat_card_torn_rice_paper_gpt4ovip_transparent_01.png').image;
    const painting=G.render.assets.getImageEntry(artPath).image;
    const outgoing=departing(currentPassage());
    const close=heading.querySelector('#close-dialog'),tabs=leaf.querySelector('.ledger-tabs');
    const pages=leaf.querySelector('.ledger-pages'),verdict=dialog.querySelector('.ledger-outcome');
    const footer=dialog.querySelector('.ledger-footer');
    const saved=track([dialog,heading,close,tabs,pages,verdict,footer]);
    try{
      // Decode the existing paper while the ending still fills the frame.
      await Promise.allSettled([paper.decode(),painting.decode()]);
      if(reduced()||!painting.naturalWidth||!paper.naturalWidth){show(dialog);return;}
      const departed=shell.classList.contains('sealed-passage')||await play('ledger-out',230,outgoing.draw);
      if(!departed||reduced()){show(dialog);return;}
      const stage=canvas.getBoundingClientRect();
      dialog.style.setProperty('--closing-art',getComputedStyle(dialog).background);
      dialog.classList.add('closing-ledger');
      set(heading,'ledgerHeading',0);set(close,'ledgerClose',0);
      set(tabs,'ledgerTabs',0);set(pages,'ledgerPages',0);set(verdict,'ledgerVerdict',0);set(footer,'ledgerFooter',0);
      leaf.style.clipPath='inset(0 100% 0 0)';
      show(dialog);
      dialog.inert=true;
      const dialogBox=dialog.getBoundingClientRect();
      const before=imageBox(stage,dialogBox,painting),after=imageBox(dialogBox,dialogBox,painting);
      await play('ledger-in',895,time=>{
        const frame=smooth(time,38,327),paper=smooth(time,105,566),reframe=smooth(time,330,698);
        const [x,y,w,h]=before.map((value,i)=>value+(after[i]-value)*reframe);
        trace.ledgerArt=frame;
        trace.artReframe=reframe;
        dialog.style.setProperty('--closing-art-opacity',frame);
        dialog.style.setProperty('--closing-image-size',w+'px '+h+'px');
        dialog.style.setProperty('--closing-image-position',x+'px '+y+'px');
        dialog.style.setProperty('--closing-soft-edge',(6*(1-smooth(time,300,680)))+'%');
        dialog.style.setProperty('--closing-backdrop',smooth(time,305,695));
        dialog.style.setProperty('--closing-shadow',.8667*smooth(time,480,730));
        const edge=-7+116*paper;
        leaf.style.clipPath=`polygon(-3% -6%, ${edge-4}% -6%, ${edge+1.8}% 47%, ${edge+.7}% 63%, ${edge-2.2}% 106%, -3% 106%)`;
        leaf.style.setProperty('--closing-crease',edge+'%');
        leaf.style.setProperty('--closing-crease-opacity',smooth(time,118,219)*(1-smooth(time,464,574)));
        trace.leaf=paper;
        set(heading,'ledgerHeading',smooth(time,539,734));
        set(close,'ledgerClose',smooth(time,610,825));
        set(tabs,'ledgerTabs',smooth(time,509,708));
        set(pages,'ledgerPages',smooth(time,552,818));
        set(verdict,'ledgerVerdict',smooth(time,480,733));
        set(footer,'ledgerFooter',smooth(time,625,877));
      },dialog);
    }finally{
      restore(saved);
      restore(outgoing.saved);
      leaf.style.removeProperty('clip-path');
      leaf.style.removeProperty('--closing-crease');
      leaf.style.removeProperty('--closing-crease-opacity');
      for(const variable of ['backdrop','art','art-opacity','image-size','image-position','soft-edge','shadow']){
        dialog.style.removeProperty('--closing-'+variable);
      }
      dialog.classList.remove('closing-ledger');
      if(dialog.open)finishCss(dialog);
      end();
      focusReport(dialog);
    }
  }
  return {chapter,narrative,openLedger,openingMap:()=>Object.hasOwn(chapterAlpha,'mapRoutes'),
    alpha:part=>chapterAlpha[part]??1,
    rewardAlpha:()=>rewardAlpha,
    contactAlpha:part=>contactAlpha[part]??1,
    debug:()=>({active:!!phase,phase,age,trace:{...trace}})};
})();
