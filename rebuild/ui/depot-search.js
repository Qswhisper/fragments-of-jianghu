// r17 search. The host owns prices, known footprints and the single settlement.
window.KGameDepot=(()=>{
  'use strict';
  const icons='assets/items-20261128/';
  const label=g=>({
    Relic:'旧物箱', Gold:g.gold+' 文', Potion:g.w===2?'珍药':'药瓶', Curse:'生疑',
    CardReward:({Rare:'稀有',Uncommon:'罕见',Common:'普通'}[g.grade]||'')+'招式'
  })[g.kind];
  const art=g=>({
    Relic:'relic-140-lost-coffer', Gold:'relic-170-old-coin', Curse:'potion-2-attack-potion',
    CardReward:({Common:'relic-251-storybook',Uncommon:'relic-165-ninja-scroll',Rare:'relic-145-massive-scroll'}[g.grade]),
    Potion:g.w===2?'potion-19-entropic-brew':'potion-15-distilled-chaos'
  })[g.kind];
  function show({view,surface,el,button,act,title,receipt}){
    const s=view.sphere, done=s.collect!=null, size=11, idx=(x,y)=>x*size+y;
    const root=el('section',null,'depot'), sheet=el('div',null,'depot-notes'),
      table=el('div',null,'depot-table'), board=el('div',null,'depot-grid');
    const hint=el('div','','depot-hint'), progress=el('div',null,'depot-progress');
    const legal=new Set(view.actions), goods=s.goods.map(g=>({...g})), found=goods.filter(g=>!g.needed);
    let touch=matchMedia('(pointer:coarse)').matches;
    const cells=[], parcel=[], underlay=[], tools=[];
    let fine=s.fine||s.remaining<s.lift,armed=-1;
    root.setAttribute('aria-label',title);
    root.classList.toggle('settled',done);
    root.classList.toggle('touch',touch);
    surface.append(root);root.append(sheet,table);table.append(board,progress,hint);
    board.setAttribute('role','group');board.setAttribute('aria-label','油布下的货物');
    hint.setAttribute('role','status');
    const head=el('header');
    head.append(el('h2',title));
    if(receipt&&s.remaining===s.total)head.append(el('small',receipt));
    sheet.append(head);
    const clock=el('div',null,'depot-time');
    clock.append(el('span',done?'脚夫收工':'剩余工时'),el('b',s.remaining+' / '+s.total+' 工'));
    const meter=el('div',null,'depot-meter');
    for(let i=1;i<=s.total;i++)meter.append(el('i',null,i<=s.remaining?'lit':''));
    sheet.append(clock,meter);

    function tool(name,cost,desc,icon,pick){
      const b=button('',()=>{
        if(fine===pick){cancel();return;}
        fine=pick;refresh();cancel();
      },sheet,s.remaining<cost,'depot-tool');
      b.append(el('b',name),el('span',desc),el('strong',cost+' 工'));
      b.style.setProperty('--implement','url("/'+icons+icon+'.png")');
      tools.push(b);
    }
    if(!done){
      tool('掀油布',s.lift,'3 × 3','relic-236-shovel',false);
      tool('拨碎木',s.pick,'1 × 1','relic-28-book-repair-knife',true);
      sheet.append(el('p','货要翻全，收工后再领。翻全红封会添「生疑」，回合末留在手中会受虚弱。','depot-rule'));
    }
    const stow=el('div',null,'depot-stow');
    stow.append(el('h3',done?'收工清点':'已翻全'));
    const bundle=el('div',null,'depot-gains');
    const prizes=[['Gold','铜钱','文'],['Potion','药','瓶'],['CardReward','招式','次'],['Relic','旧物','件']];
    for(const [kind,name,unit] of prizes){
      const pieces=found.filter(g=>g.kind===kind);
      if(!pieces.length)continue;
      const quantity=kind==='Gold'?pieces.reduce((a,g)=>a+g.gold,0):pieces.length;
      const extra=kind==='Gold'&&pieces.length>1&&done?'（'+pieces.length+' 笔）':'';
      const line=el('div');line.append(el('span',name+extra),el('b',quantity+' '+unit));bundle.append(line);
    }
    const hasLoot=!!bundle.childElementCount;
    if(!hasLoot)bundle.append(el('span',done?'没翻出整件货。':'还没翻出整件货。'));
    stow.append(bundle);sheet.append(stow);
    if(found.some(g=>g.kind==='Curse'))
      sheet.append(el('div','「生疑」× '+s.curseCount+' 已入组','depot-curse'));
    const limits=[];
    if(s.noGold&&goods.some(g=>g.kind==='Gold'))limits.push('封脉膏在身，收不得钱。');
    if(goods.some(g=>g.kind==='Potion')){
      if(s.noMedicine)limits.push('受旧物所限，收不得药。');
      else if(s.freeSlots<Math.max(1,found.filter(g=>g.kind==='Potion').length))limits.push('收药前要腾出药位。');
    }
    if(limits.length)sheet.append(el('p',limits.join(''),'depot-limit'));
    if(done){
      const take=button(hasLoot?'前去领取':'继续上路',()=>act(s.collect),sheet,false,'depot-collect');
      take.append(el('span',' →'));
    }
    const at=(node,x,y,w=1,h=1)=>{
      node.style.gridColumn=(x+1)+' / span '+w;node.style.gridRow=(y+1)+' / span '+h;
      board.append(node);
    };
    // One continuous illustration under the cloth. Never draw an untouched item.
    for(const g of goods){
      const item=el('div',null,'depot-parcel '+g.kind+(g.needed?'':' whole'));
      const picture=el('i');picture.style.backgroundImage='url("/'+icons+art(g)+'.png")';
      item.append(picture);
      if(g.kind==='Gold'&&g.w>1)item.append(picture.cloneNode());
      if(!g.needed&&g.kind!=='Gold')item.append(el('span',g.kind==='Curse'?'祸':'齐'));
      item.setAttribute('aria-hidden','true');
      at(item,g.x,g.y,g.w,g.h);
      const line=el('div',null,'depot-edge '+g.kind+(g.needed?'':' whole'));
      at(line,g.x,g.y,g.w,g.h);underlay.push(line);
      g.missing=[];
      for(let x=g.x;x<g.x+g.w;x++)for(let y=g.y;y<g.y+g.h;y++){
        const i=idx(x,y);parcel[i]=g;
        if(s.cells[i]==='hidden')g.missing.push(i);
      }
    }
    const uncovered=i=>s.cells[i]!=='hidden';
    function area(i){
      if(fine)return [i];
      const x=Math.floor(i/size),y=i%size,ids=[];
      for(let a=Math.max(0,x-1);a<=Math.min(size-1,x+1);a++)
        for(let b=Math.max(0,y-1);b<=Math.min(size-1,y+1);b++)ids.push(idx(a,b));
      return ids;
    }
    const partial=goods.filter(g=>g.needed&&g.kind!=='Curse').sort((a,b)=>b.w*b.h-a.w*a.h);
    const danger=goods.find(g=>g.kind==='Curse'&&g.needed);
    function status(msg,alert=false){
      hint.textContent=msg;hint.classList.toggle('risk',alert);
    }
    function describe(g){
      progress.replaceChildren();
      if(!g){
        progress.textContent=done?'':goods.length?'':'油布下藏着铜钱、药、招式和旧物。';
        return;
      }
      const n=g.w*g.h;
      progress.append(el('b',label(g)),el('span',(n-g.missing.length)+' / '+n+' 格'));
      if(g.needed){
        const warning=g.kind==='Curse', short=g.needed>s.remaining;
        progress.append(el('span',warning?'红封 · 勿翻全':done?'未取出':short?'至少还需 '+g.needed+' 工，工时不足':'至少还需 '+g.needed+' 工',warning||short?'warn':''));
      }else progress.append(el('span',g.kind==='Curse'?'已入组':'已翻全'));
    }
    function preview(i){
      const enabled=i>=0&&legal.has(i+(fine?s.offset:0));
      const zone=enabled?area(i):[],risk=danger&&danger.missing.every(c=>zone.includes(c));
      const g=parcel[i]||goods.find(p=>p.missing.some(c=>zone.includes(c)))||partial[0];
      for(const [j,cell] of cells.entries()){
        cell.classList.toggle('aim',zone.includes(j));
        cell.classList.toggle('pivot',enabled&&j===i);
      }
      board.classList.toggle('risky',!!risk);
      underlay.forEach((n,j)=>n.classList.toggle('target',goods[j]===g&&i>=0));
      describe(g);
      if(done)status(hasLoot?'同类货物分次领，点选后才入袋。':'没翻全的货，留在货栈里。');
      else if(risk)status('会添 '+s.curseCount+' 张「生疑」。'+(armed===i?'再点原处确认。':'换个落点可避开红封。'),true);
      else if(armed>=0&&armed===i)status('再点原处搜检，耗 '+(fine?s.pick:s.lift)+' 工。点别处可改选。');
      else if(touch)status('点一处看范围，再点同一处搜检。');
      else if(enabled)status((fine?'拨碎木':'掀油布')+' · 翻开 '+zone.filter(c=>!uncovered(c)).length+' 格，耗 '+(fine?s.pick:s.lift)+' 工');
      else status(s.remaining<s.lift?'余下的工时只够拨碎木。':'移到格上看范围，点一下搜检。');
      return risk;
    }
    function cancel(){armed=-1;preview(-1);}
    function commit(i){
      const risk=preview(i);
      if((touch||risk)&&armed!==i){armed=i;preview(i);return;}
      armed=-1;
      act(i+(fine?s.offset:0));
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=idx(x,y), g=parcel[i];
      const corner=Math.min(x,10-x)+Math.min(y,10-y)<3;
      const b=button('',()=>commit(i),null,done,'depot-cell');
      cells[i]=b;at(b,x,y);
      b.classList.add(corner?'corner':uncovered(i)?(g?'exposed':'bare'):'covered');
      if(g&&!uncovered(i))b.classList.add('known');
      b.style.setProperty('--tx',x*10+'%');b.style.setProperty('--ty',y*10+'%');
      b.setAttribute('aria-label','第'+(y+1)+'行第'+(x+1)+'列 '+(g?label(g)+' ':'')+(uncovered(i)?(g?'已翻':'空地'):'未翻'));
      b.onpointerenter=e=>{if(done)return; touch=e.pointerType!=='mouse';if(!touch){if(armed!==i)armed=-1;preview(i);}};
      b.onfocus=()=>{if(b.matches(':focus-visible')&&!done){armed=-1;preview(i);}};
      b.onblur=()=>{if(armed===i)cancel();};
      b.onkeydown=e=>{
        if(e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();return;}
        if(e.key==='Escape'){cancel();return;}
        const d={ArrowLeft:-size,ArrowRight:size,ArrowUp:-1,ArrowDown:1}[e.key];if(!d)return;
        e.preventDefault();
        for(let j=i+d;j>=0&&j<cells.length&&(Math.abs(d)===size||Math.floor(j/size)===x);j+=d)
          if(!cells[j].disabled){cells[j].focus();break;}
      };
    }
    function refresh(){
      tools.forEach((b,k)=>b.setAttribute('aria-pressed',String(!!k===fine)));
      cells.forEach((b,i)=>{b.disabled=done||!legal.has(i+(fine?s.offset:0));});
    }
    board.onpointerleave=e=>{if(e.pointerType==='mouse'&&!touch&&!done)cancel();};
    root.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse';if(!done&&!e.target.closest('button'))cancel()});
    refresh();cancel();
  }
  return {show};
})();

