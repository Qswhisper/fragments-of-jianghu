/* Illustrated five-act atlas: geography, reachable choices and quiet future paths. */
(function(){
  'use strict';
  const W=G.render.woodcut,A=G.render.assets,M=G.render.journeyMaterials;
  const paths=Array.from({length:5},(_,i)=>'assets/journey/route-20261003/act-'+(i+1)+'.png');if(!window.KGAME_PRODUCT_MODE)paths.forEach(p=>A.getImageEntry(p));
  const titles={street:'街头交锋',elite:'强敌截杀',gate:'本卷关底',rest:'破庙歇脚',shop:'暗巷黑市',event:'途中奇遇',nemesis:'宿敌寻仇'};
  const shortTitles={street:'交锋',elite:'强敌',gate:'关底',rest:'破庙',shop:'黑市',event:'奇遇',nemesis:'宿敌'};
  // The purse is named as the HUD names it (铜钱 in the product); 程 is the leg, 站 the stop.
  const copy={street:'获胜后可取{currency}与招式。',elite:'强敌截杀，胜后可取旧物。',gate:'突破此关，进入下一程。',rest:'裹伤恢复气血，或精进一张招式。',shop:'购买招式与旧物，也可付费撤去旧招。',event:'看清每个选择的代价，再作决定。',nemesis:'旧敌带着交锋记忆追来。'};
  const nodeCopy=(type,state)=>(copy[type]||'').replace('{currency}',state.referenceCurrencyLabel||'大洋');
  const descriptions=['城门失守，沿街巷寻一条出城的路。','驿道烧尽，追兵沿着焦土压来。','租界灯火未熄，河岸仍有枪声。','铁轨把荒原分开，关卡层层封路。','江面就在前方，渡口是最后一道关。'];
 


  const stampPath='assets/ui/combat_card_red_stamp_gpt4ovip_transparent_02_cropped.png';if(!window.KGAME_PRODUCT_MODE)A.getImageEntry(stampPath);
  function pursuitSeal(ctx,x,y,size,alpha,glyph='缉'){
    const e=A.getImageEntry(stampPath);
    ctx.save();ctx.translate(x,y);ctx.rotate(glyph==='缉'?-.07:.06);ctx.globalAlpha*=alpha;
    ctx.shadowColor='rgba(40,14,8,.45)';ctx.shadowBlur=size*.12;ctx.shadowOffsetY=size*.04;
    if(e?.loaded&&!e.failed)ctx.drawImage(e.image,-size/2,-size/2,size,size*(e.image.height/e.image.width));
    else{ctx.fillStyle='#8f3326';ctx.fillRect(-size/2,-size/2,size,size);}
    // The cropped imprint has pale flecks at this scale. Keep the worn
    // edges, but give the small cut-out character a continuous ink ground.
    ctx.shadowColor='transparent';
    ctx.fillStyle='rgba(114,35,24,.86)';
    ctx.fillRect(-size*.41,-size*.41,size*.82,size*.82);
    const [fontFamily,weight]=G.type?G.type.seal(600,"'KGame Ink',serif"):["'KGame Ink',serif",600];
    G.render.ui.drawLabel(ctx,glyph,0,1,{size:size*.66,color:'#f4e5d3',align:'center',fontFamily,weight,shadow:false,opticalCenter:true});
    ctx.restore();
  }
  function symbol(ctx,type,x,y,color){
    ctx.save();ctx.translate(x,y);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.8;ctx.lineCap='round';
    const line=(a,b,c,d)=>{ctx.moveTo(a,b);ctx.lineTo(c,d);};ctx.beginPath();
    if(type==='street'||type==='elite'){line(-9,9,8,-9);line(-8,3,-2,9);line(9,9,-8,-9);line(8,3,2,9);if(type==='elite'){line(0,-15,0,-12);line(-14,0,-12,0);line(14,0,12,0);}}
    else if(type==='gate'){line(-11,11,-11,-7);line(11,11,11,-7);line(-14,-7,14,-7);line(-8,-11,8,-11);line(-3,11,-3,0);line(3,11,3,0);line(-3,0,3,0);}
    else if(type==='rest'){line(-13,-2,0,-10);line(0,-10,13,-2);line(-9,-2,9,-2);line(-7,-2,-7,10);line(7,-2,7,10);line(-11,10,11,10);}
    else if(type==='shop'){ctx.rect(-10,-5,20,15);line(-13,-5,-9,-11);line(-9,-11,9,-11);line(9,-11,13,-5);line(-4,10,-4,3);line(4,10,4,3);}
    else if(type==='cache'){
      ctx.lineWidth=2.3;ctx.rect(-14,-7,28,18);line(-14,-7,-9,-12);line(-9,-12,9,-12);line(9,-12,14,-7);
      line(-14,-1,-3,-1);line(3,-1,14,-1);ctx.rect(-3,-3,6,6);
    }else if(type==='meeting'){
      ctx.lineWidth=2.2;
      for(const side of [-1,1]){
        const x=side*7;ctx.moveTo(x+4,-6);ctx.arc(x,-6,4,0,Math.PI*2);
        ctx.moveTo(x-7,9);ctx.quadraticCurveTo(x, -5,x+7,9);
      }
    }else if(type==='chance'){
      ctx.lineWidth=3;ctx.moveTo(-7,-6);ctx.bezierCurveTo(-6,-16,11,-13,6,-3);
      ctx.quadraticCurveTo(5,-1,1,1);line(1,1,0,4);line(0,10,0,11);
    }else if(type==='event'){ctx.rect(-8,-11,16,22);line(-4,-5,4,-5);line(-4,0,4,0);line(-4,5,1,5);}
    else {ctx.arc(0,0,9,0,Math.PI*2);line(-13,0,-5,0);line(5,0,13,0);line(0,-13,0,-5);line(0,5,0,13);}
    ctx.stroke();ctx.restore();
  }
  // Keep the existing worn paper inside three distinct silhouettes. The
  // shape, ink drawing and caption each work without a colour distinction.
  function routeToken(ctx,n,available,current,done){
    const shape=new Path2D();
    if(n.referenceMark==='meeting')shape.arc(0,0,25,0,Math.PI*2);
    else if(n.referenceMark==='chance'){
      shape.moveTo(0,-29);shape.lineTo(28,-1);shape.lineTo(0,27);shape.lineTo(-28,-1);
    }else{
      shape.moveTo(-28,20);shape.lineTo(-28,-10);shape.lineTo(-18,-21);
      shape.lineTo(18,-21);shape.lineTo(28,-10);shape.lineTo(28,20);
    }
    shape.closePath();
    ctx.save();ctx.clip(shape);
    M.sheet(ctx,{x:-35,y:-35,width:70,height:70},{dark:available||current,
      tone:available?'#34372c':current?'#83432f':done?'#aaa087':'#d6c5a3'});
    ctx.restore();ctx.shadowColor='transparent';
    ctx.strokeStyle=available||current?'#d1b07a':'#675339';ctx.lineWidth=2.3;ctx.stroke(shape);
  }
  G.scenes.map.render=function(state,ctx){
    const review=!!state.map?.referenceReadOnly;
    if(!review&&G.journeyPassage?.active(state)){G.render.journeyOpening.renderPassage(state,ctx);return;}
    const m=state.map,nodes=m.nodes,reachable=m.reachableNodeIds,visited=m.visitedNodeIds,act=Math.max(1,Math.min(5,m.actNumber||1));
    const closing=review?null:window.KGameClosingMotion;
    function layer(name,draw){
      const opacity=closing?.alpha(name)??1;
      if(opacity===1){draw();return;}
      if(opacity===0)return;
      ctx.save();
      ctx.globalAlpha*=opacity;
      try{draw();}finally{ctx.restore();}
    }
    ctx.fillStyle='#b3a58c';ctx.fillRect(0,0,1280,720);W.image(ctx,paths[act-1],{x:0,y:0,width:1280,height:720},true);
    ctx.fillStyle=state.referenceView?'#d9c9a768':'#c8b89b38';ctx.fillRect(310,82,970,638);
    const wash=ctx.createLinearGradient(0,0,1280,0);wash.addColorStop(0,'#c9b99de6');wash.addColorStop(.23,'#c9b99d80');wash.addColorStop(.36,'#c9b99d00');ctx.fillStyle=wash;ctx.fillRect(0,0,1280,720);
 
    if(!review&&!M.barOn?.())layer('mapRibbon',()=>{
      ctx.fillStyle='#222920';ctx.fillRect(0,0,1280,82);W.text(ctx,m.actTitle,40,39,29,'#d9c8ac','left',600,true);
      const p=state.player;
      M.ledger(ctx,state,{x:690,y:15,width:500,compact:true});
    });
    const phone=!!window.KGAME_MOBILE;
    let focus;
    layer('mapNotes',()=>{
 
      const road=review||M.barOn?.(),noteY=road?136:130;
 

      const leg=state.referenceView&&act===5?3:act,warrant=state.referenceView&&window.KGameAscension?window.KGameReference?.getAscension?.()||0:0;
      if(road){const roadText='第'+['一','二','三','四','五'][leg-1]+'程',size=phone?34:32;M.ink(ctx,roadText,42,90,size,'#30261b','left','display');
        if(warrant){const [family,weight]=G.type?.title(size,600,"'KGame Ink',serif",'display')||["'KGame Ink',serif",600];ctx.save();ctx.font=weight+' '+size+'px '+family;const width=ctx.measureText(roadText).width;ctx.restore();
          W.text(ctx,KGameAscension.label(warrant),42+width+16,92,phone?22:19,'#8b3a2b','left',600,true);}}
      M.seal(ctx,60,noteY,34,'行');W.text(ctx,'此行前路',88,noteY+2,24,'#493826','left',600,true);
      if(!m.referenceProseOverlay)W.wrap(ctx,m.referenceGoal??(act===5&&G.eventReading?.ending?G.eventReading.ending.act5Objective:state.mission?.retrieved?'携残卷南下，交付暗线查验。':'取回残卷，查明出卖暗线的人。'),42,178,272,phone?25:22,'#483827',3);
      const current=nodes.find(n=>n.id===m.currentNodeId),tier=current?.tier||0;
      W.text(ctx,m.referenceProgress??('本卷 '+tier+' / 5 程'),42,m.referenceProseOverlay?392:act===5?292:280,phone?25:21,'#533e2b');
      W.text(ctx,m.referenceStatus??(m.completed?'残卷已交付':state.mission?.retrieved?'残卷在身':'残卷待取'),42,act===5?330:320,phone?25:21,'#843c2e');
      const selected=nodes.find(n=>n.id===m.previewNodeId),pin=m.referencePin;
      const pointer=review||pin?null:G.main.getPointer();
      focus=selected||(pointer&&nodes.find(n=>Math.hypot(pointer.x-n.x,pointer.y-n.y)<=30));
      const detailOffset=m.referenceProseOverlay?63:0;
      M.sheet(ctx,{x:30,y:351+detailOffset,width:292,height:m.referenceProseOverlay?224:phone?261:231});
      if(pin){
        W.text(ctx,'取消预选',301,381+detailOffset,phone?22:20,'#7c3423','right',600,true);
        if(!selected){
          W.text(ctx,'预选未改',48,381+detailOffset,23,'#4e3525','left',600,true);
          W.wrap(ctx,pin.caption,48,414+detailOffset,252,phone?23:21,'#443322',3);
          W.text(ctx,'翻回该段可查看',48,610,phone?23:21,'#843c2e');
          return;
        }
      }
      const justArrived=!state.referenceView&&!current&&act>1;
      W.text(ctx,focus?(focus.referenceLabel||(focus.type==='gate'&&act===5&&G.eventReading?.ending?G.eventReading.ending.act5GateTitle:titles[focus.type])):justArrived?'来路已明':'下一站',48,381+detailOffset,23,'#4e3525','left',600,true);
      if(focus){
        const entry=focus.type==='nemesis'?G.nemesis.getEntryById(state,focus.nemesisEntryId):null;
        const intel=!review&&focus.type==='elite'&&G.relicRuntime.hasRelic(state,'settlement_map')?G.enemies.getEliteEncounterForState(state)?.name:null;
        W.wrap(ctx,(focus.referenceSpoilsMark?'暗图所标藏银在此。':'')+(focus.referenceDescription||(state.referenceView?(focus.type==='gate'&&leg===3?(warrant>=10?KGameAscension.level(10).line:'突破渡口，交付残卷。'):nodeCopy(focus.type,state)):entry?entry.name+' · '+entry.level+' 阶 · '+G.nemesis.getFirearmLabel(G.nemesis.getLevelProfile(entry.level).firearmStage):focus.type==='gate'&&act===5?(G.eventReading?.ending.act5GateDescription||'突破渡口，交付残卷。'):focus.type==='event'&&G.eventReading?.ending?G.eventReading.ending.eventMapDescription:nodeCopy(focus.type,state))),48,414+detailOffset,252,m.referenceProseOverlay?23:phone?25:22,'#443322',3);
        if(!review&&G.buildProgression?.developing(state)&&act>=2&&['elite','nemesis'].includes(focus.type))W.text(ctx,'选牌含1张精进招式',48,529,phone?22:20,'#76543a');
        if(intel)W.wrap(ctx,'强敌：'+intel,48,493,252,phone?22:19,'#76543a',1);
        if(selected&&reachable.includes(focus.id)&&!review){
          if(state.referenceView&&!pin)W.text(ctx,'再点路标前往',300,381+detailOffset,phone?19:18,'#7c3423','right');
          M.action(ctx,G.scenes.map.getPreviewConfirmBox(),focus.referenceTravelLabel||'前往此处',{primary:true});
        }
        else W.text(ctx,reachable.includes(focus.id)?(review?'下一站可达':'点选查看'):focus.id===m.currentNodeId?'当前所在':visited.includes(focus.id)?'已经走过':'尚不可达',48,m.referenceProseOverlay?610:565,phone?24:21,'#843c2e');
      }else{
        W.wrap(ctx,m.completed?'五卷已破，可查看终局簿。':review?'点选路标，查看沿途岔口。':phone?'点选亮起的路标，查看后前往。分岔不能折返。':'选择亮起的路标。分岔不能折返。',48,414+detailOffset,252,m.referenceProseOverlay?23:phone?25:22,'#443322',4);
        W.text(ctx,reachable.length+' 处可达',48,m.referenceProseOverlay?610:565,phone?24:21,'#843c2e');
      }
    });
    layer('mapRoutes',()=>{
      // Keep the committed road solid. Trace the preview through its next fork.
      const byId=new Map(nodes.map(n=>[n.id,n])),paths=[];
      const preview=focus&&focus.id!==m.currentNodeId&&!visited.includes(focus.id)?focus:null;
      const marked=new Set(m.referencePath||[]);
      const tracing=state.referenceView&&(marked.size>0||preview&&preview.id===m.previewNodeId&&reachable.includes(preview.id));
      const successors=new Set(tracing&&preview?preview.nextIds.flatMap(id=>byId.get(id)?.nextIds||[]):[]);
      for(const n of nodes)for(const id of n.nextIds){
        const next=byId.get(id);if(!next)continue;
        const option=m.currentNodeId===n.id&&reachable.includes(id);
        const past=visited.includes(n.id)&&visited.includes(id);
        const ahead=marked.size?marked.has(n.id)&&(marked.has(id)||n.id===m.referenceForkId)
          :preview&&(preview===n||preview.nextIds.includes(n.id));
        const emphasis=option&&preview?.id===id;
        paths.push({n,next,rank:emphasis?5:option?4:ahead?3:past?2:1});
      }
      ctx.save();ctx.lineCap='round';
      const opacity=ctx.globalAlpha;
      for(const {n,next,rank} of paths.sort((a,b)=>a.rank-b.rank)){
        ctx.globalAlpha=opacity*(tracing&&rank===1?.5:1);
        ctx.beginPath();ctx.moveTo(n.x,n.y);ctx.lineTo(next.x,next.y);
        ctx.setLineDash([]);ctx.lineWidth=rank>=4?9:rank===3?9:7;
        ctx.strokeStyle=rank>=3?'#fae7bded':'#f5e3bfe8';ctx.stroke();
        ctx.lineWidth=rank===5?5:rank>=3?3.9:2.8;
        ctx.strokeStyle=rank>=4?'#95331f':rank===3?'#8a3920':rank===2?'#535039':'#55462fd6';
        if(tracing&&rank===3){ctx.lineWidth=5;ctx.strokeStyle='#8d2d18';}
        if(rank===3||rank===1)ctx.setLineDash(rank===3?(tracing?[11,5]:[8,6]):[5,6]);
        ctx.stroke();
      }
      ctx.restore();
      nodes.forEach(n=>{const paint=()=>{
        const available=reachable.includes(n.id),done=visited.includes(n.id),current=n.id===m.currentNodeId;
        ctx.save();ctx.translate(n.x,n.y);ctx.rotate(available?-.035:0);ctx.fillStyle=available?'#34372c':current?'#83432f':done?'#aaa087':'#c7b89af0';ctx.shadowColor=available?'#4c372f80':'transparent';ctx.shadowBlur=5;
        if(n.referenceMark)routeToken(ctx,n,available,current,done);
        else {ctx.fillRect(-24,-24,48,48);ctx.shadowColor='transparent';ctx.strokeStyle=available?'#d1b07a':current?'#cab08c':'#78695266';ctx.lineWidth=available?1.5:.8;ctx.strokeRect(-21,-21,42,42);}
        ctx.restore();
        symbol(ctx,n.referenceMark||n.type,n.x,n.y,available||current?'#ddc9a4':done?'#655843':'#55462f');
        if(!state.referenceView&&n.id===m.previewNodeId){ctx.save();ctx.strokeStyle='#843c2e';ctx.lineWidth=2.5;ctx.strokeRect(n.x-29,n.y-29,58,58);ctx.restore();}
        else if(marked.has(n.id)||(!marked.size&&(focus?.nextIds.includes(n.id)||successors.has(n.id)))){
          ctx.save();ctx.strokeStyle=tracing?'#88321e':'#843c2e99';ctx.lineWidth=tracing?2.6:1.5;
          if(!marked.size&&successors.has(n.id))ctx.setLineDash([6,4]);
          ctx.strokeRect(n.x-27,n.y-27,54,54);ctx.restore();
        }
        const entry=n.type==='nemesis'?G.nemesis.getEntryById(state,n.nemesisEntryId):null,label=n.referenceLabel||(entry?'宿敌'+entry.level+'阶':n.type==='gate'&&act===5&&G.eventReading?.ending?G.eventReading.ending.act5GateTitle:shortTitles[n.type]),size=phone?24:20;
        const w=Math.max(76,label.length*size+18);M.sheet(ctx,{x:n.x-w/2,y:n.y+29,width:w,height:34},{alpha:available?.98:.82});
        if(state.referenceView&&n.id===m.previewNodeId){
          ctx.save();ctx.strokeStyle='#8a3525';ctx.lineWidth=2.5;
          ctx.strokeRect(n.x-w/2-3,n.y-29,w+6,95);ctx.restore();
        }
        W.text(ctx,label,n.x,n.y+47,size,available?'#39291c':'#594a35','center',available?700:500);
        // Stamp above the preview frame. A post can itself be the fork.
        const fork=n.id===m.referenceForkId,shared=fork&&n.referencePursuit;
        if(fork)pursuitSeal(ctx,n.x+30,n.y+(shared?14:2),phone?34:28,.98,'岔');
        if(n.referencePursuit)pursuitSeal(ctx,n.x+25,n.y-(shared?22:25),phone?34:26,available||current?.97:.78);
        if(n.referenceSpoilsMark)pursuitSeal(ctx,n.x-25,n.y-25,phone?34:26,available||current?.97:.78,'藏');
        if(current&&!window.KGAME_PRODUCT_MODE)W.text(ctx,'此处',n.x,n.y-39,phone?22:18,'#783a2b','center');
        };if(!review&&G.render.sceneEntry&&!closing?.openingMap())G.render.sceneEntry.part(ctx,'route-node',{delay:160+Math.max(0,5-(n.tier||1))*26,duration:340,y:9},paint);else paint();
    });
    const movingPursuit=act>1&&!m.completed&&state.nemesis?.pool?.length>0;
    if(movingPursuit)W.text(ctx,'宿敌可能改道，在前方交锋中再遇。',790,687,phone?24:22,'#6e2f23','center',600);
    if(m.completed)W.text(ctx,'点击查看终局簿',640,701,16,'#783a2b','center');
    });
  };
  G.render.journeyAtlas={paths,symbol};
})();
