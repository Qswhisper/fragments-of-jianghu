/* Reuse the original stage, figures, materials and cards. Original scenes never
   load this adapter. Drawing, selection and impact geometry share these poses. */
G.render.referenceComposition={
  layout(L){if(!G.main?.getLayoutState?.().referenceCombat)return L;
    // The resting hand belongs to the lower edge; selected cards come fully up.
    L.handY=window.KGAME_MOBILE?474:535;
    if(!window.KGAME_MOBILE){
      // Keep the full seven-card fan and reserve a separate lane for the turn control.
      L.endTurn={x:1046,y:572,width:140,height:86};
      L.handSpreadLimit=636;
      L.limitHandAlways=true;
    }
    if(window.KGAME_MOBILE){
      const pile=L.drawPile;
      const touch=Math.ceil(44/Math.min(innerWidth/1280,innerHeight/720))+2;
      L.combatDetails={x:pile.x+pile.width+12,y:pile.y,width:Math.max(140,touch*2+10),height:pile.height};
    }
    // The 战况 and 旧物 plaques are retired. 旧物 open from the belt's relics and 战况 from the
    // round plaque; their corner beside the draw pile now holds a larger 体力 seal.
    const d=L.combatDetails;delete L.combatStatus;delete L.combatRelics;
    L.energySeal=window.KGAME_MOBILE?{x:d.x,y:d.y,width:112,height:d.height}:{x:108,y:596,width:84,height:84};
    L.roundPlaque=window.KGAME_MOBILE?{x:538,y:22,width:204,height:54}:{x:578,y:27,width:124,height:34};
    L.handEdgeDrop=4;
    L.handFanAngle=window.KGAME_MOBILE?.025:.045;
    L.handSelectedLift=18;
    L.handSelectedBottom=716;
    L.handStraightSelected=true;
    return L;
  },
  // Fixed to the middle of the formation, independent of attack motion,
  // recoil, facing, hand size and the number of surviving opponents.
  pincerVitals(){
    const mobile=!!window.KGAME_MOBILE;
    const frame=mobile?{x:444,y:348,width:352,height:66}:{x:486,y:432,width:268,height:48};
    const bar=mobile?{x:frame.x+16,y:frame.y+43,width:192,height:9}:
      {x:frame.x+12,y:frame.y+32,width:148,height:6};
    return {frame,bar};
  },
  inspectBox(box,foes){
    // Keep the card on the player's side, between the flanks when surrounded.
    let left=16,right=1264;
    for(const b of foes){
      if(b.enemy.refSide==='left')left=Math.max(left,b.baseX+b.width+16);
      else right=Math.min(right,b.baseX-16);
    }
    const center=Math.max(left+box.width/2,Math.min(640,right-box.width/2));
    const strip=document.querySelector('#prepared-actions:not([hidden])');
    let top=110,available=box.width;
    if(strip){
      const belt=strip.getBoundingClientRect(),canvas=document.querySelector('#game-canvas').getBoundingClientRect();
      if(canvas.width&&canvas.height){
        const gap=Math.max((belt.left-canvas.left)*1280/canvas.width-center,center-(belt.right-canvas.left)*1280/canvas.width);
        // Narrow the card by a few pixels for a close fit. For a wide queue use the space below it.
        if(gap>=box.width*.46+6)available=Math.min(box.width,Math.floor((gap-6)*2));
        else top=Math.max(top,Math.ceil((belt.bottom-canvas.top)*720/canvas.height)+10);
      }
    }
    // Leave the player's health line and the raised hand clear as well.
    const bottom=foes.some(b=>b.enemy.refSide)?G.render.referenceComposition.pincerVitals().frame.y-14:
      center-box.width/2<262?454:520;
    const height=Math.min(Math.round(box.height*available/box.width),bottom-top),width=Math.round(box.width*height/box.height);
    return {...box,x:Math.round(center-width/2),y:Math.max(top,Math.min(box.y,bottom-height)),width,height};
  },
  player(b,s){
    if(s?.referencePincer){
      // Leave the upper centre free for a prepared sequence when present.
      const queue=s.player?.chosenStyle==='combo'||s.referencePrepared?.capacity>0;
      const mobile=!!window.KGAME_MOBILE;
      // On short screens the queue and the strip leave room for a closer crop.
      // Portrait placement never changes the original area for dropping a card.
      const offset=mobile?(queue?24:-62):(queue?-6:-20);
      return {...b,x:b.x+285,y:b.y+offset,width:340,height:mobile&&queue?260:332,preparedAbove:queue,
        hitY:b.y+20,hitHeight:332};
    }
    return s?.referenceView&&s.combat.enemies.length>3?{...b,x:b.x-120}:b;
  },
  playerFlip(s,original){return s?.referencePincer&&s.referenceFacing===2?!original:original;},
  pincerEnemy(e){
    if(!e.refSide)return null;
    // Keep the top of the left intent below the belt and the bottom status above the player's HP.
    const mobile=!!window.KGAME_MOBILE,x=e.refSide==='left'?128:876;
    const y=mobile?131:100,height=mobile?276:348,intentY=mobile?121:66;
    return {x,y,width:280,height,z:y+height,hitX:x,hitY:intentY-6,hitWidth:280,
      hitHeight:y+height-intentY+6,captionWidth:230,intentY,slotRole:'front'};
  },
  enemies(count){
    const mobile=!!window.KGAME_MOBILE;
    // Unequal scale and ground planes form foreground pairs and a quieter rear
    // rank. All figures retain uniform source scaling and their original matte.
    const pc={
      4:[[540,106,200,410],[738,168,280,512],[930,102,205,428],[1132,150,278,504]],
      5:[[492,102,180,398],[650,144,210,440],[840,154,270,512],[1008,82,190,402],[1165,132,226,480]],
      6:[[476,104,182,398],[618,142,206,452],[760,160,244,506],[902,84,188,402],[1044,146,238,494],[1184,112,188,440]]
    },touch={
      4:[[498,100,224,392],[716,140,270,440],[934,84,220,388],[1140,122,268,440]],
      5:[[488,74,172,354],[648,148,188,392],[812,128,242,438],[984,68,176,350],[1162,112,220,418]],
      6:[[476,84,168,354],[618,144,180,410],[760,124,214,444],[902,64,166,362],[1044,124,208,438],[1184,80,180,386]]
    };
    const rows=(mobile?touch:pc)[Math.min(count,6)];
    return rows.map(([center,y,width,bottom],i)=>{
      const left=i?(rows[i-1][0]+center)/2:416,right=i+1<rows.length?(center+rows[i+1][0])/2:1256;
      const intentY=mobile?Math.max(center>508&&center<774?138:48,y-38):undefined;
      const hitTop=mobile?intentY-30:y-13;
      return {x:center-width/2,y,width,height:bottom-y,z:bottom,
        hitX:left+3,hitY:hitTop,hitWidth:right-left-6,hitHeight:bottom-hitTop,
        captionWidth:Math.min(190,right-left-18),intentY,
        slotRole:bottom>=(mobile?410:470)?'front':'rear'};
    });
  }
};

/* Presentation-only handoffs. Prepare art before replacing the outgoing scene. */
window.KGameSceneHandoff=(()=>{
  const shell=document.querySelector('#game-shell'),canvas=document.querySelector('#game-canvas');
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  const width=1280,height=720;
  const eventInk='linear-gradient(90deg,#15120f,#0d0e0e 78%)',sceneInk='#0b0f12';
  const sceneEasing='cubic-bezier(.333,0,.667,1)';
  let layer=null,eventShadow=null,returnPaper=null,rewardFade=null;
  let animation=null,dialogFade=null,finishPaper=null,spoils=null,serial=0,phase='idle',staged=false;
  const reduced=()=>preference.matches||document.hidden||G.render.journeyMotion.disabled();
  function smooth(progress){
    const t=Math.max(0,Math.min(1,progress));
    return t*t*(3-2*t);
  }
  function releaseDialog(){
    if(!dialogFade)return;
    dialogFade.effect.target.classList.remove('scene-handoff-cover');
    dialogFade.cancel();dialogFade=null;
  }
  function cancel(){
    serial++;const previous=animation;animation=null;previous?.cancel();
    finishPaper?.();spoils=null;releaseDialog();phase='idle';staged=false;rewardFade=null;
    returnPaper?.remove();returnPaper=null;eventShadow?.remove();eventShadow=null;
    if(layer){layer.hidden=true;layer.style.opacity='0';layer.style.background=sceneInk;layer.style.willChange='';}
  }
  function finish(){if(phase==='reveal')cancel();else{finishPaper?.();spoils=null;animation?.finish();dialogFade?.finish();}}
  function surface(){if(!layer){layer=document.createElement('div');layer.className='reference-scene-handoff';layer.setAttribute('aria-hidden','true');layer.inert=true;Object.assign(layer.style,{position:'absolute',inset:'0',background:'#0b0f12',opacity:'0',zIndex:'14',pointerEvents:'none'});shell.append(layer);}layer.hidden=false;return layer;}
  function fade(from,to,duration,easing='ease-in-out',focus){
    const target=surface();target.style.opacity=String(from);
    const timing={duration,easing,fill:'forwards'};
    let edge;
    if(focus){
      eventShadow.style.maskImage=`radial-gradient(ellipse 74% 90% at ${focus},transparent,#000)`;
      eventShadow.style.opacity=String(.30*from);
      edge=eventShadow.animate([{opacity:.30*from},{opacity:.30*to}],timing);
    }
    return new Promise(resolve=>{const a=target.animate([{opacity:from},{opacity:to}],timing);animation=a;let done=false;
      const settle=()=>{if(done)return;done=true;clearTimeout(timer);
        if(animation===a){target.style.opacity=String(to);if(edge)eventShadow.style.opacity=String(.30*to);animation=null;a.cancel();}
        edge?.cancel();resolve();
      };
      const timer=setTimeout(settle,duration+150);a.finished.then(settle,settle);
    });
  }
  function prepareEventVeil(){
    const target=surface();
    target.style.background=eventInk;target.style.willChange='opacity';
    eventShadow=target.cloneNode(false);
    eventShadow.className='reference-event-shadow';
    target.before(eventShadow);
  }
  function playReturn(duration,paint){
    return new Promise(resolve=>{
      const start=performance.now();
      let frame,timer;
      const interrupt=()=>settle(false);
      function settle(done){
        finishPaper=null;
        clearTimeout(timer);cancelAnimationFrame(frame);
        removeEventListener('resize',interrupt);
        resolve(done);
      }
      function next(now){
        if(reduced()){settle(false);return;}
        const elapsed=Math.min(duration,Math.max(0,now-start));
        paint(elapsed);
        if(elapsed===duration)settle(true);else frame=requestAnimationFrame(next);
      }
      finishPaper=interrupt;
      addEventListener('resize',interrupt,{once:true});
      timer=setTimeout(interrupt,duration+150);
      next(start);
    });
  }
  function captureStreet(){
    const street=document.createElement('canvas');
    street.className='reference-map-handoff';
    street.inert=true;
    street.setAttribute('aria-hidden','true');
    Object.assign(street.style,{inset:'0',width:'100%',height:'100%'});
    street.width=canvas.width;street.height=canvas.height;
    street.getContext('2d').drawImage(canvas,0,0);
    shell.append(street);
    return street;
  }
  async function returnToMap(draw,commit,token){
    phase='reward-exit';
    const retired=await playReturn(150,elapsed=>{
      rewardFade={content:1-smooth(elapsed/117),ledger:1-smooth((elapsed-50)/100)};
      draw();
    });
    if(token!==serial)return;
    if(retired)returnPaper=captureStreet();
    rewardFade=null;phase='commit';commit();
    if(!returnPaper||reduced()){cancel();return;}
    phase='reveal';
    playReturn(283,elapsed=>{
      // Draw the new map underneath, so its canvas and text share the same edge.
      const edge=100-154*smooth(elapsed/283);
      returnPaper.style.maskImage=`linear-gradient(169deg,#000 ${edge}%,transparent ${edge+54}%)`;
    }).then(()=>{if(token===serial)cancel();});
  }
  function revealBattlefield(map,battle,commit){
    const selected=map?.nodes?.find(node=>node.id===map.previewNodeId);
    if(!selected||!battle?.combat||!G.render.assets.getImageEntry(G.render.journeyArt.place(battle).path).loaded)return false;
    const here=map.nodes.find(node=>node.id===map.currentNodeId);
    const bounds=shell.getBoundingClientRect(),screen=canvas.getBoundingClientRect();
    if(!screen.width||!screen.height)return false;

    const overlay=document.createElement('div'),paper=document.createElement('div');
    overlay.className='reference-map-handoff';
    overlay.inert=true;
    overlay.setAttribute('aria-hidden','true');
    Object.assign(overlay.style,{left:screen.left-bounds.left+'px',top:screen.top-bounds.top+'px',
      width:screen.width+'px',height:screen.height+'px'});
    paper.className='reference-map-paper';
    paper.style.transformOrigin=(selected.x/width*100)+'% '+(selected.y/height*100)+'%';
    const sheet=G.render.canvasUtils.createLayer(width,height,canvas.renderScale||1);
    sheet.getContext('2d').drawImage(canvas,0,0,width,height);
    paper.append(sheet);
    const prose=shell.querySelector('#reference-scene-prose.map-prose');
    if(prose){
      const note=document.createElement('div'),style=getComputedStyle(prose);
      Object.assign(note.style,{position:'absolute',overflow:'hidden',whiteSpace:'pre-wrap',textWrap:'pretty',
        fontFamily:style.fontFamily,fontSize:style.fontSize,lineHeight:style.lineHeight,color:style.color,
        left:style.left,top:style.top,width:style.width,height:style.height});
      note.textContent=prose.textContent;
      paper.append(note);
      note.scrollTop=prose.scrollTop;
    }
    overlay.append(paper);
    shell.append(overlay);
    const goesLeft=selected.x<=(here?.x??width/2);
    // The real battlefield paints once, at its final density, under the retiring
    // map. Its entrance runs alongside the paper, including on slower WebViews.
    phase='commit';
    try{commit();}catch(error){overlay.remove();throw error;}
    phase='paper';
    return new Promise(resolve=>{
      const duration=186;
      const lift=paper.animate([{opacity:1,transform:'none'},
        {opacity:0,transform:'translate('+(goesLeft?4.7:-4.7)+'%,2.6%) scale(1.045)'}],
        {duration,easing:'ease-in-out',fill:'forwards'});
      let timer,done=false;
      const settle=()=>{
        if(done)return;
        done=true;
        finishPaper=null;
        clearTimeout(timer);
        lift.cancel();
        overlay.remove();
        removeEventListener('resize',settle);
        resolve(true);
      };
      finishPaper=settle;
      addEventListener('resize',settle,{once:true});
      timer=setTimeout(settle,duration+100);
      lift.finished.then(settle,settle);
    });
  }
  function beginSpoils(source){
    if(source?.battle?.combat?.result!=='victory'||!source.art||!G.render.assets.getImageEntry(source.art).loaded)return false;
    const buffers=G.render.canvasUtils,context=canvas.getContext('2d');
    const outgoing=buffers.createLayer(width,height,buffers.density(context));
    G.render.realisticCombat.stage(outgoing.getContext('2d'),source.battle,{lighting:false});
    spoils={outgoing,incoming:null};
    return true;
  }
  function spoilsAge(){
    if(!spoils)return null;
    const age=G.render.sceneEntry.elapsed('reward');
    if(age===null||age>=240||reduced()){spoils=null;return null;}
    return age;
  }
  function spoilsFade(delay,duration){
    const age=spoilsAge();
    return age===null?1:smooth((age-delay)/duration);
  }
  function paintSpoils(context,state){
    const age=spoilsAge();
    if(age===null)return null;
    if(!spoils.incoming){
      const buffers=G.render.canvasUtils;
      spoils.incoming=buffers.createLayer(width,height,buffers.density(context));
      G.render.realisticCombat.stage(spoils.incoming.getContext('2d'),state);
    }
    const alpha=smooth(age/220);
    context.drawImage(spoils.outgoing,0,0,width,height);
    context.save();
    context.globalAlpha*=alpha;
    context.drawImage(spoils.incoming,0,0,width,height);
    context.restore();
    return alpha;
  }
  async function run(from,to,prepare,commit,options={}){
    // Illustrated canvas pages already own their bridge, paper and figures.
    // The ink veil also carries the complete map and room between them.
    cancel();const token=serial,join=from!==to&&!reduced()&&!options.sceneMotion;
    const {placeDip,eventDip,rewardReturn}=options,dip=placeDip||eventDip;
    const shade=dip?1:to==='Complete'?.92:.80,easing=dip?sceneEasing:undefined;
    const cover=eventDip?(from==='Map'?167:183):placeDip?100:96;
    const reveal=eventDip?(to==='Event'?233:200):placeDip?150:176;
    const focal=page=>page==='Event'?'28% 52%':'68% 55%';
    try{
      const closing=window.KGameClosingMotion;
      if(closing&&options.narrative){
        phase='narrative';staged=true;
        await closing.narrative(options.narrative,prepare,()=>{
          phase='commit';
          try{commit();}finally{phase='narrative';}
        },()=>token!==serial);
        if(token===serial)phase='idle';
        return;
      }
      if(join&&closing&&options.chapter){
        phase='chapter';
        await closing.chapter(options.chapter,prepare,commit,()=>token!==serial);
        if(token===serial)phase='idle';
        return;
      }
      const entryMotion=window.KGameEntryMotion;
      if(join&&entryMotion&&(from==='menu'&&to==='styles'||from==='styles'&&to==='Ancient')){
        phase='entry';
        await entryMotion.present(to==='styles',prepare,commit,()=>token!==serial);
        if(token===serial)phase='idle';
        return;
      }
      phase='prepare';
      staged=!!(dip||rewardReturn);
      if(placeDip&&join)surface().style.willChange='opacity';
      if(eventDip&&join)prepareEventVeil();
      const incoming=await prepare();
      if(token!==serial)return;
      if(options.rewardDecline&&!reduced()){
        // Retire only the pictured candidates; the battlefield and unclaimed loot stay.
        const {slots,draw}=options.rewardDecline,density=canvas.width/width;
        const cards=slots.map(b=>{const c=document.createElement('canvas');c.width=Math.ceil(b.width*density);c.height=Math.ceil(b.height*density);c.getContext('2d').drawImage(canvas,b.x*density,b.y*density,b.width*density,b.height*density,0,0,c.width,c.height);return{b,c};});
        rewardFade={content:0,ledger:1};phase='reward-exit';draw();returnPaper=captureStreet();
        const brush=returnPaper.getContext('2d');
        await playReturn(350,age=>{brush.clearRect(0,0,returnPaper.width,returnPaper.height);const t=smooth(age/350);for(const {b,c} of cards){brush.save();brush.globalAlpha=1-t;brush.drawImage(c,(b.x+(620-b.x)*t)*density,(b.y+65*t)*density,b.width*(1-.35*t)*density,b.height*(1-.2*t)*density);brush.restore();}});
        returnPaper.remove();returnPaper=null;rewardFade=null;if(token!==serial)return;
      }
      if(rewardReturn&&!reduced()){
        await returnToMap(rewardReturn,commit,token);
        return;
      }
      if(join&&!reduced()){
        // Keep the outgoing scene visible while the incoming art decodes.
        // Loading time must not become an extra hold behind an opaque veil.
        phase='cover';
        if(options.coverDialog?.open){
          // A modal sits above the scene veil in the browser's top layer.
          options.coverDialog.classList.add('scene-handoff-cover');
          dialogFade=options.coverDialog.animate([{opacity:1},{opacity:.12}],{duration:96,easing:'ease-in-out',fill:'forwards'});
          dialogFade.finished.catch(()=>{});
        }
        await fade(0,shade,cover,easing,eventDip?focal(from):undefined);
      }else if(options.sceneMotion&&!reduced()){
        const movedPaper=from==='Map'&&to==='Combat'&&await revealBattlefield(options.map,incoming,commit);
        if(token!==serial)return;
        if(movedPaper){phase='idle';return;}
        const blendsSpoils=from==='Combat'&&to==='RelicReward'&&beginSpoils(options.spoils);
        if(blendsSpoils)phase='commit';
      }
      if(token!==serial)return;
      if(staged)phase='commit';
      commit();
      releaseDialog();
      if(reduced()){cancel();return;}
      if(!join){phase='idle';return;}
      phase='reveal';fade(shade,0,reveal,easing,eventDip?focal(to):undefined).then(()=>{if(token===serial)cancel();});
    }catch(error){if(token===serial)cancel();throw error;}
  }
  // Settling decoration does not consume the click/drag or add an action.
  shell.addEventListener('pointerdown',()=>{if(phase==='reveal')finish();},{capture:true});
  document.addEventListener('keydown',()=>{if(phase==='reveal')finish();},{capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
  preference.addEventListener('change',()=>{if(preference.matches)finish();});
  return {run,cancel,reduced,paintSpoils,spoilsFade,
    covering:()=>phase==='cover'||phase==='commit',
    settlingScene:()=>staged&&phase==='commit',
    holdingFrame:()=>staged&&(phase==='cover'||phase==='reveal'||phase==='reward-exit'),
    rewardDeparture:()=>rewardFade,
    debug:()=>({active:phase!=='idle',phase,spoils:!!spoils,layerCount:layer?1:0})};
})();
