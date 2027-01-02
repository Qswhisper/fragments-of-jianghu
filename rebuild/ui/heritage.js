/* The reference rules use the existing KGame paintings and entry components. */
window.KGameHeritage = (() => {
  const entry=document.querySelector('#entry-ui'),shell=document.querySelector('#game-shell');
  const A=G.render.assets;
  const paths=G.render.journeyEntry.paths;
  let frame=0,repaint=null;
  addEventListener('resize',()=>repaint?.());
  function place(node,x,y,w,h){Object.assign(node.style,{left:x/12.8+'%',top:y/7.2+'%',width:w/12.8+'%',height:h/7.2+'%'});entry.append(node);return node;}
  function label(text,cls,x,y,w,h){const node=document.createElement('div');node.className=cls;node.textContent=text;return place(node,x,y,w,h);}
  function button(text,cls,x,y,w,h,fn){const node=document.createElement('button');node.type='button';node.className=cls;node.setAttribute('aria-label',text);node.textContent=text;node.onclick=fn;return place(node,x,y,w,h);}
  function backdrop(mode){
    G.render.stylePreparation?.stop();
    cancelAnimationFrame(frame);entry.hidden=false;entry.replaceChildren();entry.className='cinematic-entry'+(mode==='menu'?' cinematic-menu':' reference-styles');
    Object.assign(entry.style,{inset:'0',width:'100%',height:'100%'});shell.dataset.entry=mode;
    const ctx=document.querySelector('#game-canvas').getContext('2d');
 

    const art=A.getImageEntry(paths[mode]),preview=mode==='menu'&&paths.preview&&A.getImageEntry(paths.preview);
    function paint(){
      G.render.worldViewport?.begin({scene:'entry',entry:mode});
      ctx.fillStyle='#101112';ctx.fillRect(0,0,1280,720);
      const image=art.loaded?paths[mode]:preview?.loaded?paths.preview:null;
      if(image)A.drawImageCover(ctx,image,0,0,1280,720);
      const shade=ctx.createLinearGradient(mode==='menu'?0:640,0,1280,0);
      shade.addColorStop(0,mode==='menu'?'#04060726':'#04060700');
      shade.addColorStop(mode==='menu'?.45:.5,mode==='menu'?'#04060700':'#04060719');
      shade.addColorStop(1,mode==='menu'?'#04060700':'#04060761');
      ctx.fillStyle=shade;ctx.fillRect(0,0,1280,720);
    }
    const refresh=()=>{if(repaint===refresh&&!entry.hidden&&shell.dataset.entry===mode)paint();};
    repaint=refresh;
    for(const source of [preview,art]){
      if(source&&!source.loaded&&!source.failed)source.image.addEventListener('load',refresh,{once:true});
    }
    paint();
  }
  function menu({saved,newRun,resume,settings,credits,quit,practice,special,sights}){
    if(window.KGAME_PRODUCT_MODE&&sights){
      // 见闻录 (story step 2, batch 4; shown once the cross-run store is there) joins the column under 再续前路.
      // On a phone with every entry present the column packs a little tighter so the last one stays on screen.
      const compact=document.querySelector('#game-canvas').getBoundingClientRect().width<900,tight=compact&&saved&&quit;
      backdrop('menu');label('江湖残卷','entry-title',78,compact?68:98,470,94);label('晚清背景策略卡牌游戏','entry-subtitle entry-version',88,compact?174:204,650,38);
      const first=button('踏入九城','entry-menu-button primary',82,compact?(tight?240:260):310,350,compact?(tight?76:80):62,newRun),arrow=document.createElement('span');arrow.className='cinematic-forward';arrow.setAttribute('aria-hidden','true');first.append(arrow);
      const step=compact?(tight?76:88):60,h=compact?(tight?72:80):48;let y=compact?(tight?324:348):386;
      if(saved){button('再续前路','entry-menu-button',82,y,350,compact?h:58,resume);y+=compact?step:92;}else if(!compact)y=414;
      for(const [name,cls,fn] of [['见闻录','entry-menu-button',sights],['设置','entry-menu-button',settings],['制作与鸣谢','entry-menu-button',credits],...(quit?[['退出游戏','entry-menu-button entry-quit',quit]]:[])]){button(name,cls,82,y,350,h,fn);y+=step;}
      return;
    }
    if(window.KGAME_PRODUCT_MODE){
      const compact=document.querySelector('#game-canvas').getBoundingClientRect().width<900;
      backdrop('menu');label('江湖残卷','entry-title',78,compact?68:98,470,94);label('晚清背景策略卡牌游戏','entry-subtitle entry-version',88,compact?174:204,650,38);
      const first=button('踏入九城','entry-menu-button primary',82,compact?260:310,350,compact?80:62,newRun),arrow=document.createElement('span');arrow.className='cinematic-forward';arrow.setAttribute('aria-hidden','true');first.append(arrow);
      if(saved)button('再续前路','entry-menu-button',82,compact?348:386,350,compact?80:58,resume);
      button('设置','entry-menu-button',82,compact?(saved?436:370):(saved?478:414),350,compact?80:48,settings);
      button('制作与鸣谢','entry-menu-button',82,compact?(saved?524:458):(saved?538:478),350,compact?80:48,credits);
      if(quit)button('退出游戏','entry-menu-button entry-quit',82,compact?(saved?612:546):(saved?598:542),350,compact?80:48,quit);
      return;
    }
    backdrop('menu');label('江湖残卷','entry-title',78,114,470,94);label('新行程','entry-subtitle entry-version',88,214,340,38);
    const first=button('踏入九城','entry-menu-button primary',82,350,350,62,newRun);const arrow=document.createElement('span');arrow.className='cinematic-forward';arrow.setAttribute('aria-hidden','true');first.append(arrow);
    if(saved)button('再续前路','entry-menu-button',82,425,350,62,resume);
    button('设置','entry-menu-button',82,saved?532:425,350,62,settings);
    button('制作与鸣谢','entry-menu-button',82,saved?612:500,350,62,credits);
  }
  function styles({options,selected,select,back,start,loadout,seed,ascension}){
    if(window.KGAME_PRODUCT_MODE&&options.length===4&&G.render.stylePreparation){
      cancelAnimationFrame(frame);
      repaint=null;
      return G.render.stylePreparation.show({options,selected,select,back,start,loadout,seed,ascension});
    }
    const four=options.length>3;
    backdrop('styles');label('选择流派','cinematic-heading',852,four?40:98,354,48);
    label('流派与起手招式','cinematic-kind',852,four?98:151,354,24);
    const step=options.length>2?82:88,top=four?126:options.length>2?174:192;
    const marker=label('','cinematic-selection',835,top+(options.length>2?29:19)+options.findIndex(s=>s.id===selected)*step,3,24);marker.setAttribute('aria-hidden','true');
    options.forEach((o,i)=>{const b=button('','entry-school'+(o.id===selected?' selected':''),852,top+i*step,354,options.length>2?82:76,()=>select(o.id));b.setAttribute('aria-label',o.name);b.setAttribute('aria-pressed',o.id===selected);b.dataset.style=o.id;const num=document.createElement('span');num.className='cinematic-number';num.textContent=String(i+1).padStart(2,'0');num.setAttribute('aria-hidden','true');const name=document.createElement('span');name.className='school-name';name.textContent=o.name;if(window.KGAME_PRODUCT_MODE){const choice=document.createElement('span');choice.className='school-choice';choice.append(num,name);b.append(choice);}else b.append(num,name);b.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();select(options[(i+1)%options.length].id,true);}};});
    const full=options.find(o=>o.id===selected).description,excerpt=four?full.split(/[，。]/)[0]+'…':options.length>2?(full.match(/^[^。]*。/)?.[0]||full):full;
    const detail=label(excerpt,'cinematic-detail',window.KGAME_PRODUCT_MODE?852:888,four?462:options.length>2?424:394,window.KGAME_PRODUCT_MODE?354:318,four?94:options.length>2?130:172);if(four)detail.style.lineHeight='1.65';
    button('起手招式 ↗','entry-loadout',860,616,168,72,loadout);
    const go=button('','entry-start',1048,612,158,72,start);go.setAttribute('aria-label','入城');go.innerHTML='<span class="cinematic-start-label">入城</span><span class="cinematic-forward" aria-hidden="true"></span>';
    button('返回','entry-back',58,40,142,46,back);
    button('行程种子','entry-seed',1048,558,158,40,seed);
  }
  function hide(){cancelAnimationFrame(frame);G.render.stylePreparation?.stop();entry.hidden=true;delete shell.dataset.entry;}
  function surface(view,preserveCanvas=false){
    hide();shell.dataset.phase=view?.phase||'';
    const phase=view?.phase,act=view?.act===3?5:view?.act||1;
    let path='assets/journey/entry-20261002/title-empty-v1.png';
    if(phase==='Map')path='assets/journey/route-20261003/act-'+act+'.png';
    else if(phase==='Shop'||phase==='FakeMerchant')path='assets/journey/redesign-20261005/shop-interior.png';
    else if(phase==='Rest')path=G.render.realisticJourney.art.idle;
    else if(phase==='Ancient')path=G.render.journeyArt.rewardArt(view)||G.render.journeyStory.paths.arrival;
    else if(phase==='Complete')path=G.render.journeyStory.paths[view.won?'victory':'defeat'];
    else if(phase==='CardReward'||phase==='RelicReward')path=G.render.journeyArt.rewardArt(view)||G.render.journeyArt.places['act'+act+'-street'].rewardPath;
    else if(phase==='Event')path=G.render.journeyStory.placeFor?.(view.eventInfo?.key)||G.render.journeyStory.paths.events[act-1];
    else if(phase==='CrystalSphere')path=G.render.journeyStory.placeFor?.('CRYSTAL_SPHERE')||path;
    shell.style.setProperty('--place-art',`url('/${path}')`);
    if(view&&view.phase!=='Combat'&&!preserveCanvas){
      const ctx=document.querySelector('#game-canvas').getContext('2d');ctx.fillStyle='#101112';ctx.fillRect(0,0,1280,720);
    }
  }
  function repaintEntry(){
    if(repaint)repaint();
    else if(shell.dataset.entry==='styles')G.render.stylePreparation?.repaint();
  }
  return {menu,styles,hide,surface,repaint:repaintEntry};
})();
