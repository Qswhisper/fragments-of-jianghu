/* Illustrated places and a single decision focus. Scene modules retain transactions. */
(function(){
  'use strict';
  const A=G.render.assets,W=G.render.woodcut,M=G.render.journeyMaterials,B=G.render.journeyBook;
  // The shop wall carries two empty display boards (shop-interior.png) so goods stand on wood.
  const root='assets/journey/redesign-20261005/',art={shop:'assets/journey/shop-20261128/shop-shelves.png',reward:root+'reward-ground.png'};
  const coinArtPath='assets/journey/north-20261215/coins.webp';
  A.getImageEntry(coinArtPath);
  // All spoils rest on the same paper. The ink and the receipt seal belong
  // to the slip, so the amount travels with it through the handoff.
  function goodsSlip(c,b,o,{readable=true,overview=true,received=false}={}){
    M.sheet(c,b);
    const money=Number.isFinite(o.coins),x=b.x+16,y=b.y+(overview?192:165);
    const imageBox=readable?box(x,b.y+(overview?22:8),b.width-32,overview?130:142):box(b.x+24,b.y+20,b.width-48,114);
    c.save();
    if(readable){
      c.shadowColor='#30180480';c.shadowOffsetY=4;c.shadowBlur=6;
      if(overview){
        c.fillStyle='#72492c77';
        c.fillRect(x-1,y-29,b.width-30,1);
      }
    }
    W.image(c,money?coinArtPath:A.getRelicPath(o.id),imageBox);
    c.restore();
    M.ink(c,o.name,x,y,22);
    if(money){
      M.ink(c,String(o.coins)+(o.name==='铜钱'?' 文':''),x,y+49,34,'#50301b');
      if(received)M.seal(c,b.x+b.width-48,b.y+b.height-49,46,'收',.92);
    }else wrap(c,o.description,x,y+22,b.width-32,17,'#51422f',5);
  }
  const coinGain=lines=>{for(const s of lines||[]){const m=/^铜钱 \+(\d+)$/.exec(s);if(m)return +m[1];}return 0;};
  const nemesisScenes=Object.fromEntries(['chief','mack'].flatMap(family=>['blade','revolver','carbine','rifle'].map(stage=>[family+'-'+stage,'assets/journey/integration-20261005/nemesis-'+family+'-'+stage+'.png'])));
  const box=(x,y,width,height)=>({x,y,width,height}),inside=(p,b)=>p&&p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;
  const ink=(c,s,x,y,size=20,color='#dbceb5',align='left')=>W.text(c,String(s||''),x,y,size,color,align,600,true);
  const wrap=(c,s,x,y,width,size=18,color='#c4bba9',lines=4)=>W.wrap(c,s,x,y,width,size,color,lines);
  function place(c,path){c.fillStyle='#101619';c.fillRect(0,0,1280,720);A.drawImageCover(c,path,0,0,1280,720);}
  function wash(c,b,alpha=.74){const g=c.createLinearGradient(b.x,0,b.x+b.width,0);g.addColorStop(0,'rgba(8,13,15,0)');g.addColorStop(.15,'rgba(8,13,15,'+alpha+')');g.addColorStop(.85,'rgba(8,13,15,'+alpha+')');g.addColorStop(1,'rgba(8,13,15,0)');c.fillStyle=g;c.fillRect(b.x,b.y,b.width,b.height);}
  function card(c,entry,b,rotation=0,draw=true){
    c.save();c.translate(b.x+b.width/2,b.y+b.height/2);c.rotate(rotation);
    if(draw&&G.main.getSceneName()!=='shop'){B.card(c,entry,box(-b.width/2,-b.height/2,b.width,b.height));c.restore();return;}
    const U=G.render.canvasUtils,pad=24,density=U.density(c),key='counter-card-v4:'+(entry.referenceCard?[entry.id,entry.name,entry.text,entry.cost,entry.artPath,entry.referenceRarity].join('|'):entry.name)+':'+b.x+':'+b.y+':'+b.width+':'+b.height;
    const layer=U.cachedLayer(key,b.width+pad*2,b.height+pad*2,density,brush=>{
      brush.save();brush.translate(pad,pad);brush.shadowColor='#070402b0';brush.shadowBlur=12;brush.shadowOffsetX=8;brush.shadowOffsetY=9;


      const k=b.width/150;brush.fillStyle='#2c2114';brush.fillRect(20*k,b.height-16*k,b.width-34*k,7);brush.shadowColor='transparent';
      // The counter already caches this entire card. Paint the face directly
      // into it so the lettering is sampled only once when the card tilts.
      // Prewarming may run while the map is still the active scene.
      B.card(brush,{...entry,skipCache:true,counterFrame:true},box(0,0,b.width,b.height));
      // Lantern at x550: warmer/brighter tops near it, darker contact edge below.
      const shade=brush.createLinearGradient(0,0,b.width,b.height),distance=Math.min(1,Math.abs(b.x+b.width/2-550)/550);
      shade.addColorStop(0,'rgba(127,85,39,'+(.10+distance*.17)+')');shade.addColorStop(.55,'rgba(116,80,43,.08)');shade.addColorStop(1,'rgba(34,22,14,.24)');
      // Multiply also paints empty pixels. Keep the light inside the metal rim.
      const edge=window.KGameCardRarity?.tier(entry.referenceRarity)?KGameCardRarity.counterInset*k:0;
      brush.globalCompositeOperation='multiply';brush.fillStyle=shade;
      brush.fillRect(edge,edge,b.width-2*edge,b.height-2*edge);brush.restore();
    });if(draw)c.drawImage(layer,-b.width/2-pad,-b.height/2-pad,b.width+pad*2,b.height+pad*2);c.restore();return layer;
  }
  function priceDisplay(offer,unit,soldProgress){
    const sold=offer.sold&&soldProgress>=.5;
    return {text:sold?'已售出':offer.price+' '+unit,alpha:offer.sold?Math.abs(2*soldProgress-1):1,sold};
  }
  function tag(c,b,label,alpha=1){
    c.save();c.translate(b.x+b.width/2,b.y+b.height/2);c.rotate(-.025);
    M.sheet(c,box(-b.width/2,-b.height/2,b.width,b.height));
    c.globalAlpha*=alpha;M.ink(c,label,0,0,window.KGAME_MOBILE?23:19,'#48382b','center');c.restore();
  }
  function relicTag(c,b,o,unit='大洋',soldProgress=1){
    const paper=box(b.x-15,b.y+84,b.width+30,58);M.sheet(c,paper);
    M.ink(c,o.name,paper.x+paper.width/2,paper.y+18,window.KGAME_MOBILE?23:17,'#382b20','center');
    const price=priceDisplay(o,unit,soldProgress);
    c.save();c.globalAlpha*=price.alpha;
    M.ink(c,price.text,paper.x+paper.width/2,paper.y+42,window.KGAME_MOBILE?24:19,price.sold?'#64543d':'#74382b','center');c.restore();
  }
  // Goods stand on the upper wall board (top edge y167, x451–922 on the shop wall),
  // three to a page, with the price tag pinned to the board's front edge.
  const SHELF={top:167,centers:[508,690,852]},opaqueBounds=new Map();
  function itemBounds(image,path){
    // Paintings carry transparent margins; measure the opaque part once so the object itself sits on the board.
    if(opaqueBounds.has(path))return opaqueBounds.get(path);
    const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,k=Math.min(1,128/Math.max(w,h)),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
    let r={x:0,y:0,width:w,height:h};
    try{
      const g=Object.assign(document.createElement('canvas'),{width:cw,height:ch}).getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,cw,ch);
      const d=g.getImageData(0,0,cw,ch).data;let x0=cw,y0=ch,x1=-1,y1=-1;
      for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(d[(y*cw+x)*4+3]>40){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
      if(x1>=0)r={x:x0/k,y:y0/k,width:(x1-x0+1)/k,height:(y1-y0+1)/k};
    }catch{}
    opaqueBounds.set(path,r);return r;
  }
  function standOnShelf(c,path,cx,maxW,maxH){
    const entry=A.getImageEntry(path);if(!entry?.loaded)return;
    const image=entry.image,r=itemBounds(image,path),scale=Math.min(maxW/r.width,maxH/r.height),w=r.width*scale,h=r.height*scale,base=SHELF.top+2;
    const shadow=c.createRadialGradient(cx,base,1,cx,base,w*.6);shadow.addColorStop(0,'rgba(8,5,3,.62)');shadow.addColorStop(1,'rgba(8,5,3,0)');
    c.save();c.fillStyle=shadow;c.beginPath();c.ellipse(cx,base,w*.6,6,0,0,Math.PI*2);c.fill();c.restore();
    c.drawImage(image,r.x,r.y,r.width,r.height,cx-w/2,base-h,w,h);
  }
  function shelfTag(c,b,o,unit,soldProgress,layout){
    const phone=layout.phone,w=b.width-6,h=layout.tagHeight;
    c.save();c.translate(b.x+b.width/2,SHELF.top+8+h/2);c.rotate(-.014);M.sheet(c,box(-w/2,-h/2,w,h));
    M.ink(c,o.name,0,-h/2+(phone?16:15),phone?22:17,'#382b20','center');
    const price=priceDisplay(o,unit,soldProgress);c.globalAlpha*=price.alpha;
    M.ink(c,price.text,0,-h/2+(phone?40:36),phone?22:18,price.sold?'#64543d':'#74382b','center');c.restore();
  }


  function shopBackground(c){place(c,art.shop);if(M.barOn?.())return;const g=c.createLinearGradient(0,0,0,150);g.addColorStop(0,'#080f14bf');g.addColorStop(1,'#080f1400');c.fillStyle=g;c.fillRect(0,0,1280,150);}
  // With the bar, the receipt band takes the hint's place under the title on phones.
  const shopNoteShown=s=>!!s.shop?.note&&(!s.referenceView||s.shop.mode==='browse'&&!s.shop.purchaseSelection);
  function shopHeading(c,s,title){if(M.barOn?.()){const y=M.headingTop()+4;M.pageShade(c,'shop');M.headingBackdrop(c,'shop');M.pageTitle(c,title,54,y,42);if(window.KGAME_MOBILE&&s.shop?.mode!=='remove'&&!shopNoteShown(s))ink(c,'长按商品细读',58,y+50,22,'#d7c9af');return;}M.pageTitle(c,title,54,57,42);ink(c,M.currencyLabel(s)+' '+s.player.gold,58,104,23,'#ccb280');G.render.journeyMotion?.resourceCue(c,'gold',box(51,82,155,38),{x:222,y:104,size:22});if(window.KGAME_MOBILE&&s.shop?.mode!=='remove')ink(c,'长按商品细读',58,145,22,'#d7c9af');}
  // Reference shops: same shelf on every screen. Phones keep their larger type in two short lines that clear the cards below;
  // on desktop the page sign rests on the lower board.
  const shopGoodsLayout=state=>{
    if(!window.KGameRules?.modern(state.referenceRules))return null;
    const phone=!!window.KGAME_MOBILE,tagHeight=phone?52:48;
    const iconW=phone?112:100,iconH=phone?96:88;
    // The medicine strip responds for 44 CSS pixels from the very top, even
    // over an empty slot. Keep the whole sign below it on short touchscreens.
    const top=Math.max(72,Math.ceil(47/Math.min(innerWidth/1280,innerHeight/720)));
    return {shelf:true,phone,tagHeight,boxes:SHELF.centers.map(x=>box(x-76,SHELF.top-100,152,108+tagHeight)),icons:SHELF.centers.map(x=>box(x-iconW/2,SHELF.top+2-iconH,iconW,iconH)),pager:phone?(M.barOn?.()?box(936,top,292,50):box(318,8,376,50)):box(562,256,256,46)};
  };
  const checkoutCardBox=relic=>relic?box(200,232,270,250):box(210,185,244,361);
  const receiptCardBox=()=>{const b=box(474,178+(M.rewardDrop?.()||0),236,350);return G.render.journeyMotion?.rect('receipt-card',b)||b;};

  function counterLighting(){
    const U=G.render.canvasUtils;
    // These soft fields only translate or scale. Rasterize their gradients once
    // so the first lift does not create several large gradients on the live canvas.
    const falloff=U.cachedLayer('counter-falloff',2688,1520,.25,brush=>{
      const g=brush.createRadialGradient(1344+54,760,80,1344+76,798,650);
      g.addColorStop(0,'rgba(13,17,20,.22)');
      g.addColorStop(.45,'rgba(12,17,21,.46)');
      g.addColorStop(1,'rgba(10,15,20,.68)');
      brush.fillStyle=g;brush.fillRect(0,0,2688,1520);
    });
    const glow=U.cachedLayer('counter-glow',560,608,.25,brush=>{
      const g=brush.createRadialGradient(280,280,18,280,312,264);
      g.addColorStop(0,'rgba(185,126,62,.19)');
      g.addColorStop(.55,'rgba(155,91,43,.09)');
      g.addColorStop(1,'rgba(145,77,38,0)');
      brush.fillStyle=g;brush.fillRect(0,0,560,608);
    });
    const shadow=U.cachedLayer('counter-shadow',96,96,1,brush=>{
      const g=brush.createRadialGradient(48,48,4.8,48,48,48);
      g.addColorStop(0,'rgba(8,6,5,.58)');g.addColorStop(1,'rgba(8,6,5,0)');
      brush.fillStyle=g;brush.fillRect(0,0,96,96);
    });
    return {falloff,glow,shadow};
  }
  function counterLight(c,pose){
    if(!pose||pose.shade<=0)return;
    const b=pose.shape,x=b.x+b.width*.52,y=b.y+b.height*.43;
    const {falloff,glow,shadow}=counterLighting(),alpha=c.globalAlpha;
    c.save();
    c.globalAlpha=alpha*pose.shade;
    c.drawImage(falloff,x-1344,y-760,2688,1520);
    c.globalAlpha=alpha*pose.light;
    c.drawImage(glow,x-280,y-280,560,608);
    c.globalAlpha=alpha*pose.shade*pose.itemAlpha;
    c.drawImage(shadow,x+10-b.width*.71,b.y+b.height-32,b.width*1.42,60);
    c.restore();
  }
  let warmedStock='';
  function warmCounter(c,state,L){
    if(G.render.journeyMotion.disabled()||document.fonts.status!=='loaded')return;
    const slots=G.scenes.shop.getCardBoxes(L);
    const stock=state.shop.cardOffers.filter((offer,index)=>offer&&!offer.sold&&!slots[index]?.hidden);
    if(!stock.length||stock.some(offer=>offer.artPath&&!A.getImageEntry(offer.artPath).loaded))return;
    const key=JSON.stringify([A.getRevision(),G.render.canvasUtils.density(c),stock.map(o=>[o.id,o.name,o.artPath,o.text,o.cost])]);
    if(key===warmedStock)return;
    warmedStock=key;
    counterLighting();
    c.save();c.globalAlpha=0;
    M.sheet(c,box(620,154,546,452));
    c.restore();
    const b=checkoutCardBox(false);
    for(const offer of stock)card(c,offer,b,0,false);
  }
  function warmShopEntry(c,offers){
    const shop=G.scenes.shop,slots=shop.getCardBoxes(shop.getLayout());
    const raster=document.createElement('canvas');
    raster.width=slots.length;raster.height=1;
    const sample=raster.getContext('2d',{willReadFrequently:true});
    slots.forEach((b,i)=>{
      if(offers[i]&&!b.hidden)sample.drawImage(card(c,offers[i],b,0,false),i,0,1,1);
    });
    // Flush the prepared layers while the outgoing page is still visible.
    sample.getImageData(0,0,raster.width,1);
  }
  function checkout(c,state,offer,remove=false,local=null){
    // Goods remain on the same counter; only the merchant's bill comes forward.
    const appear=local?.bill??G.render.journeyMotion.enter(0,220);if(!local)wash(c,box(80,135,1140,478),.80*appear);
    const S=G.scenes.shop,L=S.getLayout(),selection=state.shop.purchaseSelection;
    const origin=remove?(G.journeyShell?null:S.getRemoveBoxes(state.shop.deckEntries,L,state.shop.removePage).find(b=>b.index===state.shop.removeSelectedIndex)):selection?(selection.type==='relic'?(shopGoodsLayout(state)?.icons||S.getRelicBoxes(L)):S.getCardBoxes(L))[selection.index]:null;
    const target=checkoutCardBox(!remove&&offer.type==='relic'),t=G.render.journeyMotion.enter(0,280);
    const shown=local?.shape||(origin&&!origin.hidden?Object.fromEntries(['x','y','width','height'].map(k=>[k,origin[k]+(target[k]-origin[k])*t])):target);
    const sample=G.render.placeMotion;
    sample?.note('itemBox',shown);
    sample?.note('item',local?.itemAlpha??1);
    c.save();c.globalAlpha*=local?.itemAlpha??1;
    if(remove||offer.type!=='relic'){
      // Reuse the final-size card raster throughout the lift, rather than
      // caching a new bitmap for every interpolated rectangle.
      c.save();c.translate(shown.x,shown.y);c.scale(shown.width/target.width,shown.height/target.height);c.translate(-target.x,-target.y);card(c,offer,target,local?.tilt??(-.055*t));c.restore();
    }
    else W.image(c,G.render.assets.getRelicPath(offer.id),shown);
    c.restore();
    sample?.note('bill',appear);
    sample?.note('billButtons',(local?.buttons??1)*appear);
    if(appear===0)return;
    c.save();c.translate(0,(1-appear)*12);c.globalAlpha*=local?appear:.25+.75*appear;
    c.save();c.translate(893,380);c.rotate(-.012);M.sheet(c,box(-273,-226,546,452));c.restore();
    M.ink(c,remove?'划去旧招':offer.name,652,198,33,'#362b23');
    wrap(c,remove?'本次只撤去第 '+(state.shop.removeSelectedIndex+1)+' 张「'+offer.name+'」。':offer.text||offer.description,652,237,460,window.KGAME_MOBILE?26:22,'#443322',4);
    const cost=remove?state.shop.removeCost:offer.price;
    const settled=remove&&state.shop.referenceRemovalPaid;
    M.ink(c,settled?'本次无需再付':'价钱  '+cost+' '+M.currencyLabel(state),652,390,27,'#743a2d');M.ink(c,settled||local?.settled||offer.referenceBlockReason?'现有  '+state.player.gold+' '+M.currencyLabel(state):state.player.gold<cost?'现有  '+state.player.gold+' '+M.currencyLabel(state)+' · 余额不足':M.currencyLabel(state)+'  '+state.player.gold+' → '+(state.player.gold-cost),652,436,22,'#584936');
    const destination=offer.group==='potions'?'收进药囊':offer.type==='relic'?'收下即生效':'招式加入行囊';
    const extra=remove?'牌组 '+state.player.masterDeckNames.length+' → '+(state.player.masterDeckNames.length-1)+' 张':state.player.gold<cost?'尚缺 '+(cost-state.player.gold)+' '+M.currencyLabel(state):destination;
    M.ink(c,local?.settled?destination:offer.referenceBlockReason||extra,652,480,offer.referenceBlockReason&&window.KGAME_MOBILE?23:18,offer.referenceBlockReason?'#803929':'#69543d');
    c.save();c.globalAlpha*=local?.buttons??1;
    M.action(c,G.scenes.shop.getLayout().removeCancel,'再想想',{paper:true});M.action(c,G.scenes.shop.getLayout().removeConfirm,remove?'确认撤去':'确认成交',{primary:true,enabled:state.player.gold>=cost&&offer.referenceCanPurchase!==false&&!local?.settled});
    c.restore();c.restore();
  }
  function shop(state,c){
    const motion=G.render.placeMotion;
    motion?.begin();
    const local=motion?.shopPose(state),title=state.shop.mode==='remove'?'掌柜替你划账':'暗巷黑市';
    shopBackground(c);
    if(state.shop.referenceNoCards){
      const shade=c.createLinearGradient(0,380,0,720);
      shade.addColorStop(0,'#130e0900');shade.addColorStop(.72,'#130e0966');shade.addColorStop(1,'#130e0900');
      c.save();c.fillStyle=shade;c.fillRect(0,380,1280,340);c.restore();
    }
    if(!local)shopHeading(c,state,title);
    G.render.journeyMotion.panel(c,()=>shopContent(state,c,local));
    if(local)shopHeading(c,state,title);
  }
  function shopContent(state,c,local){
    const s=state.shop,S=G.scenes.shop,L=S.getLayout(),sample=G.render.placeMotion;
    const matching=(type,i)=>local?.selection.type===type&&local.selection.index===i;
    if(s.mode==='remove'){
      if(Number.isInteger(s.removeSelectedIndex)&&G.journeyShell){
        // Full-list selection leads directly to its original card and bill.
        // Old page controls were inactive here and referred to an unrelated page.
        const e=s.deckEntries.find(e=>e.index===s.removeSelectedIndex);checkout(c,state,e,true);
      }else{
      ink(c,'摊开行囊，选一式撤去。',106,197,25);ink(c,s.referenceRemovalPaid?'本次无需再付':'撤招费 '+s.removeCost+' '+M.currencyLabel(state),window.KGAME_MOBILE?630:106,window.KGAME_MOBILE?197:240,window.KGAME_MOBILE?24:20,'#bfa67e');
      S.getRemoveBoxes(s.deckEntries,L,s.removePage).forEach(b=>{const e=s.deckEntries.find(e=>e.index===b.index);if(s.removeSelectedIndex!==b.index)card(c,e,b,b.rotation);tag(c,box(b.x,b.y+b.height+10,b.width,32),e.referenceLocked?'不可撤去':'第 '+(e.index+1)+' 张');});
      const count=Math.ceil(s.deckEntries.length/S.getRemovePageSize()),page=s.removePage||0;
      M.action(c,L.removePrev,'前一叠',{enabled:page>0});M.action(c,L.removeNext,'后一叠',{enabled:page+1<count});ink(c,(page+1)+' / '+count,504,L.removeNext.y+L.removeNext.height/2,23,'#bfa67e','center');M.action(c,L.backButton,'收起行囊',{enabled:!s.referenceRemovalPaid});
      if(Number.isInteger(s.removeSelectedIndex)){const e=s.deckEntries.find(e=>e.index===s.removeSelectedIndex);checkout(c,state,e,true);}
      }
    }else{
      if(!local&&sample&&state.referenceView&&!window.KGameSceneHandoff?.settlingScene())warmCounter(c,state,L);
      const unit=M.currencyLabel(state);
      S.getCardBoxes(L).forEach((b,i)=>{
        const o=s.cardOffers[i];if(!o||b.hidden)return;
        const layer=matching('card',i)?local:null,soldProgress=layer?.soldTag??1;
        c.save();c.globalAlpha*=o.sold?.36*soldProgress:1;
        if((s.purchaseSelection?.type!=='card'||s.purchaseSelection.index!==i)&&!layer?.maskStock){
          G.render.journeyMotion.surface(c,'shop-stock:'+i,b,{enabled:!o.sold&&!s.purchaseSelection,distance:8,lift:2,delay:i*24},()=>{if(!o.referenceEmpty)card(c,o,b,b.rotation);});
        }
        c.restore();
        const price=priceDisplay(o,unit,soldProgress);
        tag(c,box(b.x,b.y+b.height+8,b.width,34),price.text,price.alpha);
      });
      const goods=shopGoodsLayout(state);
      (goods?.boxes||S.getRelicBoxes(L)).forEach((b,i)=>{
        const o=s.relicOffers[i];if(!o)return;
        const layer=matching('relic',i)?local:null,soldProgress=layer?.soldTag??1;
        c.save();c.globalAlpha*=o.sold?.35*soldProgress:1;
        if((s.purchaseSelection?.type!=='relic'||s.purchaseSelection.index!==i)&&!layer?.maskStock){
          G.render.journeyMotion.surface(c,'shop-relic:'+i,b,{enabled:!o.sold&&!s.purchaseSelection,distance:5,lift:1},()=>{if(o.referenceEmpty)return;const path=G.render.assets.getRelicPath(o.id);if(goods?.shelf)standOnShelf(c,path,b.x+b.width/2,goods.phone?112:100,goods.phone?96:88);else W.image(c,path,box(b.x+15,b.y,b.width-30,82));});
        }
        c.restore();if(goods?.shelf)shelfTag(c,b,o,unit,soldProgress,goods);else relicTag(c,b,o,unit,soldProgress);
      });
      c.save();const stockAlpha=1-.44*(local?.bill??0);c.globalAlpha*=stockAlpha;sample?.note('stockControls',stockAlpha);
      if(!shopNoteShown(state)&&!s.purchaseSelection&&s.referenceGreeting!==false){
        const y=window.KGAME_MOBILE?218:168;
        wash(c,box(15,y-23,336,46),.64);
        ink(c,'“看中了，就拿近些。”',52,y,window.KGAME_MOBILE?24:22,'#e5cfab');
      }
      if(!s.referenceNoRemoval){M.action(c,L.removeButton,'撤去旧招');ink(c,s.removeCost+' '+M.currencyLabel(state),1114,579,17,'#baa78b','center');}M.action(c,L.leaveButton,'出门',{primary:true});
      if(!s.referenceNoCards&&(window.KGAME_MOBILE||s.referenceBrowse)){const ref=s.referenceBrowse;M.action(c,L.browsePrev,'前一叠',{enabled:ref?ref.page>0:!!s.browsePage});M.action(c,L.browseNext,'后一叠',{enabled:ref?ref.page+1<ref.pages:!s.browsePage});ink(c,ref?(ref.page+1)+' / '+ref.pages+' · '+ref.count+' 式':(s.browsePage?'4–5':'1–3')+' / '+s.cardOffers.length+' 式',450,L.browseNext.y+L.browseNext.height/2,23,'#d2bea0','center');}
      c.restore();
      sample?.note('counterShade',local?.shade??0);
      sample?.note('counterLight',local?.light??0);
      sample?.note('soldTag',local?.soldTag??1);
      counterLight(c,local);
      if(s.purchaseSelection){const q=s.purchaseSelection,o=(q.type==='relic'?s.relicOffers:s.cardOffers)[q.index];checkout(c,state,{...o,type:q.type},false,local);}
      else if(local?.billState)checkout(c,local.billState,{...local.offer,type:local.selection.type},false,local);
    }
    // The receipt band keeps to the left column, clear of the first good's tag (x 432 on).
    if(s.note&&(!state.referenceView||s.mode==='browse'&&!s.purchaseSelection)){const note=local?.note??1;sample?.note('shopNote',note);c.save();c.globalAlpha*=note;const ref=state.referenceView,phone=!!window.KGAME_MOBILE,size=phone?22:17,most=ref?(phone?2:3):1,lines=ref?Math.min(most,Math.max(1,Math.ceil([...s.note].length/Math.floor(352/(size+1))))):1,y=ref?(phone?166:168):phone?176:665;wash(c,box(24,y,ref?400:920,ref?20+lines*(size+7):48),.8);wrap(c,s.note,54,y+(ref?10:12),ref?352:880,ref?size:phone?24:17,'#d7c9af',most);c.restore();}
  }
  const detailBox=box(624,608,224,54);
  function nemesisScene(n,source){
    return G.render.woodcut.combatPresentation.enemyArt({templateId:source.sourceTemplateId,kind:'nemesis',firearmStage:n.firearmStage});
  }
  function nemesis(state,c){
    const n=state.nemesisIntro,source=G.nemesis.getEntryById(state,n.entryId),threat=n.firearmThreat||G.nemesis.getFirearmThreat(source);
    // Subject, wet ground and illumination are painted together in the source.
    const R=G.render.woodcut.combatPresentation;
    G.render.realisticCombat.stage(c,state);
    R.figure(c,nemesisScene(n,source),box(60,116,440,490),false);
    wash(c,box(540,90,720,620),.38);
    ink(c,source.inheritedIntel&&!source.history?.length?'追缉接续':'旧仇再会',62,65,33,'#c7b79a');ink(c,n.name,624,137,Math.min(49,Math.floor(540/n.name.length)),'#eee0c4');ink(c,n.title+' · '+n.level+' 阶',628,183,21,'#c9ab84');
    // Keep the full personalized quote and history in the optional record.
    wrap(c,'“'+G.nemesis.getIntroLine(source)+'”',628,231,555,25,'#d7ccba',2);
    ink(c,'这次的准备',628,318,18,'#b59b77');wrap(c,n.adaptation?n.adaptation.name+' · '+n.adaptation.description:n.note,628,346,550,21,'#e0d0b3',3);
    if(threat.steps.length){ink(c,n.firearmLabel,628,430,26,'#dca778');wrap(c,threat.steps.join(' → '),628,464,550,20,'#d4c6ae',2);wrap(c,threat.summary,628,509,550,19,'#d9b58b',2);}
    else wrap(c,n.revengeLine,628,438,550,21,'#c4bba9',3);
    M.action(c,detailBox,'交锋记忆');M.action(c,G.scenes.nemesis.getLayout().fight,'拔刀迎战',{primary:true});
  }
  const oldNemesisUpdate=G.scenes.nemesis.update;
  G.scenes.nemesis.update=function(state,input){const clicks=G.main.consumeClicks();if(clicks.some(p=>inside(p,detailBox))){G.journeyShell.openEnemyRecord(state.nemesisIntro.entryId);return state;}const original=G.main.consumeClicks;G.main.consumeClicks=()=>clicks;try{return oldNemesisUpdate(state,input);}finally{G.main.consumeClicks=original;}};
  function reward(state,c){
    if(state.reviewPanel){originalReward(state,c);return;}
    const r=state.reward,receipt=state.reviewReceipt;
    const handoff=window.KGameSceneHandoff,departure=handoff?.rewardDeparture();
    const ending=window.KGameClosingMotion?.rewardAlpha()??1;
    const content=(departure?.content??1)*ending,ledger=(departure?.ledger??1)*ending;
    if(r.referenceContact)G.render.referencePolish.contactStage(state,c);
    else if(r.referenceUpgrade&&!receipt){
      G.render.realisticJourney.stage(c,state,'reward');
      if(ledger){c.save();c.globalAlpha*=ledger;M.ledger(c,state);c.restore();}
    }
    else{
      const blend=handoff?.paintSpoils(c,state)??null;
      if(blend===null)G.render.realisticCombat.stage(c,state);
      if(receipt?.caption){
        // The empty street has bright sky behind the otherwise dim receipt heading.
        const sky=c.createLinearGradient(0,95,0,400);
        sky.addColorStop(0,'rgba(8,13,15,.62)');sky.addColorStop(1,'rgba(8,13,15,0)');
        c.save();c.fillStyle=sky;c.fillRect(0,0,1280,400);c.restore();
      }
      if(M.barOn?.()){c.save();c.globalAlpha*=blend??1;M.pageShade(c,'reward');c.restore();}else wash(c,box(320,0,920,655),.57*(blend??1));
      c.save();
      c.globalAlpha*=content*(handoff?.spoilsFade(48,165)??1);
      if(content)M.headingBackdrop(c,'reward');
      c.restore();
      if(ledger){c.save();c.globalAlpha*=ledger;M.ledger(c,state,{x:42,y:614,width:328,compact:true});c.restore();}
    }
    if(content){c.save();c.globalAlpha*=content;G.render.journeyMotion.panel(c,()=>rewardContent(state,c,r,receipt));c.restore();}
  }


  const titleY=()=>M.barOn?.()?M.headingTop():66;
  const draftMotion=(()=>{
    const R=G.render.realisticJourney,U=G.render.canvasUtils;
    const smooth=(age,start,end)=>{
      const t=Math.max(0,Math.min(1,(age-start)/(end-start)));
      return t*t*(3-2*t);
    };
    const mix=(a,b,t)=>a+(b-a)*t,shift=(b,x,y)=>({...b,x:b.x+x,y:b.y+y});
    const blend=(a,b,t)=>box(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.width,b.width,t),mix(a.height,b.height,t));
    const receiptAt=()=>box(474,178+(M.rewardDrop?.()||0),236,350),hd=()=>M.rewardDrop?.('head')||0,bd=()=>M.rewardDrop?.()||0;
    let cue=null,stock=null,picked=null,trace={};
    const enabled=()=>!G.render.journeyMotion.disabled();
    const active=()=>!!cue&&enabled();
    function focusStyle(reward,index,transition){
      const selected=reward.reviewSelectedIndex;
      const end={dim:selected==null||selected===index?0:.30,border:selected===index?1:0};
      if(transition?.kind!=='focus')return end;
      const from=transition.from[index]||end,t=smooth(transition.age,0,212);
      return {dim:mix(from.dim,end.dim,t),border:mix(from.border,end.border,t)};
    }
    const change=(before,after)=>{
      const outgoing=cue;cue=null;
      if(!enabled()||before.scene!=='reward'||after.scene!=='reward'||before.reviewPanel||after.reviewPanel)return false;
      const old=before.reward,r=after.reward;
      if(!old||!r||r.received)return false;
      const selected=old.options[old.reviewSelectedIndex];
      if(old.referenceSpoilsOverview&&r.referenceDecisionDraft&&stock&&selected?.id===stock.option.id&&selected?.action===stock.option.action){
        cue={kind:'unfold',age:0,duration:640,cover:stock,old};
      }else if(old.referenceDecisionDraft&&r.referenceDecisionDraft&&old.reviewSelectedIndex!==r.reviewSelectedIndex){
        cue={kind:'focus',age:0,duration:215,from:old.options.map((_,i)=>focusStyle(old,i,outgoing))};
      }else if(old.referenceDecisionDraft&&r.referenceDraftReceipt&&after.reviewReceipt?.title==='收招上路'){
        cue={kind:'decline',age:0,duration:650,old,cover:stock};
      }else if(old.referenceDecisionDraft&&r.referenceDraftReceipt&&after.reviewReceipt?.cardName){
        const index=old.reviewSelectedIndex;
        if(Number.isInteger(index)&&selected){
          picked={receipt:after.reviewReceipt,entry:selected,width:draftWidth(old.options.length)};
          cue={kind:'collect',age:0,duration:600,old,index,from:old.options.map((_,i)=>focusStyle(old,i,outgoing))};
        }
      }
      return !!cue;
    };
    function layer(c,name,alpha,draw){
      trace[name]=alpha;
      if(alpha<=0)return;
      c.save();c.globalAlpha*=alpha;
      try{draw();}finally{c.restore();}
    }
    function recordCover(r,b,o){
      if(r.referenceSpoilsOverview&&o.confirmLabel&&o.name==='招式')stock={box:{...b},option:o};
    }
    function scale(c,b,w,h,draw){
      c.save();c.translate(b.x,b.y);c.scale(b.width/w,b.height/h);draw();c.restore();
    }
    const cardPadding=8,cardHeight=B.offerSize(3).height;
    const draftWidth=count=>B.offerSize(count).width;
    function cardSurface(c,entry,w){
      const pad=cardPadding,h=cardHeight;
      const identity=JSON.stringify([entry.id,entry.name,entry.cost,entry.text,entry.referenceFaceText,entry.referenceStarCost,entry.referenceSynergyTags,entry.artPath,entry.referenceArtFraming,entry.referenceRarity]);
      return U.cachedLayer('reward-draft:'+identity,w+2*pad,h+2*pad,U.density(c),brush=>
        B.card(brush,{...entry,skipCache:true},box(pad,pad,w,h)));
    }
    function stampedCard(c,entry,b,w){
      const pad=cardPadding,h=cardHeight,surface=cardSurface(c,entry,w);
      scale(c,b,w,h,()=>c.drawImage(surface,-pad,-pad,w+2*pad,h+2*pad));
    }
    function choiceCard(c,entry,b){
      // A stationary choice can land half a pixel off at 125% or 150%.
      // Blit its cached pixels 1:1. Keep continuous motion and hitboxes intact.
      if(b.height!==cardHeight)return stampedCard(c,entry,b,b.width);
      const surface=cardSurface(c,entry,b.width),d=U.density(c);
      const pixel=x=>Math.round((x-cardPadding)*d)/d;
      c.drawImage(surface,pixel(b.x),pixel(b.y),surface.width/d,surface.height/d);
    }
    function dimCard(c,b,amount){
      if(amount<=0)return;
      c.save();c.globalAlpha*=amount;c.fillStyle='#151516';c.fillRect(b.x+1,b.y+1,b.width-2,b.height-2);c.restore();
    }
    function selectionBorder(c,b){
      c.strokeStyle='#cba36b';c.lineWidth=1.7;c.strokeRect(b.x-3,b.y-3,b.width+6,b.height+6);
    }
    function paperLeaf(c,b,side){
      scale(c,b,220,312,()=>{
        M.sheet(c,box(0,0,220,312),{tone:'#8e7655'});
        const edge=c.createLinearGradient(0,0,220,0);
        edge.addColorStop(0,side==='left'?'#251b1600':'#201610bb');
        edge.addColorStop(.19,'#29221912');edge.addColorStop(.83,'#382d1f13');
        edge.addColorStop(1,side==='left'?'#241a11b5':'#261c1300');
        c.fillStyle=edge;c.fillRect(1,2,218,308);
      });
    }
    function coverFace(c,shape,cover,face){
      const original=cover.box,o=cover.option,w=original.width,h=original.height;
      scale(c,shape,w,h,()=>{
        M.sheet(c,box(0,0,w,h));
        c.save();c.globalAlpha*=face;
        const middle=w/2,radius=Math.min(83,(w-20)/2);
        const well=c.createRadialGradient(middle,86,20,middle,86,radius);
        well.addColorStop(0,'#191d1bed');well.addColorStop(.72,'#272a27bb');well.addColorStop(1,'#25292200');c.fillStyle=well;
        c.fillRect(middle-radius,86-radius,radius*2,radius*2);
        W.image(c,A.getRelicPath(o.id),box(16,22,w-32,130));
        M.ink(c,o.name,16,192,22);wrap(c,o.description,16,214,w-32,17,'#51422f',5);
        c.restore();
      });
    }
    function unfoldCover(c,transition,cards){
      const {age,cover}=transition,b=cover.box,first=cards[0],last=cards[cards.length-1];
      const x=(first.x+last.x+last.width)/2,arrive=smooth(age,0,218),fold=smooth(age,130,406);
      const moving=blend(b,box(x-b.width/2,175,b.width,326),arrive),hinge=moving.x+moving.width/2;
      const spread=(last.x+last.width-first.x+28)/2;
      const pageWidth=Math.max(1,spread*fold);
      const center=box(hinge-pageWidth,184,pageWidth,320);
      layer(c,'paper',.40*smooth(age,153,322)*(1-smooth(age,368,610)),()=>{
        paperLeaf(c,center,'left');paperLeaf(c,{...center,x:hinge},'right');
        c.fillStyle='#261b14c0';c.fillRect(hinge-1,199,2,285);
      });
      const shown=box(moving.x+moving.width*.48*fold,moving.y,moving.width*(1-.96*fold),moving.height);
      trace.coverBox=shown;
      layer(c,'cover',1-smooth(age,327,421),()=>coverFace(c,shown,cover,1-smooth(age,175,300)));
    }
    function focusPlates(c,r){
      const open=cue?.kind==='unfold'?cue:null,focus=cue?.kind==='focus'?cue:null,age=open?.age??640;
      const boxes=r.options.map((_,i)=>R.cardBox(r,i));
      if(open&&boxes.length)unfoldCover(c,open,boxes);
      r.options.forEach((entry,i)=>{
        const b=boxes[i],appearance=open?smooth(age,278+52*i,477+48*i):1;
        const style=focusStyle(r,i,focus);
        const shape=shift(b,0,20*(1-appearance));
        trace['cardBox'+i]=shape;
        layer(c,'card'+i,appearance,()=>{
          if(appearance===1)choiceCard(c,entry,b);
          else stampedCard(c,entry,shape,b.width);
          dimCard(c,shape,style.dim);
          layer(c,'selection'+i,style.border,()=>selectionBorder(c,b));
        });
      });
    }
    function content(state,c,r,receipt){
      trace={};
      if(!enabled()||state.reviewPanel||!r.referenceDecisionDraft&&!r.referenceDraftReceipt)return false;
      if(receipt?.title==='收招上路'){
        const closing=cue?.kind==='decline'?cue:null,age=closing?.age??650;
        if(closing){const {old}=closing;old.options.forEach((o,i)=>{const b=R.cardBox(old,i),t=smooth(age,i*28,340+i*24),end=box(560+i*7,238+i*4+bd(),b.width*.65,b.height*.65);layer(c,'retire'+i,1-smooth(age,230,450),()=>stampedCard(c,o,blend(b,end,t),b.width));});}
        layer(c,'closedManual',smooth(age,270,500),()=>{const d=bd(),b=box(484,192+d,218,306);M.sheet(c,b,{tone:'#8e7655'});W.image(c,A.getRelicPath('secret_manual'),box(507,217+d,172,198));ink(c,'收招',b.x+b.width/2,454+d,26,'#493a29','center');});
        layer(c,'declineHeading',smooth(age,280,480),()=>{M.pageTitle(c,'收招上路',54,titleY(),44);ink(c,'本次未收新招',782,258+bd(),30,'#e2cc9e');ink(c,'原有招式仍在行囊中。',782,312+bd(),21,'#c3b59b');});
        layer(c,'declineControls',smooth(age,400,620),()=>{M.action(c,R.boxes.deck,'翻看行囊');M.action(c,R.boxes.accept,'继续上路',{primary:true,enabled:!receipt.lockMs});});
        return true;
      }
      if(receipt){
        const closing=cue?.kind==='collect'?cue:null,age=closing?.age??600;
        if(closing){
          const {old,index,from}=closing;
          const slots=old.options.map((_,i)=>R.cardBox(old,i)),chosen=slots[index];
          old.options.forEach((o,i)=>{
            if(i===index)return;
            const b=slots[i],t=smooth(age,30+i*11,236+i*16);
            const destination=box(760+b.width*.16,220+bd(),b.width*.79,b.height*.87);
            layer(c,'depart'+i,1-t,()=>{
              const position=blend(b,destination,t);
              stampedCard(c,o,position,b.width);dimCard(c,position,from[i].dim);
            });
          });
          layer(c,'oldTitle',1-smooth(age,0,140),()=>{
            M.pageTitle(c,old.referenceHeading,54,titleY(),44,372);ink(c,old.referenceChoiceLabel,444,118+hd(),27,'#e3d5ba');
            ink(c,'已选 · '+old.options[index].name,444,529+bd(),21,'#ccbda3');
          });
          layer(c,'oldControls',1-smooth(age,0,100),()=>{
            if(!old.referenceDirect)M.action(c,box(918,552+bd(),252,48),old.referenceConfirmLabel,{primary:true});
            if(!old.referenceHideSkip)M.action(c,box(444,552+bd(),190,48),old.referenceSkipLabel);
            paintExtraControls(c,old);
          });
          const destination=blend(chosen,receiptAt(),smooth(age,44,389));
          trace.received=destination;stampedCard(c,old.options[index],destination,chosen.width);
          layer(c,'oldBorder',from[index].border*(1-smooth(age,0,95)),()=>selectionBorder(c,destination));
        }else{
          const exact=picked?.receipt===receipt?picked:null,entry=exact?.entry||G.cards.getCardByName(receipt.cardName);
          if(entry){trace.received=receiptAt();stampedCard(c,entry,receiptAt(),exact?.width??draftWidth(3));}
        }
        layer(c,'receiptHeading',smooth(age,160,340),()=>{
          M.pageTitle(c,receipt.title,54,titleY(),44);ink(c,receipt.caption||'清点妥当，继续上路。',58,titleY()+50,22,'#caae7b');
        });
        layer(c,'receiptLines',smooth(age,236,445),()=>receipt.lines.forEach((s,i)=>wrap(c,s,782,240+bd()+i*92,388,23,'#dfd0b4',3)));
        layer(c,'receiptButton',smooth(age,322,540),()=>M.action(c,R.boxes.accept,'继续上路',{primary:true,enabled:!receipt.lockMs}));
      }else{
        const open=cue?.kind==='unfold'?cue:null,age=open?.age??640;
        if(open)layer(c,'oldTitle',1-smooth(age,0,176),()=>{
          M.pageTitle(c,open.old.referenceHeading,54,titleY(),44,372);ink(c,open.old.referenceChoiceLabel,444,118+hd(),27,'#e3d5ba');
        });
        if(open)layer(c,'oldControls',1-smooth(age,0,126),()=>{
          const d=M.rewardDrop?.('body',open.old)||0,offer=open.cover.option,b=open.old.referenceSpoilsOverview?box(918,608+d,252,48):box(918,552+d,252,48);
          ink(c,'已选 · '+offer.name,444,586+d,21,'#ccbda3');
          if(!open.old.referenceDirect)M.action(c,b,offer.confirmLabel,{primary:true});
          if(!open.old.referenceHideSkip)M.action(c,box(444,608+d,190,48),open.old.referenceSkipLabel);
          paintExtraControls(c,open.old);
        });
        layer(c,'draftTitle',smooth(age,163,346),()=>{
          M.pageTitle(c,r.referenceHeading,54,titleY(),44,372);ink(c,r.referenceChoiceLabel,444,118+hd(),27,'#e3d5ba');
        });
        focusPlates(c,r);
        const choice=r.options[r.reviewSelectedIndex];
        layer(c,'draftControls',smooth(age,457,630),()=>{
          ink(c,choice?'已选 · '+choice.name:(r.referenceSelectionHint??''),444,529+bd(),21,'#ccbda3');
          if(!r.referenceDirect)M.action(c,R.boxes.confirm,r.referenceConfirmLabel,{primary:true,enabled:!!choice});
          if(!r.referenceHideSkip)M.action(c,G.scenes.reward.getLayout(r.options.length).skip,r.referenceSkipLabel);
        });
      }
      trace.bag=1;M.action(c,R.boxes.deck,'翻看行囊');
      return true;
    }
    function paintExtraControls(c,reward){
      (reward.referenceExtras||[]).forEach((label,i)=>M.action(c,box(444+i*240,reward.referenceSpoilsOverview?668:658,224,42),label));
    }
    return {recordCover,content,choiceCard,change,active,reset:()=>{cue=null;stock=null;picked=null;trace={};},
      warm(c,entries){
        entries.forEach(entry=>cardSurface(c,entry,draftWidth(entries.length)));
        const layer=U.createLayer(250,350,U.density(c));
        paperLeaf(layer.getContext('2d'),box(10,10,220,312),'left');
      },
      controlsOpacity(){return active()&&cue.kind==='unfold'?smooth(cue.age,457,630):1;},
      locksControls(state){
        return active()&&!state?.reviewPanel&&(cue.kind==='unfold'&&state?.reward?.referenceDecisionDraft&&cue.age<630||
          cue.kind==='collect'&&state?.reward?.referenceDraftReceipt&&cue.age<540||cue.kind==='decline'&&cue.age<620);
      },
      advance(delta){if(cue){cue.age+=Math.min(delta,34);if(cue.age>=cue.duration)cue=null;}},
      debug:()=>({cue:cue?.kind??null,age:cue?.age??null,trace}),
      prose(isReceipt){
        if(isReceipt)return active()&&cue.kind==='collect'?1-smooth(cue.age,0,145):0;
        return active()&&cue.kind==='unfold'?smooth(cue.age,146,315):1;
      }};
  })();
  G.render.rewardDraftMotion=draftMotion;

  function rewardContent(state,c,r,receipt){
    const R=G.render.realisticJourney;
    if(r.received&&receipt){
      const {options,index,heading}=r.received;
      M.pageTitle(c,heading,54,(M.barOn?.()?M.headingTop():66),44,372);
      ink(c,'已收入牌组',444,118+(M.rewardDrop?.('head')||0),27,'#e3d5ba');
      options.forEach((entry,i)=>{
        const b=R.cardBox({options,referenceStablePlacement:true,reviewSelectedIndex:null,mode:'card'},i);
        c.save();if(i!==index)c.globalAlpha*=.28;draftMotion.choiceCard(c,entry,b);c.restore();
        if(i===index)M.seal(c,b.x+b.width-24,b.y+b.height-28,44,'收',.96);
      });
      receipt.lines.forEach((s,i)=>wrap(c,s,58,(M.barOn?.()?M.headingTop():66)+75+i*68,312,21,'#dac8a8',2));
      M.action(c,R.boxes.deck,'翻看行囊');M.action(c,R.boxes.accept,'继续上路',{primary:true});
      return;
    }
    if(draftMotion.content(state,c,r,receipt))return;
    const bar=M.barOn?.(),hd=M.rewardDrop?.('head')||0,bd=M.rewardDrop?.('body',r)||0;
    if(!r.referenceContact){const heading=receipt?receipt.title:r.referenceHeading||'战后拾遗';if(r.referenceUpgrade&&!receipt)M.pageTitle(c,heading,408,(bar?M.headingTop():66)-(state.referenceEventArt&&r.referenceChoiceLabel?9:0),38,600);
      else M.pageTitle(c,heading,54,bar?M.headingTop():66,44,receipt?null:372);}
    if(state.referenceView&&!receipt){
      // Reference introductions are full prose, not the original one-line gold total.
      // Keep them in the existing left reading column, clear of the choice heading.
      // The long-press reading now rides on the label row (scene-adapter), not a second line here.
      if(!r.referenceProseOverlay)wrap(c,r.referenceLead||'',58,126+hd,312,window.KGAME_MOBILE?26:23,'#caae7b',13);
    }else{
      ink(c,receipt?receipt.caption||'清点妥当，继续上路。':r.referenceLead??('此战所得  '+r.goldAward+' '+M.currencyLabel(state)),58,bar?136+hd:116,22,'#caae7b');
    }
    if(receipt){
      const entry=receipt.cardName&&G.cards.getCardByName(receipt.cardName),coins=!entry&&coinGain(receipt.lines);
      const lines=coins?receipt.lines.filter(s=>s!=='铜钱 +'+coins):receipt.lines;
      if(entry)card(c,entry,receiptCardBox(state),-.025*G.render.journeyMotion.enter(0,420));
      else if(coins){
        const b=receiptCardBox(state);
        c.save();c.globalAlpha*=G.render.journeyMotion.enter(0,420);
        goodsSlip(c,lines.length?b:{...b,x:b.x+48},{name:M.currencyLabel(state),coins},{received:true});
        c.restore();
      }
      const side=entry||coins;
      G.render.journeyMotion.receiptContent(c,()=>lines.forEach((s,i)=>wrap(c,s,side?782:482,240+bd+i*92,side?388:648,23,'#dfd0b4',3)));
      M.action(c,r.referenceDraftReceipt?R.boxes.deck:R.boxes.cancel,'翻看行囊');M.action(c,R.boxes.accept,'继续上路',{primary:true,enabled:!receipt.lockMs});return;
    }
    const contactCards=r.referenceContact&&r.mode==='card';
    if(r.referenceContact){c.save();c.globalAlpha*=window.KGameClosingMotion?.contactAlpha('choices')??1;}
    if(contactCards)ink(c,r.referenceChoiceLabel,420,112,24,'#cebb98');
    else ink(c,r.referenceChoiceLabel??(r.mode==='relic'?'先取旧物':r.basicDraftAct?'本门补招 · 择一式':'择一式带走'),r.referenceUpgrade&&!r.referenceContact?408:444,118+hd,27,'#e3d5ba');
    if(r.lastRelicChoice){
      ink(c,r.lastRelicChoice==='放弃旧物'?'旧物未取':r.lastRelicChoice+'已收好',1168,152+hd,20,'#c4b294','right');
      const relic=Object.values(G.relics.definitions).find(o=>o.name===r.lastRelicChoice);
      if(relic){c.save();c.globalAlpha*=G.render.journeyMotion.relicOpacity(relic.id);W.image(c,A.getRelicPath(relic.id),box(1180,138+hd,28,28));c.restore();}
    }
    r.options.forEach((o,i)=>{
      const b=R.cardBox(r,i),selected=r.referenceGroupSelected||r.reviewSelectedIndex===i;
      draftMotion.recordCover(r,b,o);
      G.render.journeyMotion.surface(c,'reward-choice:'+i,b,{distance:10,lift:0,delay:i*28},()=>{
        if(r.mode==='relic'){
          const readable=!!window.KGameRules?.modern(state.referenceRules);
          goodsSlip(c,b,Number.isFinite(o.coins)?{...o,name:M.currencyLabel(state)}:o,{readable,overview:readable&&r.referenceSpoilsOverview});
        }else if(r.referenceDecisionDraft&&r.mode==='card')draftMotion.choiceCard(c,o,b);
        else card(c,o,b);
        if(selected){c.strokeStyle='#cba36b';c.lineWidth=2;c.strokeRect(b.x-3,b.y-3,b.width+6,b.height+6);}});});
    const choice=Number.isInteger(r.reviewSelectedIndex)?r.options[r.reviewSelectedIndex]:null;ink(c,r.referenceGroup?(r.referenceGroupSelected?'已选整组三式':'选择一组后确认'):choice?'已选 · '+choice.name+(choice.selectionNote?'　'+choice.selectionNote:''):!state.referenceView&&G.journeyPreparation?.canDraft(state)?r.basicDraftAct?'本门补招每卷一次；确认带走时使用。':'点选后确认；菜单→招式可改选本门补招。':(r.referenceSelectionHint??''),contactCards?420:444,contactCards?588:(r.referenceSpoilsOverview?586:r.mode==='card'?529:516)+bd,21,'#ccbda3');
    if(r.referenceContact){c.restore();c.save();c.globalAlpha*=window.KGameClosingMotion?.contactAlpha('action')??1;}
    if(!r.referenceDirect&&!r.referenceUpgrade)M.action(c,r.referenceContact?G.render.referencePolish.confirm:R.boxes.confirm,r.referenceConfirmLabel||(r.mode==='relic'?'收下旧物':'带走此式'),{primary:true,enabled:r.referenceGroup?r.referenceGroupSelected:!!choice});
    if(!r.referenceHideSkip)M.action(c,r.referenceContact?G.render.referencePolish.contactSkip:G.scenes.reward.getLayout(r.options.length).skip,r.referenceSkipLabel||(r.mode==='relic'?'不取旧物':'不取招式'));
    if(r.referenceContact)c.restore();else M.action(c,R.boxes.deck,'翻看行囊');
  }
  const originalReward=G.render.realisticJourney.renderReward;
  G.render.journeyRedesign={art,nemesisScenes,nemesisScene,detailBox,shop,warmShopEntry,nemesis,reward,receiptCardBox,checkoutCardBox,shopGoodsLayout};
  if(!window.KGAME_PRODUCT_MODE)A.getImageEntry(art.shop);
  G.render.realisticCombat.assetPaths.push(art.shop,coinArtPath);
  // These renderers replace the earlier entry wrapper. Preserve its DOM cleanup
  // for direct save restoration as well as ordinary map-to-place transitions.
  function placeRenderer(draw){return function(s,c){document.getElementById('entry-ui').hidden=true;G.journeyShell?.syncUI(s);draw(s,c);};}
  G.scenes.shop.render=placeRenderer(shop);G.scenes.nemesis.render=placeRenderer(nemesis);G.render.realisticJourney.renderReward=reward;
})();
