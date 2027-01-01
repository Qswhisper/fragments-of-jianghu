/* Review-only presentation. Reuses preserved RGBA portraits, never their old panels. */
(function () {
  'use strict';
  const W = G.render.woodcut, A = G.render.assets, root = 'assets/portraits/';
  const players = {
    blade: 'player_blade_form_battlecamera_20260330_v18b.png',
    iron: 'player_iron_form_battlecamera_20260330_v18b.png',
    dirty: 'street-film-20261214/courier.webp',
    combo: 'player_combo_form_battlecamera_20260330_v18e.png'
  };
  const enemies = {
    routed_qing_soldier: 'enemy_routed_qing_soldier_gpt4ovip_01.png',
    simple: 'enemy_simple_blade_gpt4ovip_01.png',
    boxer: 'enemy_boxer_gpt4ovip_01.png',
    boxer_leader: 'enemy_boxer_leader_gpt4ovip_01.png',
    city_tracker: 'enemy_city_tracker_gpt4ovip_01.png',
    guard_chief: 'enemy_guard_chief_gpt4ovip_01.png',
    boss_guard_chief: 'enemy_guard_chief_gpt4ovip_01.png',
    foreign_scout: 'enemy_bayonet_scout_gpt4ovip_01.png',
    rifle_scout: 'enemy_rifle_scout_gpt4ovip_01.png',
    bayonet_scout: 'enemy_bayonet_scout_gpt4ovip_01.png',
    elite_mack: 'enemy_act1_elite_mack_gpt15_02.png',
    mack: 'enemy_act1_elite_mack_gpt15_02.png',
    nemesis: 'nemesis_main_portrait_01.png'
  };
  const background = 'assets/ui/combat_background_checkpoint_gpt15_01.png';
  let stageLayer, sceneStageLayer, sceneStageKey, stageImage, stageRevision=0,stageViewport='';
  function stage(ctx,state,{lighting=true}={}) {
    const place=G.render.journeyArt?.place(state),background=place?.path||'assets/ui/combat_background_checkpoint_gpt15_01.png';
    G.render.worldViewport?.restore(background);
    if(state?.scene==='reward'&&place?.rewardPath){
      ctx.fillStyle='#101619';ctx.fillRect(0,0,1280,720);
      A.drawImageCover(ctx,state.referenceRewardArt||place.rewardPath,0,0,1280,720);return;
    }
    const entry = A.getImageEntry(background);
    if (!entry.loaded) { ctx.fillStyle = '#121519'; ctx.fillRect(0,0,1280,720); return; }
    const density=G.render.canvasUtils.density(ctx);
    if (!stageLayer || stageLayer.renderScale!==density || stageImage!==entry.image || stageViewport!==(G.render.worldViewport?.signature||'')) {
      stageViewport=G.render.worldViewport?.signature||'';
      stageImage=entry.image;stageRevision++;sceneStageKey=null;
      stageLayer = G.render.canvasUtils.createLayer(1280,720,density);
      const c = stageLayer.getContext('2d');
      const alley=place?.id==='act1-street';
      c.save(); c.filter = alley?'saturate(.79) brightness(.64) blur(.35px)':place?'saturate(.68) brightness(.61) blur(.45px)':'saturate(.48) brightness(.35) blur(.6px)';
      A.drawImageCover(c,background,0,0,1280,720,{focusX:.5,focusY:.46}); c.restore();
      // Dim the architecture; feathered local light below isolates the opposing silhouettes.
      c.fillStyle = 'rgba(15,22,29,.19)'; c.fillRect(0,0,1280,720);
      const edge = c.createRadialGradient(663,325,155,640,340,760);
      edge.addColorStop(0,'rgba(5,8,11,.10)'); edge.addColorStop(.62,alley?'rgba(5,8,11,.29)':'rgba(5,8,11,.40)'); edge.addColorStop(1,'rgba(4,6,8,.92)');
      c.fillStyle = edge; c.fillRect(0,0,1280,720);
      const ground = c.createLinearGradient(0,390,0,720);
      ground.addColorStop(0,'rgba(6,8,10,0)'); ground.addColorStop(.47,alley?'rgba(6,8,10,.37)':'rgba(6,8,10,.62)'); ground.addColorStop(1,'rgba(5,7,9,.96)');
      c.fillStyle = ground; c.fillRect(0,390,1280,330);
    }
    if(!lighting){ctx.drawImage(stageLayer,0,0,1280,720);return;}
    const boxes=state?G.scenes.combat.getEnemyLayoutBoxes(state):[];
    const linked=state?.scene==='combat'&&state.referenceView;
    const idle={alpha:1,x:0};
    const entering=linked?(G.render.sceneEntry?.figurePose(true)??idle):idle;
    const leaving=linked?(G.render.combatDeparture?.figurePose(state)??idle):idle;
    const loss=linked?G.render.combatDeparture?.loss(state):null;
    const playerAlpha=entering.alpha*leaving.alpha*(loss?.actors??1);
    const opponents=boxes.flatMap((box,index)=>{
      if(box.enemy.hp<=0)return [];
      const pose=linked?(G.render.sceneEntry?.figurePose(false,index)??idle):idle;
      const alpha=pose.alpha*(linked?(G.scenes.combat.feedback?.actorAlpha(box.enemy.id)??1):1)*(loss?.actors??1);
      return [{box,alpha,x:pose.x}];
    });
    function paint(brush){
      brush.drawImage(stageLayer,0,0,1280,720);
      if(playerAlpha>0)mist(brush,(state?.referencePincer?592:327)+entering.x+leaving.x,
        321+(state?.referencePincer?11:0)+(leaving.y||0),187,240,'150,127,91',.23*playerAlpha**1.5);
      for(const {box:b,alpha,x} of opponents){
        if(alpha>0)mist(brush,b.x+b.width/2+x,b.y+b.height*.35,Math.min(166,b.width*.73),b.height*.48,'168,151,120',.25*alpha**1.5);
      }
    }
    // Static architecture and local light share one opaque raster. Target
    // stagger keeps the direct path, without retaining a layer for every offset.
    const moving=playerAlpha!==1||opponents.some(({box:b,alpha})=>alpha!==1||
      (b.baseX!==undefined&&b.x!==b.baseX)||(b.baseY!==undefined&&b.y!==b.baseY));
    if(!G.render.canvasUtils.paintCacheEnabled || moving){paint(ctx);return;}
    const key=JSON.stringify([stageRevision,density,!!state?.referencePincer,opponents.map(({box:b})=>[b.x,b.y,b.width,b.height])]);
    if(sceneStageKey!==key){
      sceneStageLayer=G.render.canvasUtils.createLayer(1280,720,density);paint(sceneStageLayer.getContext('2d'));sceneStageKey=key;
    }
    ctx.drawImage(sceneStageLayer,0,0,1280,720);
  }
  function mist(ctx,x,y,rx,ry,color,alpha) {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,.05,0,0,1);g.addColorStop(0,'rgba('+color+','+alpha+')');g.addColorStop(.42,'rgba('+color+','+(alpha*.45)+')');g.addColorStop(1,'rgba('+color+',0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function playerFrame(shake,state) { const b={x:165+shake.x,y:190+shake.y,width:380,height:360};return G.render.referenceComposition?.player(b,state)||b; }
  function enemyArt(enemy) {
    return root + (enemies[enemy.templateId] || enemies[enemy.behavior] || enemies.simple);
  }
  function enemyFlip(enemy) { return enemyArt(enemy).includes('bayonet_scout'); }
  function figure(ctx, art, box, flip) {
    // The courier has softer, cooler shadows than the other battle portraits.
    // Keep his face readable in the foreground and leave non-combat art alone.
    const courier = box.ground === 'hero' && art === root + players.dirty;
    ctx.save();
    ctx.filter = courier
      ? 'saturate(1.12) contrast(1.18) brightness(.865) sepia(.18)'
      : 'saturate(.79) brightness(.91)';
    W.figure(ctx, art, box, flip); ctx.restore();
  }
  function gunMuzzle(enemy, box) {
    const art = enemyArt(enemy), height = Math.min(310,box.height - 82), width = Math.min(box.width,height * 2 / 3);
    // Original scout keeps his own uniform through every turn; no identity swap to a different rifleman.
    const bayonet = art.includes('bayonet_scout'), mack = art.includes('mack');
    return { x: box.x + box.width / 2 - width / 2 + width * (bayonet ? .25 : .045), y: box.y + 32 + height * (bayonet ? .43 : mack ? .355 : .39) };
  }
  const dangerColor = '#c36150', bloodColor = '#a1332e';
  const sternFont=G.render.ui.getBodyFontFamily();
  const readableFont='"KGame Sans", sans-serif';
  const controlFont=G.render.ui.getReadableFontFamily();
  // Center the actual ink, not the font's em box (Chinese and numerals have different bearings).
  function ink(ctx,value,x,y,size=14,color='#dfd3bf',align='center',weight=700,font=sternFont,maxWidth,mechanics=false) {
    ctx.save();ctx.font=weight+' '+size+'px '+font;ctx.textAlign='left';ctx.textBaseline='alphabetic';
    const s=String(value),m=ctx.measureText(s),w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;
    const scale=maxWidth?Math.min(1,maxWidth/Math.max(1,w)):1;
    ctx.translate(x,y);ctx.scale(scale,1);ctx.fillStyle=color;
    const dx=align==='left'?m.actualBoundingBoxLeft:align==='right'?-m.actualBoundingBoxRight:(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2;
    const baseline=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    if(mechanics)G.render.ui.drawMechanicText(ctx,s,dx,baseline,G.render.ui.mechanicPalette.dark);else ctx.fillText(s,dx,baseline);ctx.restore();
  }
  // A plain, light plaque: the fight stays the subject.
  const uiAssets = ['assets/ui/combat_panel_rotten_wood_plank_gpt4ovip_01.png',
    'assets/ui/combat_health_bamboo_ledger_gpt4ovip_transparent_01.png',
    'assets/ui/combat_health_blood_brush_gpt4ovip_transparent_02_cropped.png'];
  function thinFrame(ctx,b,stroke='rgba(150,128,99,.22)') {
    ctx.strokeStyle=stroke;ctx.lineWidth=1;
    ctx.strokeRect(b.x+.5,b.y+.5,b.width-1,b.height-1);
    ctx.strokeStyle='rgba(159,140,112,.09)';
    ctx.strokeRect(b.x+4.5,b.y+4.5,b.width-9,b.height-9);
  }
  function roundPlaque(ctx,state) {
    // The encounter line under it is gone; the plaque itself opens 战况, so it lifts a little on hover.
    const b={x:578,y:27,width:124,height:34}, turn=String(Math.max(1,state.combat.turn||1)),hover=!!state.referenceView&&W.hovered(b);
    ctx.save();ctx.fillStyle=hover?'rgba(24,21,17,.92)':'rgba(7,8,8,.86)';ctx.fillRect(b.x,b.y,b.width,b.height);
    thinFrame(ctx,b,hover?'rgba(184,147,91,.45)':'rgba(119,112,95,.19)');
    ctx.fillStyle='rgba(171,152,119,.07)';ctx.fillRect(b.x+14,b.y+8,14,1);ctx.fillRect(b.x+b.width-28,b.y+8,14,1);
    ctx.font='700 12px '+sternFont; const lm=ctx.measureText('回合'),labelWidth=lm.actualBoundingBoxLeft+lm.actualBoundingBoxRight;
    ctx.font='700 24px '+sternFont; const nm=ctx.measureText(turn),numberWidth=nm.actualBoundingBoxLeft+nm.actualBoundingBoxRight;
    const start=640-(labelWidth+8+numberWidth)/2;
    ink(ctx,'回合',start,44,12,'#d8c7af','left');
    ink(ctx,turn,start+labelWidth+8,44,24,'#bc5548','left');
    ctx.restore();
  }
  function endTurn(ctx,b,busy=false) {
    const active=!busy&&W.hovered(b),down=!busy&&pressed&&active;
    const width=Math.min(156,b.width),face={x:b.x+(b.width-width)/2,y:b.y+(b.height-68)/2+(down?1:0),width,height:68};
    ctx.save();ctx.fillStyle='rgba(8,7,6,.82)';ctx.fillRect(face.x,face.y,face.width,face.height);
    thinFrame(ctx,face);
    A.drawCombatPanelSurface(ctx,face.x+7,face.y+7,face.width-14,face.height-14,{
      overlayAlpha:down?.4:active?.17:.29,stroke:'rgba(142,109,71,.40)',
      highlight:'rgba(180,144,93,.06)',lineWidth:1
    });
    ctx.shadowColor='#080604';ctx.shadowBlur=1;ctx.shadowOffsetY=1;
    if(busy){ctx.fillStyle='rgba(6,6,5,.43)';ctx.fillRect(face.x,face.y,face.width,face.height);}
    ink(ctx,'结束回合',face.x+face.width/2,face.y+34,20,busy?'#ada294':'#eee4d3','center',700,readableFont);
    ctx.restore();
  }
  function healthBar(ctx,b,value,max,color) {
    const ratio=Math.max(0,Math.min(1,value/Math.max(1,max))),height=b.height+2;
    A.drawCombatBarSurface(ctx,b.x,b.y,b.width,height,ratio,{
      stroke:'rgba(140,81,63,.44)',fill:'rgba(143,36,25,.88)',fillOverlay:'rgba(121,25,18,.04)',lineWidth:1
    });
    const fillWidth=b.width*ratio;
    if(fillWidth<b.width){ctx.save();ctx.beginPath();ctx.rect(b.x+fillWidth,b.y+1,Math.max(0,b.width-fillWidth-1),Math.max(0,height-2));ctx.clip();ctx.fillStyle='rgba(10,8,6,.16)';ctx.fillRect(b.x,b.y,b.width,height);ctx.restore();}
  }
  function healthValue(ctx,value,max,x,y,size=14,align='right') {
    // Current health carries the emphasis; capacity stays a quiet annotation.
    const tail=' / '+max,small=Math.round(size*.82);
    ctx.save();ctx.font='700 '+size+'px '+sternFont;
    const currentWidth=ctx.measureText(String(value)).width;
    ctx.font='700 '+small+'px '+sternFont;const tailWidth=ctx.measureText(tail).width;
    const left=align==='right'?x-currentWidth-tailWidth:x;
    ink(ctx,value,left,y,size,value<=max*.25?'#c97c69':'#e5d9c5','left');
    ink(ctx,tail,left+currentWidth,y,small,'#a99a84','left');ctx.restore();
  }
  function resourceLedger(ctx,x,y,width,p,scale=1,showBlock=true) {
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    function seal(cx,value,active,square){
      ctx.save();ctx.fillStyle=active?'rgba(56,36,23,.82)':'rgba(16,16,14,.62)';ctx.strokeStyle=active?'rgba(184,147,91,.65)':'rgba(132,119,96,.4)';ctx.lineWidth=.8;
      const socket=!square&&A.getImageEntry(socketPath);
      if(socket?.loaded&&!socket.failed)ctx.drawImage(socket.image,cx-22,-6,44,44);
      else if(square){ctx.beginPath();ctx.rect(cx-18,-2,36,36);ctx.fill();ctx.stroke();ctx.strokeRect(cx-15,1,30,30);}
      else{ctx.beginPath();ctx.arc(cx,16,19,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(cx,16,16.5,.15,5.95);ctx.stroke();}
      ink(ctx,value,cx,16,window.KGAME_MOBILE?18:16,active?'#dfd2b9':'#817663','center',600);ctx.restore();
    }
    // 体力 has its own larger seal beside the draw pile. This row keeps 余势 (外家横练) and shows
    // 架势 only while there is some.
    let slot=0;
    if(Number.isInteger(p.stars)){ink(ctx,p.starLabel||'余势',0,16,window.KGAME_MOBILE?16:13,'#d0b891','left',600);seal(60,p.stars,p.stars>0,false);slot=122;}
    if(showBlock&&p.block>0){ink(ctx,'架势',slot,16,window.KGAME_MOBILE?16:13,'#d0b891','left',600);seal(slot+(slot?62:55),p.block,true,true);}
    ctx.restore();
  }
  // 体力 as a larger seal beside the draw pile, in the bronze-rimmed socket the belt's medicine uses
  // (assets/ui/belt-20261128/potion-socket.png). Labelled and aligned like the piles; dim when spent.
  const socketPath='assets/ui/belt-20261128/potion-socket.png';A.getImageEntry(socketPath);
  function energySeal(ctx,b,p) {
    const m=!!window.KGAME_MOBILE,D=m?74:62,cx=b.x+b.width/2,cy=m?b.y+57:b.y+48,empty=!(p.energy>0),e=A.getImageEntry(socketPath);
    ctx.save();
    ink(ctx,'体力',cx,m?b.y+10:b.y+4,m?22:12,empty?'#887966':'#a8957e','center',500,controlFont);
    ctx.save();ctx.shadowColor='rgba(0,0,0,.72)';ctx.shadowBlur=m?8:6;ctx.shadowOffsetY=2;
    if(e?.loaded&&!e.failed)ctx.drawImage(e.image,cx-D/2,cy-D/2,D,D);
    else{ctx.fillStyle='rgba(16,16,14,.86)';ctx.strokeStyle='rgba(184,147,91,.65)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(cx,cy,D/2,0,Math.PI*2);ctx.fill();ctx.stroke();}
    ctx.restore();
    const big=m?32:25,small=m?18:13,cur=String(p.energy),tail='/'+p.maxEnergy;
    ctx.font='700 '+big+'px '+sternFont;const cm=ctx.measureText(cur),cw=cm.actualBoundingBoxLeft+cm.actualBoundingBoxRight;
    ctx.font='700 '+small+'px '+sternFont;const tm=ctx.measureText(tail),tw=tm.actualBoundingBoxLeft+tm.actualBoundingBoxRight;
    const left=cx-(cw+tw+2)/2;ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=2;ctx.shadowOffsetY=1;
    ink(ctx,cur,left,cy,big,empty?'#8d8170':'#f0e4cd','left');
    ink(ctx,tail,left+cw+2,cy+(big-small)*.28,small,empty?'#7b705f':'#bba98c','left');
    ctx.restore();
  }
  function pile(ctx,b,count,name) {
    const active=W.hovered(b),empty=count===0,face={x:b.x+8,y:b.y+18,width:44,height:60};
    ctx.save();
    A.drawCombatPanelSurface(ctx,face.x,face.y,face.width,face.height,{
      hideNails:true,overlayAlpha:active?.18:.36,stroke:'rgba(140,109,75,.26)',
      highlight:'rgba(180,144,93,.04)',lineWidth:1
    });
    // Line-drawn card stacks (combatTools paints only 战况 and 旧物 now, so this branch always draws).
    if(!G.render.combatTools?.icon?.(ctx,name==='抽牌'?'draw':'discard',{x:face.x+2,y:face.y+2,width:face.width-4,height:38})){
    ctx.strokeStyle=empty?'#958778':'#d8c6ac';ctx.lineWidth=1.4;
    ctx.save();ctx.translate(face.x+22,face.y+23);
    if(name==='抽牌') {
      ctx.save();ctx.rotate(-.16);ctx.strokeRect(-14,-9,14,20);ctx.restore();
      ctx.save();ctx.rotate(.14);ctx.strokeRect(-2,-12,14,20);ctx.restore();
    } else {ctx.strokeRect(-12,-12,14,20);ctx.strokeRect(-4,-4,14,20);ctx.beginPath();ctx.moveTo(-10,14);ctx.lineTo(12,14);ctx.stroke();}
    ctx.restore();
    }
    ctx.shadowColor='rgba(0,0,0,.85)';ctx.shadowBlur=2;ctx.shadowOffsetY=1;
    ink(ctx,count,face.x+22,face.y+47,empty?14:16,empty?'#ccc0ae':'#ece1d2');
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ink(ctx,name,b.x+b.width/2,b.y+4,12,active?'#d8c8b1':empty?'#887966':'#a8957e','center',500,controlFont);ctx.restore();
  }
  function slipWidth(ctx,text,size,maxWidth=187) {
    ctx.save();ctx.font='700 '+size+'px '+sternFont;
    const width=Math.min(maxWidth,Math.ceil(ctx.measureText(text).width)+16);ctx.restore();return width;
  }
  function infoSlip(ctx,x,y,width,text,tone='neutral',size=12,font=sternFont,weight=700) {
    ctx.save();
    // Sample plain grain, excluding the source board's ornate corners. Stable across number changes.
    const seed=Array.from(text.replace(/[\d\s/·]/g,'')).reduce((n,c)=>n+c.charCodeAt(0),0);
    const texture=A.getImageEntry(uiAssets[0]);
    ctx.beginPath();ctx.moveTo(x+1,y+.5);ctx.lineTo(x+width*.64,y+.5);ctx.lineTo(x+width*.66,y+1.3);
    ctx.lineTo(x+width-1,y+.5);ctx.lineTo(x+width,y+17);ctx.lineTo(x+width*.23,y+17.5);
    ctx.lineTo(x+width*.21,y+16.8);ctx.lineTo(x+.5,y+17.5);ctx.closePath();ctx.clip();
    ctx.fillStyle='#17110c';ctx.fillRect(x,y,width,18);
    if(texture.loaded){ctx.globalAlpha=.64;ctx.drawImage(texture.image,160+seed%100,240+seed%350,Math.min(1100,width*10),180,x,y,width,18);ctx.globalAlpha=1;}
    const shade=ctx.createLinearGradient(0,y,0,y+18);
    shade.addColorStop(0,'rgba(185,146,98,.08)');shade.addColorStop(.35,'rgba(4,3,2,.15)');shade.addColorStop(1,'rgba(3,2,1,.62)');
    ctx.fillStyle=shade;ctx.fillRect(x,y,width,18);
    ctx.strokeStyle='rgba(137,108,72,.34)';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,width-1,17);
    ctx.fillStyle='rgba(173,144,102,.27)';ctx.fillRect(x+3,y+1,8,1);ctx.fillRect(x+width-13,y+16,5,1);
    if(tone==='danger'||tone==='ready'){
      ctx.fillStyle=tone==='danger'?'rgba(139,51,39,.8)':'rgba(161,131,69,.62)';ctx.fillRect(x+2,y+3,2,12);
    }
    ctx.shadowColor='#080503';ctx.shadowBlur=1;ctx.shadowOffsetY=1;
    ink(ctx,text,x+width/2,y+9,size,tone==='muted'?'#b7a58a':'#dfd0b7','center',weight,font,width-10,true);ctx.restore();
  }
  function enemyInfo(ctx,enemy,shown,box,firing) {
    const cx=box.x+box.width/2,d=shown.intentData||{},intent=W.enemyIntent(shown);
    const preview=!!(d.previewDamage&&!d.damage),value=preview?d.previewDamage:shown.intentValue;
    const mark=intent.mark||(firing?'射':preview?'预':d.damage||shown.intent==='attack'?'袭':d.block?'守':'势');
    const turnStatus=G.scenes.combat.feedback?.turnStatus(enemy.id);
    const cy=box.y+10,r=intentRadius(false);
    ctx.save();
    const hasValue=value!==undefined&&value!==null&&value!==0;
 
    intentSeal(ctx,cx,cy,r,{mark,value:hasValue?value:null,danger:!!intent.danger&&!preview,dim:turnStatus==='done'});
 
    const extra=shown.intentSecondary,r2=secondaryRadius(false);
    if(extra)secondarySeal(ctx,extra,cx+r+r2*.45,cy+r*.52,r2,d.firearm,{dim:turnStatus==='done'});
    const width=Math.min(210,box.width-14),x=cx-width/2,y=box.y+box.height-66;
    if(shown.aimHit)ink(ctx,shown.aimHit,cx,y-(shown.theft?67:24),16,'#ffdea2','center',700,sternFont,width);
    if(shown.theft){
      const t=shown.theft;
      ctx.save();ctx.shadowColor='#080503';ctx.shadowBlur=5;
      ink(ctx,'夺走「'+t.card+'」',cx,y-44,16,'#ffdeb0','center',700,sternFont,width);
      ink(ctx,(t.escaping?'下招逃走 · ':'')+t.risk,cx,y-23,15,'#ffb590','center',700,sternFont,width);
      ctx.restore();
    }
    ink(ctx,enemy.name,x,y,15,'#e2d9ca','left',700,sternFont,width);
    const name=shown.intentLabel||'蓄势',hpWidth=62,intentText=(preview?'预告 · ':'')+name,intentSize=width>180?12:11;
    const reference=Number.isInteger(enemy.refIndex);
    if(reference||box.referenceSlots>3){
      healthValue(ctx,enemy.hp,enemy.maxHp,x,y+22,13,'left');
      if(enemy.block)ink(ctx,'守 '+enemy.block,x+width,y+22,12,'#b7a58a','right');
    }else{
      infoSlip(ctx,x,y+13,slipWidth(ctx,intentText,intentSize,Math.max(60,width-hpWidth-5)),intentText,intent.danger?'danger':'neutral',intentSize);
      healthValue(ctx,enemy.hp,enemy.maxHp,x+width,y+22,13);
    }
    healthBar(ctx,{x,y:y+37,width,height:8},enemy.hp,enemy.maxHp,bloodColor);
    if(!reference&&enemy.block&&box.referenceSlots<=3)infoSlip(ctx,x,y+50,slipWidth(ctx,'现守 '+enemy.block,11),'现守 '+enemy.block,'muted',11);
    const tags=G.scenes.combat.getEnemyStatusChips(enemy,false);
    if(reference){
 
      if(G.render.statusIcons){const row=enemyStatusRow(box);G.render.statusIcons.paint(ctx,tags,row.x,row.y,row.options);}
      else{const status=W.referenceEnemyStatuses(tags);if(status)ink(ctx,status,x,y+55,12,'#c3b294','left',600,sternFont,width);}
    }else{
      const tagX=box.referenceSlots>3?x:Math.min(1218,box.x+box.width-52);
      tags.forEach((t,i)=>infoSlip(ctx,tagX,(box.referenceSlots>3?y-21*tags.length-12:box.y+57)+i*21,slipWidth(ctx,t.text,10,50),t.text,'danger',10));
    }
    // Keep firearm timing explicit while the circular marker carries its damage number.
    const note=turnStatus==='done'?'已行动':turnStatus==='next'?'下一位'+(intent.note?' · '+intent.note:''):intent.note;
    const caption=extra?intentCaption(shown,preview,hasValue?value:null,extra):'';
 
    ctx.save();ctx.shadowColor='rgba(4,3,2,.95)';ctx.shadowBlur=4;ctx.shadowOffsetY=1;
    if(caption)ink(ctx,caption,cx,cy+r+15,12,turnStatus==='done'?'#8d8373':'#dcc8a4','center',700,sternFont,Math.max(width,170));
    if(note)ink(ctx,note,cx,cy+r+(caption?30:13),10.5,turnStatus==='done'?'#8d8373':'#bfae91','center',600,sternFont,Math.max(width,150));
    ctx.restore();
    ctx.restore();
  }
 
  function intentCaption(shown,preview,value,extra){
    return (preview?'预告 · ':'')+(shown.intentLabel||'蓄势')+(value!=null?' '+value:'')+' · '+extra.label+(extra.value?' '+extra.value:'');
  }
  function secondarySeal(ctx,extra,x,y,r,firearm,{dim=false}={}){
    const mark=({attack:firearm?'枪':'攻',defend:'守',buff:'蓄',debuff:'扰'})[extra.type]||'势';
    intentSeal(ctx,x,y,r,{mark,value:extra.value||null,danger:extra.type==='attack',dim});
  }
 




  const cinnabarPath='assets/ui/combat_intent_seal_circle_gpt4ovip_01.png';if(!window.KGAME_PRODUCT_MODE)A.getImageEntry(cinnabarPath);
  const sealReady=()=>[socketPath,cinnabarPath].every(p=>{const e=A.getImageEntry(p);return !!(e?.loaded&&!e.failed);});
  // The bronze rim takes about a quarter of the radius, so the seals are larger than the old flat discs (PC 23,
  // phone 30) to keep their writing at least as large as before.
  const intentRadius=(mobile,dense=false)=>mobile?(dense?37:40):28;
  const secondaryRadius=(mobile,dense=false)=>mobile?(dense?24:26):19;
  function sealParts(ctx,parts){
    let width=0;
    for(const p of parts){ctx.font='900 '+p.size+'px '+sternFont;const m=ctx.measureText(p.t);p.w=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;p.l=m.actualBoundingBoxLeft;p.a=m.actualBoundingBoxAscent;p.d=m.actualBoundingBoxDescent;width+=p.w+(p.gap||0);}
    return width;
  }
  // One line of seal text, shrunk as a whole to the width it has. `centre` centres the ink on y; else y is the baseline.
  function sealLine(ctx,parts,cx,y,maxWidth,color,centre=false){
    const scale=Math.min(1,maxWidth/Math.max(1,sealParts(ctx,parts)));
    if(scale<1){parts.forEach(p=>p.size*=scale);}
    const total=sealParts(ctx,parts),base=centre?y+(Math.max(...parts.map(p=>p.a))-Math.max(...parts.map(p=>p.d)))/2:y;
    let x=cx-total/2;
    for(const p of parts){ctx.font='900 '+p.size+'px '+sternFont;ctx.fillStyle=p.color||color;ctx.fillText(p.t,x+p.l,base);x+=p.w+(p.gap||0);}
  }
  function valueParts(value,big,small){
    const hits=/^(\d+)×(\d+)$/.exec(String(value));
    return hits?[{t:hits[1],size:big},{t:'×'+hits[2],size:small,gap:0}]:[{t:String(value),size:big}];
  }
  // The seal without its writing (shadow, socket, face), kept as one small raster per size and kind: the phone
  // paints enemy captions every frame, and the cinnabar source is large.
  function sealBase(ctx,r,danger){
    const U=G.render.canvasUtils,pad=Math.ceil(r*.45)+2,size=2*(r+pad),density=U.density(ctx);
    const paint=c=>{
      const x=pad+r,y=pad+r,f=r*.72,socket=A.getImageEntry(socketPath),face=A.getImageEntry(cinnabarPath);
      c.save();c.shadowColor='rgba(0,0,0,.75)';c.shadowBlur=r*.3;c.shadowOffsetY=r*.08;
      if(socket?.loaded&&!socket.failed)c.drawImage(socket.image,x-r,y-r,2*r,2*r);
      else{c.fillStyle='#17130f';c.strokeStyle='#8f7653';c.lineWidth=1.4;c.beginPath();c.arc(x,y,r*.95,0,Math.PI*2);c.fill();c.stroke();}
      c.restore();
      c.save();c.beginPath();c.arc(x,y,f,0,Math.PI*2);c.clip();
      const light=c.createRadialGradient(x-f*.3,y-f*.35,f*.1,x,y,f);
      if(danger){
        c.fillStyle='#5a1a14';c.fillRect(x-f,y-f,2*f,2*f);
        if(face?.loaded&&!face.failed){c.filter='saturate(.78) brightness(.78) contrast(1.08)';const s=f*2.75;c.drawImage(face.image,x-s/2,y-s/2,s,s);c.filter='none';}
        light.addColorStop(0,'rgba(255,214,170,.10)');light.addColorStop(.7,'rgba(40,6,4,.05)');light.addColorStop(1,'rgba(25,4,3,.62)');
      }else{light.addColorStop(0,'rgba(120,92,60,.22)');light.addColorStop(1,'rgba(0,0,0,.35)');}
      c.fillStyle=light;c.fillRect(x-f,y-f,2*f,2*f);c.restore();
    };
    let layer;
    if(U.paintCacheEnabled)layer=U.cachedLayer('intent-seal-v1:'+r+':'+(danger?1:0),size,size,density,paint);
    else{layer=U.createLayer(size,size,density);paint(layer.getContext('2d'));}
    return {layer,pad,size};
  }
  function intentSeal(ctx,x,y,r,{mark,value=null,danger=false,dim=false}){
    // Writing is sized to the face plus the dark groove around it (.76 of the radius), never onto the bronze.
    const f=r*.76,small=r<30,{layer,pad,size}=sealBase(ctx,r,danger);
    ctx.save();if(dim)ctx.globalAlpha*=.6;
    ctx.drawImage(layer,x-r-pad,y-r-pad,size,size);
    ctx.textAlign='left';ctx.textBaseline='alphabetic';
    ctx.shadowColor='rgba(10,3,2,.85)';ctx.shadowBlur=Math.max(1.5,f*.1);ctx.shadowOffsetY=Math.max(.6,f*.04);
    const markColor=danger?'#f6e6cc':'#e2c999',valueColor=danger?'#fff1dc':'#efdcb8',k=small?1.14:1;
    if(value!==null&&value!==undefined&&value!==''){
      sealLine(ctx,[{t:String(mark),size:f*.58*k}],x,y-f*.2,f*1.2,markColor);
      const base=y+f*.66,half=Math.sqrt(Math.max(0,f*f-(base-y)**2));
      sealLine(ctx,valueParts(value,f*.9*k,f*.58*k),x,base,Math.min(half*2+f*.5,f*1.86),valueColor);
    }else sealLine(ctx,[{t:String(mark),size:f*.95*k}],x,y,f*1.5,markColor,true);
    ctx.restore();
  }
  const playerHealthBox={x:48,y:495,width:204,height:7};
  function pincerInfo(ctx,state){
    const {frame,bar}=G.render.referenceComposition.pincerVitals();
    const p=state.player,hp=Math.max(0,p.hp),block=p.block||0,m=!!window.KGAME_MOBILE;
    const paint=c=>G.render.canvasUtils.paintLayer(c,'pincer-vitals:'+frame.width+':'+hp+':'+p.maxHp+':'+block,frame,brush=>{
      const {x,y,width,height}=frame,mid=y+height/2,divider=bar.x+bar.width+(m?16:12);
      brush.fillStyle='rgba(14,12,10,.89)';brush.fillRect(x,y,width,height);
      thinFrame(brush,frame,'rgba(180,145,92,.48)');
      const line=y+(m?24:18);
      ink(brush,'气血',bar.x,line,m?22:15,'#dfd2b9','left',600);
      healthValue(brush,hp,p.maxHp,bar.x+bar.width,line,m?28:19);
      healthBar(brush,bar,hp,p.maxHp,bloodColor);
      brush.fillStyle='rgba(176,140,89,.44)';brush.fillRect(divider,y+9,1,height-18);
      ink(brush,'架势',divider+(m?12:10),mid,m?21:14,'#d0b891','left',600);
      const size=m?44:32,cx=x+width-(m?36:27);
      brush.fillStyle=block?'#382417':'#151310';brush.fillRect(cx-size/2,mid-size/2,size,size);
      thinFrame(brush,{x:cx-size/2,y:mid-size/2,width:size,height:size},block?'#997848':'#534632');
      ink(brush,block,cx,mid,m?25:18,block?'#f0dec0':'#9a8a73','center',700,sternFont,size-6);
    });
    // The battlefield can shake underneath this fixed strip. Give the strip
    // its own small entry/exit layer, outside the left status panel's clip.
    ctx.save();
    const t=ctx.getTransform();
    ctx.setTransform(t.a,t.b,t.c,t.d,0,0);
    G.render.sceneEntry.part(ctx,'pincer-vitals',{delay:430,duration:300},()=>
      G.render.combatDeparture.hud(ctx,'pincer-vitals',frame,paint));
    ctx.restore();
  }
  function playerInfo(ctx,state) {
    const p=state.player,{x,width}=playerHealthBox;
    const name=p.displayName||{blade:'吹命刀',iron:'铁骨衣',dirty:'下九流',combo:'江湖把子'}[p.chosenStyle]||'刀客';
    ctx.save();ctx.shadowColor='rgba(0,0,0,.8)';ctx.shadowBlur=2;ctx.shadowOffsetY=1;
    const mobile=!!window.KGAME_MOBILE;
    const chips=G.scenes.combat.getPlayerStatusChips(state,p,{compact:mobile});
    if(!state.referencePincer){
      const visibleHp=Math.max(0,p.hp);
      ink(ctx,name,x,481,mobile?18:15,'#dfd2b9','left',600);healthValue(ctx,visibleHp,p.maxHp,x+width,481,mobile?20:15);
      healthBar(ctx,playerHealthBox,visibleHp,p.maxHp,bloodColor);
      resourceLedger(ctx,x,511,width,p);
    }else if(chips.length||Number.isInteger(p.stars)){
      const stars=Number.isInteger(p.stars);
      ink(ctx,name,x,stars?481:532,mobile?18:15,'#dfd2b9','left',600);
      if(stars)resourceLedger(ctx,x,511,width,p,1,false);
    }
    const styleChips=chips.filter(t=>/^(连环|铁骨)/.test(t.text)),temporaryChips=chips.filter(t=>!/^(连环|铁骨)/.test(t.text));
    const resourceShift=0;
    let sx=x;
    ctx.save();
    let statusSize=mobile?16:11.5;
    const statusGap=mobile?16:24;
    ctx.font='600 '+statusSize+'px '+sternFont;
    const totalWidth=styleChips.reduce((n,t)=>n+ctx.measureText(t.text).width+statusGap,0);
    if(mobile&&totalWidth>width)statusSize*=Math.max(.85,width/totalWidth);
    ctx.font='600 '+statusSize+'px '+sternFont;
    styleChips.forEach(t=>{ctx.strokeStyle='rgba(166,136,88,.5)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(sx,561+resourceShift);ctx.lineTo(sx+7,561+resourceShift);ctx.stroke();ink(ctx,t.text,sx+11,562+resourceShift,statusSize,/已起|已成|环起/.test(t.text)?'#d1bc93':mobile?'#c7b69a':'#aa987d','left',600);sx+=ctx.measureText(t.text).width+statusGap;});
    ctx.restore();
    if(G.render.statusIcons){const row=playerStatusRow(state);G.render.statusIcons.paint(ctx,temporaryChips,row.x,row.y,row.options);}
    else{
      let tx=x,ty=577+resourceShift;
      temporaryChips.forEach(t=>{const size=mobile?16:11,tw=slipWidth(ctx,t.text,size,width);if(tx+tw>x+width){tx=x;ty+=20;}infoSlip(ctx,tx,ty,tw,t.text,'danger',size);tx+=tw+6;});
    }
    ctx.restore();
  }
  function secondaryControl(ctx,b,label,enabled=true) {
    const active=enabled&&W.hovered(b);
    ctx.save();
    A.drawCombatPanelSurface(ctx,b.x,b.y,b.width,b.height,{hideNails:true,overlayAlpha:active?.3:.57,stroke:'rgba(140,109,75,.18)',highlight:'rgba(180,144,93,.025)',lineWidth:.8});
    ink(ctx,label,b.x+b.width/2,b.y+b.height/2,14,enabled?(active?'#e2d2b8':'#bfb097'):'#827968','center',500,controlFont);
    ctx.restore();
  }
  let pressed=false;
  const canvas=document.getElementById('game-canvas');
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0 || !G.main || G.main.getState().scene!=='combat')return;
    const box=canvas.getBoundingClientRect();
    pressed=W.inside({x:(event.clientX-box.left)*1280/box.width,y:(event.clientY-box.top)*720/box.height},G.scenes.combat.debugGetLayout().endTurn);
  });
  ['pointerup','pointercancel','blur'].forEach(type=>window.addEventListener(type,()=>{pressed=false;}));
  const assetPaths = [...new Set([background,...uiAssets,...Object.values(players).map(p=>root+p),...Object.values(enemies).map(p=>root+p)])];
  if(!window.KGAME_PRODUCT_MODE)assetPaths.forEach(p=>A.getImageEntry(p));
  const enemyPresets = {
    1: [{x:812,y:84,width:378,height:414,z:0}],
    2: [{x:786,y:128,width:188,height:332,z:0},{x:1003,y:84,width:225,height:414,z:1}],
    3: [{x:680,y:152,width:160,height:285,z:0},{x:862,y:116,width:172,height:340,z:1},{x:1050,y:82,width:220,height:414,z:2}]
  };
  function hud(draw,signature,bounds){return function(ctx,...args){
    G.render.canvasUtils.paintLayer(ctx,'combat-hud:'+draw.name+':'+signature(...args),bounds(...args),brush=>draw(brush,...args));
  };}
 
  function enemyStatusRow(b){const width=Math.min(210,b.width-14);return {x:b.x+b.width/2-width/2,y:b.y+b.height-66+44,options:{size:30,gap:5,width}};}
  // Above the draw-pile label; one step lower (and a little smaller) when a style line (连环/铁骨) holds the first row.
  // With the 余势 row (外家横练) the statuses sit to its right, clear of the pile and plaques below.
  function playerStatusRow(s){
    const mobile=!!window.KGAME_MOBILE,styled=G.scenes.combat.getPlayerStatusChips(s,s.player,{compact:mobile}).some(t=>/^(连环|铁骨)/.test(t.text));
    return {x:playerHealthBox.x,y:styled?571:556,options:{size:mobile?(styled?28:30):(styled?26:28),gap:5,width:playerHealthBox.width}};
  }
  const playerTemporaryChips=s=>G.scenes.combat.getPlayerStatusChips(s,s.player,{compact:!!window.KGAME_MOBILE}).filter(t=>!/^(连环|铁骨)/.test(t.text));
  const cachedPlayer=hud(playerInfo,s=>JSON.stringify([!!s.referencePincer,s.player,s.combat.comboCount,s.combat.comboDiscountUses,G.render.statusIcons?.stamp(),!!A.getImageEntry(socketPath)?.loaded]),()=>({x:36,y:465,width:308,height:245}));
  function drawPlayerInfo(ctx,s){
    if(G.render.statusIcons){const row=playerStatusRow(s);G.render.statusIcons.register('player',playerTemporaryChips(s),row.x,row.y,row.options);}
    cachedPlayer(ctx,s);
  }
  const cachedEnemy=hud(enemyInfo,(e,shown,b,firing)=>JSON.stringify([e,shown,b.width,b.height,b.x,b.y,firing,G.scenes.combat.feedback?.turnStatus(e.id),G.render.statusIcons?.stamp(),sealReady()]),
    (e,shown,b)=>({x:b.x-12,y:b.y-34,width:b.width+90,height:Math.max(b.height+56,111+G.scenes.combat.getEnemyStatusChips(e,false).length*24)}));
  function drawEnemyInfo(ctx,e,shown,b,firing){
    if(Number.isInteger(e.refIndex)&&G.render.statusIcons){const row=enemyStatusRow(b);G.render.statusIcons.register('enemy:'+e.id,G.scenes.combat.getEnemyStatusChips(e,false),row.x,row.y,row.options);}
    if((b.baseX!==undefined&&b.x!==b.baseX)||(b.baseY!==undefined&&b.y!==b.baseY))enemyInfo(ctx,e,shown,b,firing);
    else cachedEnemy(ctx,e,shown,b,firing);
  }
  const cachedRound=hud(roundPlaque,s=>JSON.stringify([s.combat.turn,!!s.referenceView&&W.hovered({x:578,y:27,width:124,height:34})]),()=>({x:550,y:20,width:180,height:58}));
  const cachedEnergy=hud(energySeal,(b,p)=>JSON.stringify([b,p.energy,p.maxEnergy,!!A.getImageEntry(socketPath)?.loaded]),b=>({x:b.x-8,y:b.y-8,width:b.width+16,height:b.height+24}));
  const cachedPile=hud(pile,(b,count,name)=>JSON.stringify([b,count,name,W.hovered(b),!!G.render.combatTools?.ready?.(name==='抽牌'?'draw':'discard')]),b=>({x:b.x-5,y:b.y-10,width:b.width+10,height:b.height+25}));
  const cachedEnd=hud(endTurn,(b,busy)=>JSON.stringify([b,busy,pressed,W.hovered(b)]),b=>({x:b.x-4,y:b.y-4,width:b.width+8,height:b.height+8}));
  G.render.realisticCombat = { stage, figure, playerFrame, playerHealthBox, enemyInfo:drawEnemyInfo, playerInfo:drawPlayerInfo, playerArt: style=>root+(players[style]||players.blade), enemyArt, enemyFlip, gunMuzzle, assetPaths, enemyPresets, roundPlaque:cachedRound, endTurn:cachedEnd, healthBar, pile:cachedPile, energySeal:cachedEnergy, dangerColor, bloodColor,
    intentRadius, secondaryRadius, pincerInfo,
    ui:{ink,thinFrame,infoSlip,slipWidth,healthValue,resourceLedger,playerLedger:playerInfo,secondaryControl,secondarySeal,intentCaption,intentSeal,sealReady,playerStatusRow,playerTemporaryChips} };
  W.combatPresentation = G.render.realisticCombat;
  G.render.realisticCombat.getStageCacheDebug=()=>({layers:[stageLayer,sceneStageLayer].filter(Boolean).length,bytes:[stageLayer,sceneStageLayer].filter(Boolean).reduce((n,c)=>n+c.width*c.height*4,0),maximumLayers:2});
})();
