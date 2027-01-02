/* Reference-only compositions using the retained paintings, paper and objects. */
G.render.referencePolish=(()=>{
  const A=G.render.assets,M=G.render.journeyMaterials,W=G.render.woodcut;
  const box=(x,y,width,height)=>({x,y,width,height});
  const compactResult=r=>!r.goods?.length&&(!r.body||!!r.eventKey&&r.body.length<=40);
  // A short result (no story text, no goods) gets a sheet sized to what it says: the choice, that
  // option's own line (r.deed) and the gains, instead of a tall sheet that is mostly empty.
  // Plain encounters now close with one short line (r.body, at most 28 characters,
  // shown in place of r.deed); those keep the sized sheet too. Story encounters (no r.eventKey) keep the tall sheet.
  const factLines=r=>{const names=new Set((r.goods||[]).map(g=>g.name));return (r.lines||[]).filter(line=>![...names].some(name=>line==='获得 '+name||line==='获得旧物 '+name));};
  // Heights follow polish.css: prose 1.72cqw/1.65 (2.3cqw on the phone), the choice line, the deed's bottom margin and
  // the facts block's rule, padding and paragraph margins, in canvas pixels.
  function compactSize(r){
    const phone=!!window.KGAME_MOBILE,line=phone?48.6:36.3,per=phone?17:23;
    // The page shows r.body (margin 1.5cqw) when there is one, else r.deed (margin 1.1cqw).
    const text=r.body||r.deed||'',deed=text?Math.ceil(text.length/per):0,gap=r.body?19:14,facts=factLines(r).length;
    const prose=(r.choice?(phone?56:46):0)+(deed?deed*line+gap:0)+(facts?16+facts*(line+5):0)+10;
    const height=Math.max(300,Math.min(600,Math.ceil(118+prose+104)));
    return {top:Math.round(360-height/2),height};
  }
  const resultButton=r=>{if(!compactResult(r))return box(922,610,276,64);const c=compactSize(r);return box(922,c.top+c.height-90,276,64);},confirm=box(918,620,252,56);
  const choiceBox=(r,i)=>box(414+i*258,146,242,414);
  function result(s,c){
    const r=s.referenceResult,act=Math.max(1,Math.min(5,s.map.actNumber));
    // The result page keeps the encounter's own place (r.eventKey is set for plain encounters only).
    const place=G.render.journeyStory.placeFor?.(r.eventKey);
    A.drawImageCover(c,place&&A.getImageEntry(place).loaded?place:G.render.journeyStory.paths.events[act-1],0,0,1280,720);
 
    if(M.barOn?.())M.pageShade(c,'result');else{const shade=c.createLinearGradient(400,0,1280,0);shade.addColorStop(0,'#070b0b00');shade.addColorStop(1,'#070b0b99');c.fillStyle=shade;c.fillRect(0,0,1280,720);}
    const size=compactResult(r)?compactSize(r):{top:96,height:594},top=size.top;
    const scene=G.render.journeyStory.sceneFor?.(r.eventKey);
    M.sceneHeading(c,scene?r.title:'乱世奇遇','第 '+r.act+' 程'+(scene?' · 乱世奇遇':''),'result');M.sheet(c,box(604,top,614,size.height),{tone:'#b7a78c'});
    M.ink(c,scene?.place||r.title,640,top+54,34,'#33291e');M.seal(c,1170,top+50,31,'记',.8);
    c.strokeStyle='#68523955';c.beginPath();c.moveTo(638,top+84);c.lineTo(1180,top+84);c.stroke();
    M.action(c,resultButton(r),'继续上路',{primary:true});M.ledger(c,s);
  }
  // A fresh <img src> may re-fetch on the local no-store host. A slot owns its
  // element so the belt, the portrait and two copies of one item never steal it.
  const slots=new Map();
  function itemPicture(slot,path){
    if(!path)return null;
    let record=slots.get(slot);
    if(record?.path===path)return record;
    const img=new Image();
    img.alt='';img.decoding='sync';img.src='/'+path;
    record={path,img,ready:img.decode().catch(()=>{})};
    slots.set(slot,record);
    return record;
  }
  const receiptPicture=(g,i)=>itemPicture('receipt-'+i,g.artPath||A.getRelicPath(g.id));
  async function prepareReceipt(goods){
    if(!goods.length)return;
    let timer;
    try{
      await Promise.race([Promise.all(goods.map((g,i)=>receiptPicture(g,i)?.ready)),
        new Promise(resolve=>{timer=setTimeout(resolve,600);})]);
    }finally{clearTimeout(timer);}
  }
  function resultContent(layer,r){
    const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
    const p=e('section',null,'result-prose');p.id='reference-result-prose';p.tabIndex=0;p.ariaLabel=r.title+' · 结果';
    if(compactResult(r)){const c=compactSize(r);p.style.top=(c.top+100)/7.2+'%';p.style.height=(c.height-204)/7.2+'%';}
    if(r.choice)p.append(e('div',r.choice,'result-choice'));
    if(r.deed&&!r.body)p.append(e('p',r.deed,'result-deed'));
    if(r.body)p.append(e('p',r.body,'result-story'));
    const lines=factLines(r);
    if(lines.length){const facts=e('div',null,'result-facts');lines.forEach(line=>facts.append(e('p',line)));p.append(facts);}
    for(const [i,g] of (r.goods||[]).entries()){
      const entry=e('article',null,'result-good'),body=e('div'),img=receiptPicture(g,i)?.img;
      body.append(e('h3',r.eventKey==='ENDLESS_CONVEYOR'&&g.group==='potions'?'带走'+g.name+' 1 瓶':'获得 · '+g.name),e('p',g.description));
      const blank=e('span');
      if(img&&(!img.complete||img.naturalWidth)){
        img.onerror=()=>img.replaceWith(blank);entry.append(img);
      }else entry.append(blank);
      entry.append(body);p.append(entry);
    }
    layer.append(p);
  }
  const contactAlpha=part=>window.KGameClosingMotion?.contactAlpha(part)??1;
  function contactStage(s,c){
    G.render.realisticCombat.stage(c,s);
 
    if(M.barOn?.())M.pageShade(c,'contact');else{const shade=c.createLinearGradient(340,0,1280,0);shade.addColorStop(0,'#070c0c00');shade.addColorStop(.25,'#070c0cb0');shade.addColorStop(1,'#070c0c65');c.fillStyle=shade;c.fillRect(340,0,940,720);}
    c.save();c.globalAlpha*=contactAlpha('heading');
    M.headingBackdrop(c,'contact');M.pageTitle(c,s.reward.referenceHeading,54,M.barOn?.()?M.headingTop():66,44,348);c.restore();
  }
  function ancient(s,c){
    const r=s.reward;contactStage(s,c);
    c.save();c.globalAlpha*=contactAlpha('choices');
    M.ink(c,r.referenceChoiceLabel,420,112,24,'#cebb98');
    r.options.forEach((o,i)=>{
      const b=choiceBox(r,i),selected=r.reviewSelectedIndex===i;
      M.sheet(c,{x:b.x+4,y:b.y+6,width:b.width,height:b.height},{dark:true});M.sheet(c,b,{tone:selected?'#c1b191':'#b3a48a'});
      c.save();const g=c.createRadialGradient(b.x+b.width/2,b.y+108,8,b.x+b.width/2,b.y+108,112);g.addColorStop(0,'#51452c45');g.addColorStop(.65,'#51452c15');g.addColorStop(1,'#51452c00');c.fillStyle=g;c.fillRect(b.x+8,b.y+7,b.width-16,159);
      // Balance the solid gold disc against the pierced, fine-chain scent ball.
      const inset=o.name==='金珠'?7:o.name==='醒神香球'?-4:0;
      c.filter=(o.name==='金珠'?'brightness(.91) saturate(.84) ':o.name==='醒神香球'?'contrast(1.12) ':'')+'drop-shadow(0px 3px 2px rgba(48,27,12,.42))';
      W.image(c,o.artPath||A.getRelicPath(o.id),box(b.x+38+inset,b.y+12+inset,b.width-76-2*inset,140-2*inset));c.restore();
      c.strokeStyle='#6d533d99';c.lineWidth=1;c.beginPath();c.moveTo(b.x+17,b.y+166);c.lineTo(b.x+b.width-17,b.y+166);c.stroke();
      M.seal(c,b.x+23,b.y+23,24,['一','二','三'][i],.72);
      M.ink(c,o.name,b.x+18,b.y+194,25,'#33291e');
      // Full effects stay in the adjacent scrollable DOM column, including long offers.
      if(selected){c.strokeStyle='#d7b77d';c.lineWidth=2;c.strokeRect(b.x-3,b.y-3,b.width+6,b.height+6);M.seal(c,b.x+b.width-23,b.y+23,29,'取',.95);}
    });
    const chosen=r.options[r.reviewSelectedIndex];if(chosen)M.ink(c,'已选 · '+chosen.name,420,588,21,'#d3c1a1');c.restore(); // The label row already says how to choose. Keep restore() outside this comment, or a clip stays on the canvas for every later scene.
    c.save();c.globalAlpha*=contactAlpha('action');
    M.action(c,confirm,r.referenceConfirmLabel,{primary:true,enabled:!!chosen});if(!r.referenceContact){M.action(c,G.render.realisticJourney.boxes.deck,'翻看行囊');M.ledger(c,s,{x:42,y:614,width:328,compact:true});}
    c.restore();
  }
  function ancientContent(layer,r,select,inspect){
    r.options.forEach((o,i)=>{const b=choiceBox(r,i),p=document.createElement('div');p.className='ancient-effect';p.tabIndex=0;p.textContent=o.description;p.setAttribute('aria-label',o.name+' · 完整效果');Object.assign(p.style,{left:(b.x+18)/12.8+'%',top:(b.y+221)/7.2+'%',width:(b.width-36)/12.8+'%',height:(b.height-239)/7.2+'%'});let down,timer,held=false;
      p.onpointerdown=e=>{held=false;down={x:e.clientX,y:e.clientY};timer=setTimeout(()=>{if(p.isConnected){held=true;inspect(i,true);}},600);};
      p.onpointermove=e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>10){clearTimeout(timer);down=null;}};
      p.onpointerup=e=>{clearTimeout(timer);if(!held&&down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<10)select(i);down=null;};
      p.onpointercancel=p.onpointerleave=()=>{clearTimeout(timer);down=null;};p.oncontextmenu=e=>{e.preventDefault();inspect(i,false);};
      p.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i);}};layer.append(p);});
  }
  function report(content,art){
    const book=content.querySelector('.terminal-book'),hero=book.querySelector('.ledger-outcome'),recap=book.querySelector('.ledger-recap');
    book.classList.add('illustrated-ledger');content.closest('dialog').style.setProperty('--outcome-art','url("/'+art+'")');
    recap.prepend(hero.querySelector('.ledger-numbers'));
    // Keep the original composition; read the ending prose below the ledger numbers.
    const prose=recap.querySelector(':scope > p:not(.ledger-highlight)');if(prose)prose.classList.add('ledger-ending-prose');
    recap.querySelector('h2').remove();
    const leaf=document.createElement('div');leaf.className='ledger-leaf';
    leaf.append(book.querySelector('.ledger-tabs'),book.querySelector('.ledger-pages'));book.append(hero,leaf);
    const pages=leaf.querySelector('.ledger-pages'),tabs=leaf.querySelector('.ledger-tabs');
    new MutationObserver(()=>{pages.scrollTop=0;}).observe(tabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']});
    // Existing inventories and full card/relic readers remain intact.
    book.querySelectorAll('.ledger-trophy-tray button img,.ledger-relic img').forEach(img=>{img.loading='eager';});
  }
  return {result,resultContent,resultButton,itemPicture,prepareReceipt,contactStage,ancient,ancientContent,choiceBox,confirm,contactSkip:box(56,620,220,56),report};
})();
