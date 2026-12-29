/* Phone composition uses the same ink, seals and narrow wood slips as the stage. */
(function () {
  'use strict';
  const W=G.render.woodcut,P=G.render.realisticCombat,U=G.render.canvasUtils,A=G.render.assets;
  const ink=P.ui.ink,serif=G.render.ui.getBodyFontFamily();
  const controlFont=G.render.ui.getReadableFontFamily();
  const paper='#dfd3bf',muted='#b7a58a',red='#bc5548';
  function text(ctx,value,x,y,size=24,color=paper,align='left',width,mechanics=false,font=serif,weight=700){
    ctx.save();ctx.filter='opacity(1)';ctx.shadowColor='#080604';ctx.shadowBlur=1;ctx.shadowOffsetY=1;
    ink(ctx,value,x,y,size,color,align,weight,font,width,mechanics);ctx.restore();
  }
  function layer(ctx,key,b,paint){U.paintLayer(ctx,'mobile-combat:'+key,b,paint);}
  // Enemy HP/intent changes are small, frequent paints. A new whole-panel
  // Canvas forced a synchronous snapshot/upload at contact and first entry.
  // Keep its existing raster bounds while drawing these labels directly.
  function enemyLayer(ctx,b,paint){
    const d=U.density(ctx),x=Math.floor(b.x*d)/d,y=Math.floor(b.y*d)/d;
    const width=Math.ceil((b.x+b.width-x)*d)/d,height=Math.ceil((b.y+b.height-y)*d)/d;
    ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
    try{paint(ctx);}finally{ctx.restore();}
  }
  function intentAnchor(box){
    if(box.enemy?.refSide)return {x:(box.baseX??box.x)+box.width/2,y:box.referenceIntentY??66};
 
    if(box.referenceSlots>3){
      let x=Math.min(1160,(box.baseX??box.x)+box.width/2);const y=box.referenceIntentY??Math.max(x>496&&x<784?138:50,(box.baseY??box.y)-8);
      if(y<88&&x>494&&x<540)x=494;
      return {x,y};
    }
    // Three deep slots approach the round plaque and the phone menu: leave both clear.
    return {x:Math.max(788,Math.min(1096,(box.baseX??box.x)+box.width/2)),y:46};
  }
 
  function halo(ctx,value,x,y,size,color,width){
    ctx.save();ctx.filter='opacity(1)';ctx.shadowColor='rgba(4,3,2,.95)';ctx.shadowBlur=5;ctx.shadowOffsetY=1;
    ink(ctx,value,x,y,size,color,'center',700,serif,width);ctx.restore();
  }
  function noteRows(ctx,note,width,size) {
    ctx.save();ctx.font='700 '+size+'px '+serif;
    const rows=[];
    note.split(/\s*·\s*/).filter(Boolean).forEach(part=>{
      let row='';
      for(const ch of part){
        if(row&&ctx.measureText(row+ch).width>width){rows.push(row);row='';}
        row+=ch;
      }
      if(row)rows.push(row);
    });
    ctx.restore();return rows;
  }
  function slip(ctx,x,y,width,value,tone='neutral',size=22,height=28,font=serif,weight=700){
    // Reuse the original irregular wood-grain strip, including its red edge mark.
    const scale=height/18;ctx.save();ctx.filter='opacity(1)';ctx.translate(x,y);ctx.scale(scale,scale);
    P.ui.infoSlip(ctx,0,0,width/scale,value,tone,size/scale,font,weight);ctx.restore();
  }
  function round(ctx,state){
    const b={x:538,y:22,width:204,height:54},c=state.combat,turn=String(Math.max(1,c.turn||1));
    // No encounter line under the plaque; tapping the plaque opens 战况.
    layer(ctx,JSON.stringify([turn]),{x:532,y:18,width:216,height:62},brush=>{
      brush.fillStyle='rgba(7,8,8,.86)';brush.fillRect(b.x,b.y,b.width,b.height);
      P.ui.thinFrame(brush,b,'rgba(119,112,95,.24)');
      brush.fillStyle='rgba(171,152,119,.09)';brush.fillRect(b.x+18,b.y+12,22,1);brush.fillRect(b.x+b.width-40,b.y+12,22,1);
      brush.font='700 20px '+serif;const labelWidth=brush.measureText('回合').width;
      brush.font='700 40px '+serif;const numberWidth=brush.measureText(turn).width,start=640-(labelWidth+12+numberWidth)/2;
      text(brush,'回合',start,49,20,'#d8c7af');text(brush,turn,start+labelWidth+12,49,40,red);
    });
  }
  function playerLedgerTransform(L){
    const b=L.playerPanel,scale=Math.min((b.width-16)/P.playerHealthBox.width,1.28);
    return {x:b.x+8-P.playerHealthBox.x*scale,y:b.y-8-465*scale,scale};
  }
  function playerHealthBox(L){
    const b=P.playerHealthBox,{x,y,scale}=playerLedgerTransform(L);
    return {x:x+b.x*scale,y:y+b.y*scale,width:b.width*scale,height:b.height*scale};
  }
  function player(ctx,state,L){
    const b=L.playerPanel,{x,y,scale}=playerLedgerTransform(L);
    if(G.render.statusIcons){const row=P.ui.playerStatusRow(state);G.render.statusIcons.register('player',P.ui.playerTemporaryChips(state),row.x,row.y,row.options,{x,y,scale});}
    layer(ctx,'round-square:'+JSON.stringify([!!state.referencePincer,state.player,state.combat.comboCount,state.combat.comboDiscountUses,G.render.statusIcons?.stamp()]),{...b,y:b.y-8,height:b.height+8},brush=>{
      brush.save();brush.translate(x,y);brush.scale(scale,scale);P.ui.playerLedger(brush,state);brush.restore();
    });
  }
  function enemy(ctx,e,shown,box,firing){
    const x=box.baseX??box.x,y=box.baseY??box.y,w=box.width,cx=x+w/2;
    const d=shown.intentData||{},intent=W.enemyIntent(shown),preview=!!(d.previewDamage&&!d.damage);
    const value=preview?d.previewDamage:shown.intentValue,hasValue=value!==undefined&&value!==null&&value!==0;
    const turn=G.scenes.combat.feedback.turnStatus(e.id);
    const reference=Number.isInteger(e.refIndex);
    const mark=intent.mark||(turn==='next'?'下一位':firing?'射':preview?'预':d.damage||shown.intent==='attack'?'袭':d.block?'守':'势');
    const pincer=!!e.refSide,dense=box.referenceSlots>3||pincer;
    const anchor=intentAnchor(box),cy=anchor.y,r=P.intentRadius(true,dense),r2=P.secondaryRadius(true,dense),tags=G.scenes.combat.getEnemyStatusChips(e,false);
    // Caption follows the same ground plane as its figure, including held death slots.
    const captionY=y+box.height-66;
    const tagY=box.referenceSlots>3?captionY-27*Math.min(tags.length,4)-16:Math.min(Math.max(cy+44,154),captionY-112);
    const layerTop=Math.min(10,cy-r-10);
    const icons=!!G.render.statusIcons,status=reference&&!icons?W.referenceEnemyStatuses(tags):'',statusY=captionY+(dense?63:73);
    const bottom=pincer?captionY+54:box.referenceSlots>3?452:416;
 
    const rowWidth=Math.min(270,w-14),iconSize=dense?34:40,iconRow={x:cx-rowWidth/2,y:statusY-iconSize/2-4,options:{size:iconSize,gap:6,width:rowWidth}};
    const showIcons=reference&&icons&&tags.length>0;
    if(reference&&icons)G.render.statusIcons.register('enemy:'+e.id,tags,iconRow.x,iconRow.y,iconRow.options);
 
    enemyLayer(ctx,{x:x-34,y:layerTop,width:w+68,height:Math.max(bottom,status?statusY+12:0,showIcons?iconRow.y+iconSize+6:0)-layerTop},brush=>{
      P.ui.intentSeal(brush,anchor.x,cy,r,{mark,value:hasValue?value:null,danger:!!intent.danger&&!preview,dim:turn==='done'});
 
      const extra=shown.intentSecondary;
      if(extra){
        // Beside the seal, lower right; on the left instead where it would touch the round plaque or the menu.
        let sx=anchor.x+r+r2*.45;const sy=cy+r*.52,blocked=sy-r2<82&&(sx+r2>534&&sx-r2<746||sx+r2>1186);
        if(blocked)sx=anchor.x-r-r2*.45;
        P.ui.secondarySeal(brush,extra,sx,sy,r2,d.firearm,{dim:turn==='done'});
      }
      const caption=extra?P.ui.intentCaption(shown,preview,hasValue?value:null,extra):'';
      if(caption){
        brush.save();brush.font='700 19px '+serif;const cw=Math.min(w-8,brush.measureText(caption).width);brush.restore();
        // Keep clear of the round plaque at the top centre (only a line that reaches its height).
        const ly=cy+r+18;let cxp=Math.max(x+4+cw/2,Math.min(x+w-4-cw/2,anchor.x));
        if(ly-12<80)cxp=anchor.x<640?Math.min(cxp,534-cw/2):Math.max(cxp,746+cw/2);
        halo(brush,caption,cxp,ly,19,turn==='done'?'#a99a85':'#dcc8a4',w-8);
      }
      const note=turn==='done'?'已行动':reference&&turn==='next'?'下一位':intent.note;
      if(note){
        // Put the complete timing/defense text under its seal, inside its own
        // slot. Wrap at natural clauses; never squeeze a sentence into a line.
        const noteWidth=Math.min(228,w-12),noteX=Math.max(x+6+noteWidth/2,Math.min(x+w-6-noteWidth/2,anchor.x));
        let size=20,rows=noteRows(brush,note,noteWidth,size);
        if(rows.length>2){size=18;rows=noteRows(brush,note,noteWidth,size);}
        rows.forEach((row,i)=>halo(brush,row,noteX,cy+r+16+(caption?25:0)+i*(size+2),size,turn==='done'?'#a99a85':'#d0bda0'));
      }
      // Status marks stay at the figure's outer edge, rather than becoming a panel.
      if(!reference){
        tags.slice(0,4).forEach((tag,i)=>slip(brush,x+w-88,tagY+i*27,84,tag.text,'danger',21,26));
        if(tags.length>4)text(brush,'…',x+w-10,tagY+94,18,muted,'center');
      }
      const width=Math.min(270,w-14),left=cx-width/2;
      if(shown.aimHit)halo(brush,shown.aimHit,cx,captionY-(shown.theft?85:30),22,'#ffdea2',width);
      if(shown.theft){
        const t=shown.theft;
        halo(brush,'夺走「'+t.card+'」',cx,captionY-56,22,'#ffdeb0',width);
        halo(brush,(t.escaping?'下招逃走 · ':'')+t.risk,cx,captionY-28,21,'#ffb590',width);
      }
      text(brush,e.name,left,captionY,dense?20:24,'#e2d9ca','left',width);
      P.ui.healthValue(brush,e.hp,e.maxHp,left,captionY+(dense?25:32),dense?21:26,'left');
      if(e.block)text(brush,'守 '+e.block,left+width,captionY+(dense?25:32),dense?17:21,muted,'right');
      P.healthBar(brush,{x:left,y:captionY+(dense?42:52),width,height:dense?8:10},e.hp,e.maxHp,P.bloodColor);
      const action=(preview?'预告 · ':'')+(shown.intentLabel||'蓄势');
      if(reference){
        if(showIcons)G.render.statusIcons.paint(brush,tags,iconRow.x,iconRow.y,iconRow.options);
        else if(status)text(brush,status,left,statusY,dense?15:17,muted,'left',width);
      }else if(!dense)slip(brush,left,captionY+66,Math.min(width,action.length*20+24),action,intent.danger?'danger':'neutral',21,25);
    });
  }
  function pile(ctx,b,count,name){
    const kind=name==='抽牌'?'draw':'discard',painted=!!G.render.combatTools?.ready?.(kind);
    layer(ctx,JSON.stringify([b,count,name,W.hovered(b),painted]),{...b,height:Math.max(b.height,94)},brush=>{
      const x=b.x+(b.width-62)/2,y=b.y+24;
      A.drawCombatPanelSurface(brush,x,y,62,66,{hideNails:true,overlayAlpha:W.hovered(b)?.18:.36,stroke:'rgba(140,109,75,.26)',highlight:'rgba(180,144,93,.04)',lineWidth:1});
      if(!G.render.combatTools?.icon?.(brush,kind,{x:x+5,y:y+3,width:52,height:40})){
      brush.strokeStyle=count?'#d8c6ac':'#958778';brush.lineWidth=1.5;brush.save();brush.translate(x+31,y+24);
      if(name==='抽牌'){brush.save();brush.rotate(-.16);brush.strokeRect(-18,-11,17,23);brush.restore();brush.save();brush.rotate(.14);brush.strokeRect(-1,-14,17,23);brush.restore();}
      else{brush.strokeRect(-16,-13,17,23);brush.strokeRect(-5,-4,17,23);brush.beginPath();brush.moveTo(-12,17);brush.lineTo(15,17);brush.stroke();}
      brush.restore();
      }text(brush,count,x+31,y+51,27,count?paper:muted,'center');text(brush,name,b.x+b.width/2,b.y+10,22,muted,'center',undefined,false,controlFont,500);
    });
  }
  function controls(ctx,state,L){
    // These controls span opposite corners. Snapshot their actual areas during
    // departure instead of allocating an otherwise empty full-screen buffer.
    const part=(id,b,paint)=>{const q={x:b.x-32,y:b.y-32,width:b.width+64,height:Math.max(b.height,104)+64};if(G.render.combatDeparture?.control)return G.render.combatDeparture.control(ctx,id,q,paint);return paint(ctx);};
    // The 战况/旧物 plaques are retired; the larger 体力 seal takes their place beside the draw pile.
    if(state.referenceView&&L.energySeal&&P.energySeal)part('energy',L.energySeal,c=>P.energySeal(c,L.energySeal,state.player));
    part('draw',L.drawPile,c=>pile(c,L.drawPile,state.combat.drawPileCount,'抽牌'));part('discard',L.discardPile,c=>pile(c,L.discardPile,state.combat.discardPileCount,'弃牌'));
    const b=L.endTurn,busy=G.scenes.combat.feedback.isBusy()||(G.main?.canEndTurn?.()===false),active=!busy&&W.hovered(b);
    const paintEnd=c=>layer(c,JSON.stringify([b,busy,active]),b,brush=>{
      const face={x:b.x+4,y:b.y+8,width:b.width-8,height:94};
      brush.fillStyle='rgba(8,7,6,.82)';brush.fillRect(face.x,face.y,face.width,face.height);P.ui.thinFrame(brush,face);
      A.drawCombatPanelSurface(brush,face.x+7,face.y+7,face.width-14,face.height-14,{overlayAlpha:active?.17:.29,stroke:'rgba(142,109,71,.40)',highlight:'rgba(180,144,93,.06)',lineWidth:1});
      if(busy){brush.fillStyle='rgba(6,6,5,.43)';brush.fillRect(face.x,face.y,face.width,face.height);}
      text(brush,'结束回合',face.x+face.width/2,face.y+47,28,busy?'#ada294':'#eee4d3','center');
    });
    part('end',b,c=>{if(G.render.journeyMotion)G.render.journeyMotion.surface(c,'combat-end',b,{enabled:!busy,entry:false,lift:0},()=>paintEnd(c));else paintEnd(c);});
    if(G.relicRuntime?.hasRelic(state,'cheat_cuff'))part('cuff',L.cheatCuff,c=>layer(c,'cuff:'+JSON.stringify([L.cheatCuff,G.relicRuntime.canUseCheatCuff(state)]),L.cheatCuff,brush=>slip(brush,L.cheatCuff.x,L.cheatCuff.y+30,L.cheatCuff.width,'袖口换牌','muted',21,30,controlFont,500)));
  }
  G.render.mobileCombat={round,player,playerHealthBox,enemy,controls,intentAnchor};
})();
