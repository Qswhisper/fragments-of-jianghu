/* Shared travel-book and real-card presentation; rules remain in scenes. */
(function () {
  'use strict';
  const W=G.render.woodcut, M=G.render.journeyMaterials;
  function groups(names){
    const rows=[];
    (names||[]).forEach((name,index)=>{let row=rows.find(r=>r.name===name);if(!row){row={name,index,count:0,card:G.cards.getCardByName(name)};rows.push(row);}row.count++;});
    return rows;
  }
  // One measurement for the interactive targets, the moving draft and the
  // settled page. Leave the footer row free for confirmation and pagination.
  function offerSize(count,contact=false){
    return {width:count===4?204:contact?242:236,height:contact?414:360,gap:count===4?12:contact?16:22};
  }
  const readingScale=1.38,readingArtRatio=.78;
  function card(ctx,entry,b){
    const def=entry.referenceCard?entry:G.cards.getCardByName(entry.name)||entry, scale=b.width/150;
    ctx.save();ctx.translate(b.x,b.y);ctx.scale(scale,scale);
    W.card(ctx,{...def,sourceCard:def,x:0,y:0,width:150,height:b.height/scale,layoutMode:'detail',
      faceDensity:entry.faceDensity??Math.max(1,scale),readingScale:entry.readingScale??(entry.referenceCard?readingScale:1),playable:true,skipMotion:true,disableBaseShadow:true});ctx.restore();
  }
  function surface(ctx,b){
    ctx.save();ctx.shadowColor='#000b';ctx.shadowBlur=24;ctx.shadowOffsetY=10;
    ctx.fillStyle='#252623';ctx.fillRect(b.x-9,b.y+4,b.width+18,b.height+8);ctx.restore();
    M.sheet(ctx,b);
    const fold=ctx.createLinearGradient(b.x+b.width*.66,0,b.x+b.width*.70,0);
    fold.addColorStop(0,'#211a1400');fold.addColorStop(.5,'#211a1425');fold.addColorStop(1,'#211a1400');ctx.fillStyle=fold;ctx.fillRect(b.x+b.width*.66,b.y,b.width*.04,b.height);
  }
  function badge(ctx,b,value,selected=false){
    M.sheet(ctx,{x:b.x+b.width-48,y:b.y+b.height-11,width:57,height:28},{dark:true});
    W.text(ctx,value,b.x+b.width-19,b.y+b.height+3,14,selected?'#ead7b6':'#c9b99c','center');
  }
  function deckRows(state){
    const panel=state.reviewPanel||{page:0};return groups(state.player.masterDeckNames).slice(panel.page*8,panel.page*8+8).map((row,i)=>({...row,index:panel.page*8+i,box:{x:90+i%4*180,y:160+Math.floor(i/4)*222,width:137,height:202}}));
  }
  function renderDeck(ctx,state){
    const all=groups(state.player.masterDeckNames),panel=state.reviewPanel,selected=all[panel.index]||all[0];
    ctx.fillStyle='rgba(6,9,10,.90)';ctx.fillRect(0,0,1280,720);
    surface(ctx,{x:54,y:116,width:1172,height:540});
    W.text(ctx,'行囊招录',76,66,34,'#ded0b6','left',600,true);
    W.text(ctx,state.player.masterDeckNames.length+' 张招式 · '+all.length+' 式',290,69,16,'#aca38f');
    W.text(ctx,'随身旧物 '+(state.player.relics||[]).length+' 件 · 菜单招式簿可查',700,69,15,'#aca38f');
    deckRows(state).forEach(row=>{
      const active=panel.index===row.index;
      if(active){ctx.save();ctx.shadowColor='#632c26';ctx.shadowBlur=9;ctx.strokeStyle='#803d31';ctx.lineWidth=2;ctx.strokeRect(row.box.x-4,row.box.y-4,row.box.width+8,row.box.height+8);ctx.restore();}
      if(row.card)card(ctx,row.card,row.box);badge(ctx,row.box,'× '+row.count,active);
    });
    if(selected?.card){
      W.text(ctx,'当前招式',903,142,14,'#594c3b');card(ctx,selected.card,{x:901,y:170,width:211,height:316});
      W.text(ctx,'同名 '+selected.count+' 张'+(G.cards.isUpgraded(selected.name)?' · 已精进':''),1007,518,17,'#4b3c2c','center');
      W.wrap(ctx,selected.card.text,865,548,292,16,'#4b3c2c',3,G.render.ui.mechanicPalette.paper);
    }
    const pages=Math.max(1,Math.ceil(all.length/8));
    W.text(ctx,'点选卡牌细读',90,621,15,'#64513b');W.text(ctx,(panel.page+1)+' / '+pages,504,621,16,'#64513b','center');
    if(pages>1){M.action(ctx,{x:356,y:600,width:102,height:38},'上一页',{enabled:panel.page>0,paper:true});M.action(ctx,{x:550,y:600,width:102,height:38},'下一页',{enabled:panel.page+1<pages,paper:true});}
    M.action(ctx,{x:1100,y:92,width:134,height:40},'收起行囊');
  }
  function renderReport(content,s,options={}){
    const element=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
    const paragraph=(text,parent=content,mechanics=false)=>{const p=element('p',text);if(mechanics)G.render.ui.appendMechanicText(p,text);parent.append(p);return p;};
    const cardCanvas=entry=>{
      if(options.cardCanvas)return options.cardCanvas(typeof entry==='string'?entry:entry.name);
      const def=typeof entry==='string'?G.cards.getCardByName(entry)||{name:entry}:entry;
      const canvas=G.render.canvasUtils.createLayer(300,444,Math.min(2,window.devicePixelRatio||1));canvas.setAttribute('aria-hidden','true');
      const art=def.artPath&&G.render.assets.getImageEntry(def.artPath);
      const paint=()=>{
        const ctx=canvas.getContext('2d');ctx.clearRect(0,0,300,444);card(ctx,def,{x:0,y:0,width:300,height:444});
        if(art&&def.referenceCard)canvas.dataset.artReady=String(art.loaded&&!art.failed);
      };
      paint();
      // decode() can resolve before the asset cache marks the image loaded.
      // These book canvases have no game loop to replace a cached fallback.
      const redraw=()=>{if(canvas.isConnected)paint();};
      window.KGameCardRarity?.onLoad(def,redraw);
      if(art&&!art.loaded&&!art.failed)art.image.addEventListener('load',redraw,{once:true});
      if(document.fonts.status!=='loaded')document.fonts.ready.then(redraw);
      return canvas;
    };
    const relicInfo=id=>options.relic?.(id)||G.relics.getRelicById(id);

    const r=s.runReport;if(!r?.active)return;
    const book=element('article',undefined,'terminal-book');book.dataset.outcome=r.outcome;content.append(book);
    if(r.sections?.length)book.classList.add('ledger-sectioned');
    const tabs=element('nav',undefined,'ledger-tabs'),pages=element('div',undefined,'ledger-pages');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','此行账簿');book.append(tabs,pages);
    const panes=[],controls=[];let deckReady=false;
    function activate(index,focus=false){if(index===1)buildDeck();controls.forEach((b,i)=>{b.setAttribute('aria-selected',String(i===index));b.tabIndex=i===index?0:-1;panes[i].hidden=i!==index;});content.scrollTop=0;if(focus)controls[index].focus({preventScroll:true});}
    ['本局回顾','牌组','随身旧物'].forEach((name,i)=>{const b=element('button',name),p=element('section',undefined,'ledger-page');b.type='button';b.id='ledger-tab-'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls','ledger-page-'+i);p.id='ledger-page-'+i;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby',b.id);b.onclick=()=>activate(i);b.onkeydown=e=>{const next=e.key==='ArrowRight'?(i+1)%3:e.key==='ArrowLeft'?(i+2)%3:e.key==='Home'?0:e.key==='End'?2:null;if(next!==null){e.preventDefault();activate(next,true);}};tabs.append(b);pages.append(p);controls.push(b);panes.push(p);});
    const spread=element('div',undefined,'ledger-spread'),hero=element('section',undefined,'ledger-outcome'),recap=element('section',undefined,'ledger-recap');spread.append(hero,recap);panes[0].append(spread);
    hero.append(element('div',r.title,'ledger-kicker'),element('h2',r.verdict||(r.outcome==='victory'?'五卷打通':r.title),'ledger-verdict'),element('div','杀法 · '+r.styleName,'ledger-style'));
    if(r.outcome!=='victory'){const stop=(r.summaryRows||[]).find(row=>row.label==='止步');if(stop)paragraph(String(stop.value),hero);}
    const list=element('dl',undefined,'ledger-numbers');hero.append(list);
    (r.summaryRows||[]).filter(row=>!['杀法','结局','止步'].includes(row.label)).forEach(row=>{const cell=element('div'),value=element('dd'),match=String(row.value).match(/^(\d+)\s*(张|件|个路线节点)$/);if(match)value.append(element('span',match[1]),element('small',match[2]));else value.textContent=String(row.value);cell.append(element('dt',row.label),value);list.append(cell);});
    recap.append(element('h2','本局回顾'));
    if(r.highlight)recap.append(element('p',r.highlight,'ledger-highlight'));
    if(r.prompt)paragraph(r.prompt,recap);
    const details=(r.detailLines||[]).filter(line=>line!==r.prompt&&line!==G.journeyNarrative?.preparation&&!(/存档|宿敌池|最后留在身上的旧物/.test(line)));
    if(r.sections?.length){
      for(const section of r.sections){const part=element('section',undefined,'ledger-memory-section');part.append(element('h2',section.title));section.lines.forEach(line=>paragraph(line,part));recap.append(part);}
      if(details.length){const fold=element('details',undefined,'ledger-memory-details');fold.append(element('summary',r.detailTitle));details.forEach(line=>paragraph(line,fold));recap.append(fold);}
    }else details.forEach(line=>paragraph(line,recap));
    if(r.nextAttempt)paragraph(r.nextAttempt,recap);
    const trophies=element('section',undefined,'ledger-trophies');trophies.append(element('h2','随身旧物 · '+(s.player.relics||[]).length+' 件'));const tray=element('div',undefined,'ledger-trophy-tray');trophies.append(tray);panes[0].append(trophies);
    function relicTitle(tag,name){
      if(!s.referenceView||!/？{3}$/.test(name))return element(tag,name);
      const title=element(tag,name.slice(0,-3));
      title.append(element('small','存疑','doubt-seal'));
      return title;
    }
    const relicCatalog=element('div',undefined,'ledger-relic-catalog');panes[2].append(relicCatalog);
    function relicImage(id){const image=element('img');image.src=options.relicPath?options.relicPath(id):'assets/ui/shop_relic_'+id+'_gpt15all_01.png';image.alt='';return image;}
    (s.player.relics||[]).forEach((id,i)=>{const relic=relicInfo(id),record=element('article',undefined,'ledger-relic');record.id='ledger-relic-'+i;const body=element('div');body.append(relicTitle('h2',relic?.name||id));paragraph(relic?.description||'',body);record.append(relicImage(id),body);relicCatalog.append(record);const b=element('button');b.type='button';b.setAttribute('aria-label','查看'+(relic?.name||id));b.append(relicImage(id),relicTitle('span',relic?.name||id));b.onclick=()=>{activate(2);record.scrollIntoView({block:'center'});record.tabIndex=-1;record.focus({preventScroll:true});};tray.append(b);});
    if(!s.player.relics?.length){paragraph('此行未留下旧物。',tray);paragraph('此行未留下旧物。',relicCatalog);}
    if(options.inheritance!==false){
    const inheritance=element('details',undefined,'ledger-inheritance');inheritance.append(element('summary','旧仇簿 · '+(s.nemesis?.pool||[]).length+' 名追缉者'));paragraph(G.journeyGrowthCopy.ui.inheritance,inheritance);if(G.journeyNarrative?.preparation)paragraph(G.journeyNarrative.preparation,inheritance);panes[0].append(inheritance);
    }
    function buildDeck(){
    if(deckReady)return;deckReady=true;
    const entries=s.deckEntries||(s.player.masterDeckNames||[]).map(name=>G.cards.getCardByName(name)||{name}),groups=new Map();
    entries.forEach(entry=>{const key=entry.referenceCard?JSON.stringify([entry.id,entry.upgraded,entry.enchantment,entry.enchantAmount,entry.text]):entry.name;const row=groups.get(key);if(row)row.count++;else groups.set(key,{entry,count:1});});
    const deck=element('div',undefined,'ledger-deck'),shelf=element('div',undefined,'card-shelf'),detail=element('aside',undefined,'card-detail');
    detail.setAttribute('aria-label','所选招式详情');
    deck.append(shelf,detail);
    panes[1].append(element('div','牌组 · '+entries.length+' 张 · '+groups.size+' 式','ledger-deck-summary'),deck);
    function selectCard(entry,count,button){
      shelf.querySelectorAll('button').forEach(b=>{const on=b===button;b.setAttribute('aria-pressed',String(on));b.classList.toggle('selected',on);});
      const heading=element('div',undefined,'ledger-card-heading');
      const upgraded=entry.referenceCard?entry.upgraded:G.cards.isUpgraded(entry.name);
      heading.append(element('h2',entry.name),element('div','同名 '+count+' 张'+(upgraded?' · 已精进':''),'meta'));
      detail.replaceChildren(cardCanvas(entry),heading);
      paragraph(entry.text||'',detail,true).tabIndex=0;
    }
    groups.forEach(({entry,count})=>{const b=element('button',undefined,'book-card');b.type='button';b.setAttribute('aria-label',entry.name+'，'+count+' 张');b.append(cardCanvas(entry),element('span','× '+count,'card-count'));b.onclick=()=>selectCard(entry,count,b);shelf.append(b);if(shelf.childElementCount===1)selectCard(entry,count,b);});
    if(!entries.length)paragraph('行囊中暂无招式。',shelf);
    }
    activate(0);
  }
  G.render.journeyBook={groups,card,readingScale,readingArtRatio,offerSize,surface,badge,deckRows,renderDeck,renderReport};
})();
