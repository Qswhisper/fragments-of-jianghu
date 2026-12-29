/* Current-r8 card identity. Presentation only: native types and synergy flags. */
(() => {
  'use strict';
  const root='assets/ui/card-seals-v1/';
  const types={
    attack:{label:'攻击',icon:'hand-fist-fill',fill:'#772e28'},
    skill:{label:'技法',icon:'scroll-fill',fill:'#443a2f'},
    power:{label:'心法',icon:'infinity-bold',fill:'#514128'},
    status:{label:'状态',icon:'warning-circle-fill',fill:'#3d4140'},
    curse:{label:'诅咒',icon:'skull-fill',fill:'#44343d'},
    quest:{label:'任务',icon:'flag-fill',fill:'#47412d'}
  };
  const paths=Object.values(types).map(t=>root+t.icon+'.svg');
  let pending;
  function prepare(){return pending??=Promise.all(paths.map(p=>G.render.assets.getImageEntry(p).image.decode().catch(()=>null)));}
  function source(card){let c=card,depth=0;while(c?.sourceCard&&c.sourceCard!==c&&depth++<4)c=c.sourceCard;return c||{};}
  function meta(card){
    const c=source(card);if(!window.KGameRules?.modern(c.referenceRules||card?.referenceRules))return null;
    const kind=String(c.type||card.type||'').toLowerCase(),type=types[kind];
    if(!type)return null;
    const tags=[...(c.referenceSynergyTags||card.referenceSynergyTags||[])];
    if(c.strikeTag&&!tags.includes('打击类'))tags.push('打击类');
    if(c.defendTag&&!tags.includes('防御类'))tags.push('防御类');
    return {...type,kind,tags,iconPath:root+type.icon+'.svg'};
  }
  function seal(ctx,type,b){
    ctx.save();
    const single=type.kind==='attack'||type.kind==='skill';
    if(type.kind!=='attack')ctx.filter='grayscale(1) brightness(.72) sepia(.25)';
    G.render.assets.drawCombatCardStamp(ctx,b.x,b.y,b.width,single?26:b.height,{alpha:.97,tintColor:type.fill});
    ctx.filter='none';
    if(single){
      G.render.ui.drawLabel(ctx,type.kind==='attack'?'攻':'技',b.x+b.width/2,b.y+13,{size:21,color:'#efdfc0',align:'center',weight:'700',shadow:false,fontFamily:G.render.ui.getBodyFontFamily()});
    }else{
      const image=G.render.assets.getImageEntry(type.iconPath),size=b.width-7;
      if(image.loaded&&!image.failed)ctx.drawImage(image.image,b.x+(b.width-size)/2,b.y+3,size,size);
      G.render.ui.drawLabel(ctx,type.label,b.x+b.width/2,b.y+b.height-6.5,{size:8.2,color:'#efdfc0',align:'center',weight:'700',shadow:false,fontFamily:G.render.ui.getBodyFontFamily()});
    }
    ctx.restore();
  }
  function tags(ctx,type,b){
    // The reserved footer shares the body paper; only optional ink is added.
    if(!type.tags.length)return;
    const value=type.tags.join(' · '),font='700 10.5px "KGame Song",serif';
    ctx.save();ctx.font=font;
    const width=Math.min(b.width-12,ctx.measureText(value).width+16),left=b.x+(b.width-width)/2,mid=b.y+b.height/2;
    ctx.strokeStyle='rgba(62,43,24,.48)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(b.x+4,mid);ctx.lineTo(left-4,mid);ctx.moveTo(left+width+4,mid);ctx.lineTo(b.x+b.width-4,mid);ctx.stroke();
    G.render.ui.drawLabel(ctx,value,b.x+b.width/2,mid,{size:10.5,color:'#302319',align:'center',weight:'700',shadow:false,fontFamily:'"KGame Song",serif'});ctx.restore();
  }
  window.KGameCardSeals={meta,seal,tags,get ready(){return prepare();},paths,types};
})();
