/* Translate reference snapshots into the existing illustrated scene contracts.
   Only hooks.commit mutates the reference run. Legacy scene.update is never called. */
window.KGameSceneAdapter = function(hooks){
  const M=G.render.journeyMaterials,R=G.render.realisticJourney,S=G.scenes.shop;
  const layer=document.createElement('div');layer.id='reference-scene-controls';document.querySelector('#game-shell').append(layer);
  let model=null,state=null,kind='',controls=[],extras=[],page=0,goodsPage=0,selected=null,bookReturn=null,eventData=null,lastShopKey='';
  let previousPage=null,enterFrom=null,entryPending=false,proseOverlay=null,draftControlsLocked=null;
  // The mouse wheel turns the atlas pages (same as 前段／后段).
  let wheelAcc=0,wheelAt=0;
  document.querySelector('#game-shell').addEventListener('wheel',e=>{
    if(kind!=='map'||storyStage.active||!eventData?.turn||hooks.busy())return;
    wheelAcc+=e.deltaY;const now=performance.now();
    if(Math.abs(wheelAcc)<60||now-wheelAt<260)return;
    const delta=wheelAcc<0?1:-1;wheelAcc=0;wheelAt=now;
    if(delta>0?page+1<eventData.pages:page>0){e.preventDefault();G.audio.playUiCue('page');eventData.turn(delta);}
  },{passive:false});
  function finishEntry(){
    if(!entryPending)return;entryPending=false;state.referenceDomScene=storyStage.active;
    if(enterFrom&&!KGameSceneHandoff.settlingScene())G.render.journeyMotion.change(enterFrom,state);
    else{
      G.render.journeyMotion.reset(state);
      if(enterFrom&&!KGameSceneHandoff.reduced()&&['shop','rest'].includes(kind))G.audio.playSceneArrival(kind);
    }
    enterFrom=null;
  }
  // Current item choices stay in place so the drawn selection and DOM focus agree.
  const rewardCardBox=R.cardBox;
  // The engine compacts action indices after each pick. Keep a separate, transient
  // array of display slots so the active controls still use the NEW action indices.
  let spoilsRow=null;
  function spoilsSlots(v,items){
    const key=[v.id,v.act,v.floor].join('/');
    const ids=items.map(o=>o.id);
    if(!spoilsRow||spoilsRow.key!==key||!ids.every(id=>spoilsRow.ids.includes(id)))
      spoilsRow={key,ids};
    return spoilsRow.ids.slice();
  }
  R.cardBox=(r,i)=>{
    if(r.mode==='card'){
      const count=r.options.length,{width,height,gap}=G.render.journeyBook.offerSize(count,r.referenceContact);
      const x=793+(i-(count-1)/2)*(width+gap)-width/2;
      const y=r.referenceContact?146:146+M.rewardDrop('body',r);
      return {...box(x,y,width,height),scale:1};
    }
    const placed=r.referenceStablePlacement?{...r,reviewSelectedIndex:null}:r;
    if(!r.lootSlots)return rewardCardBox(placed,i);
    const slot=r.lootSlots.indexOf(r.options[i]?.id);
    if(slot<0)return rewardCardBox(placed,i);
    return rewardCardBox({...placed,options:r.lootSlots,reviewHoverIndex:null},slot);
  };
  const originalMapConfirm=G.scenes.map.getPreviewConfirmBox;G.scenes.map.getPreviewConfirmBox=()=>kind==='map'?box(46,576,256,60):originalMapConfirm();
  const storyStage=KGameStoryStage(hooks);
  const registry=new Map(),artAliases=new Map(),oldRelicPath=G.render.assets.getRelicPath;
  G.render.assets.getRelicPath=id=>artAliases.has(id)?artAliases.get(id):oldRelicPath(id);
  const box=(x,y,width,height)=>({x,y,width,height});
  function card(c,index=0){
    const word=hooks.card(c),style=(hooks.character?.()||model?.character)==='defect'?'combo':(hooks.character?.()||model?.character)==='regent'?'iron':(hooks.character?.()||model?.character)==='silent'?'dirty':'blade',key=String(c.key||'');
    const sourceArt=hooks.art?.('cards',c.id),artKey=sourceArt?.art||(/SHIV|DAGGER|KNIFE/.test(key)?'dirty_hidden_blade':/POISON|VENOM|NOXIOUS/.test(key)?'dirty_lime_throw':/FLURRY|PUMMEL|TWIN/.test(key)?'combo_chain_punch':c.block>0?'basic_defend':c.type==='Power'?'iron_bar':'basic_strike');
    const art=sourceArt?.path||KGAME_CARD_ART_MANIFEST.cards[artKey]||KGAME_CARD_ART_MANIFEST.cards.basic_strike;
    // Outside combat the view carries the printed cost. Ember permanently sets it to zero.
    const cost=c.enchantment==='TezcatarasEmber'?0:c.cost;
    const d={...c,...word,referenceCard:true,referenceRules:hooks.rules?.(),id:'reference:'+c.key,style,type:c.type?.toLowerCase(),cost:c.x?'X':Math.max(0,cost),baseCost:cost,referenceStarCost:c.printedStarCost>=0||c.starX?c.starCost:null,referenceStarX:c.starX,referenceStarLabel:'余势',referenceArtFraming:sourceArt?.framing,artPath:typeof art==='string'?art:art.path,deckName:word.name,index,sourceIndex:index,canUpgrade:!c.upgraded&&hooks.definition(c.id)?.upgradable!==false,
 
      referenceRarity:hooks.definition(c.id)?.rarity};
    registry.set(d.name,d);return d;
  }
  function upgrade(c){
    if(c.upgrade)return card(c.upgrade);
    // A pre-r7 projection has no instance preview. Keep its historical numbers.
    const def=hooks.definition(c.id);
    return card({...c,upgraded:true,cost:def.cost+def.upgradeCost,damage:def.baseDamage+def.upgradeDamage,block:def.baseBlock+def.upgradeBlock});
  }
  function good(group,id,action,price=0,visualOverride){
    const d=hooks.item(group,id),key=String(d.key||''),visual=visualOverride||hooks.art?.(group,id)?.art||(group==='potions'?'iron_canteen':/STONE|ROCK|LOCK|GIRYA/.test(key)?'whetstone':/BOOK|MANUAL|SCROLL/.test(key)?'secret_manual':/BAG|PURSE|COIN/.test(key)?'heavy_money_bag':/BLOOD|BANDAGE/.test(key)?'blood_bandage':/BOOT/.test(key)?'beiyang_boots':/WATCH|CLOCK/.test(key)?'doomed_watch':/STAR|ARROW/.test(key)?'sleeve_trigger':/FLAGON|FLASK|JAR/.test(key)?'burning_liquor':'rusty_mirror');
    const alias='reference-'+group+'-'+id+(visualOverride?'-'+visualOverride:'');artAliases.set(alias,(!visualOverride&&hooks.art?.(group,id)?.path)||oldRelicPath(visual));
    return {id:alias,name:d.name,description:d.text,text:d.text,artPath:hooks.art?.(group,id)?.path,action,price,sold:false,group};
  }
  function base(v,scene){
    const deck=v.deck.map((c,i)=>{const d=card(c,i);if(d.canUpgrade)d.referenceUpgrade=upgrade(c);return d;});
    return {referenceView:true,referenceRules:v.rules,referenceRewardArt:G.render.journeyArt.rewardArt(v),referenceCurrencyLabel:window.KGameRules?.modern(v.rules)?hooks.currency?.():undefined,scene,timeMs:performance.now(),settings:{volume:0,quality:'high'},player:{hp:v.hp,maxHp:v.maxHp,gold:v.gold,chosenStyle:v.character==='defect'?'combo':v.character==='regent'?'iron':v.character==='silent'?'dirty':'blade',masterDeckNames:deck.map(c=>c.name),deckSize:deck.length,relics:v.relics.map(r=>good('relics',r.defId,-1).id)},map:{actNumber:v.act===3?5:v.act},combat:{actNumber:v.act===3?5:v.act,nodeType:'street',enemies:[],hand:[]},nemesis:{pool:[]},deckEntries:deck};
  }
  function hit(label,b,fn,disabled=false,id,inspect,description,pressed){controls.push({label,b,fn,disabled,id,inspect,description,pressed});}
  function action(label,b,fn,disabled=false){extras.push(ctx=>M.action(ctx,b,label,{enabled:!disabled}));hit(label,b,fn,disabled);}
  function draftLock(){
    return kind==='reward'&&(!!G.render.rewardDraftMotion?.locksControls(state)||
      (state.reward.referenceSpoilsOverview&&KGameSceneHandoff.spoilsFade(75,160)<.98));
  }
  function syncDraftControls(){
    const locked=draftLock();
    if(locked===draftControlsLocked)return;
    draftControlsLocked=locked;
    for(const button of layer.querySelectorAll('button:not([data-draft-persistent])'))button.inert=locked;
  }
  function sync(){
    document.querySelector('#game-shell').dataset.referenceRules=model?.rules||'';
    layer.replaceChildren();proseOverlay=null;draftControlsLocked=null;layer.hidden=!kind||kind==='passage';
    for(const c of controls){const b=document.createElement('button');let held=false,timer=null,start=null;b.type='button';b.ariaLabel=c.label;b.disabled=c.disabled;b.textContent=c.label;if(c.id)b.dataset.referenceAction=c.id;
      if(c.description)b.setAttribute('aria-description',c.description);
      // Keep an OS key repeat from activating the button restored after a map preview or a deck turn.
      if(kind==='map'||kind==='reward'&&state.reward.removal)
        b.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.repeat)e.preventDefault();});
      if(c.pressed!=null)b.setAttribute('aria-pressed',String(c.pressed));
      // These buttons already have an audible pick or a host-confirmed result.
      if(kind==='reward'&&(c.id?.startsWith('choice-')||
         window.KGAME_PRODUCT_MODE&&state.reward.referenceContact&&c.label===state.reward.referenceConfirmLabel&&
           (state.reward.referenceAncient||c.label==='收入牌组'))||
         ['shop','rest'].includes(kind)&&['确认成交','确认撤去','就此疗伤','确认精进','挑选招式'].includes(c.label))b.dataset.audioCue='none';
      if(c.id?.startsWith('stack-')){
        b.dataset.audioCue='page';
        if(c.disabled)b.setAttribute('aria-current','page');
      }
      if(c.fn===openBook)b.dataset.draftPersistent='';if(kind==='reward'&&c.id?.startsWith('choice-'))b.setAttribute('aria-pressed',String(state.reward.options[state.reward.reviewSelectedIndex]?.action===Number(c.id.slice(7))));Object.assign(b.style,{left:c.b.x/12.8+'%',top:c.b.y/7.2+'%',width:c.b.width/12.8+'%',height:c.b.height/7.2+'%'});b.onclick=e=>{if(held){held=false;if(e.detail>0)return;}if(!hooks.busy()&&(!draftLock()||c.fn===openBook)){G.audio.handleUserGesture();c.fn();}};if(c.inspect){b.onpointerdown=e=>{held=false;start={x:e.clientX,y:e.clientY};timer=setTimeout(()=>{if(b.isConnected&&!hooks.busy()){held=true;c.inspect(true);}},600);};b.onpointermove=e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12)clearTimeout(timer);};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>clearTimeout(timer);b.oncontextmenu=e=>{e.preventDefault();if(!hooks.busy())c.inspect();};}layer.append(b);}
    if(kind==='result')G.render.referencePolish.resultContent(layer,state.referenceResult);
    if(kind==='reward'&&state.reward.referenceAncient&&!state.reviewPanel)G.render.referencePolish.ancientContent(layer,state.reward,i=>{if(!hooks.busy()){G.audio.playUiCue('stamp');change(()=>state.reward.reviewSelectedIndex=i);}},(i,held)=>{if(!hooks.busy())hooks.details(state.reward.options[i],G.render.referencePolish.choiceBox(state.reward,i),held);});
    if(kind==='event'){
      const e=state.event,L=G.render.journeyStory.eventLayout(e.choices.length,e.referenceChoiceTop!=null?e.choices:null,e.referenceChoiceTop,e.referencePaged),p=document.createElement('div');p.id='reference-event-prose';p.tabIndex=0;p.textContent=state.event.body;p.ariaLabel='事件正文';Object.assign(p.style,{left:L.eventPanel.x/12.8+'%',top:(L.bodyTop??190)/7.2+'%',width:L.eventPanel.width/12.8+'%',height:(L.choiceBoxes[0].y-12-(L.bodyTop??190))/7.2+'%',fontSize:G.render.journeyStory.choiceType(!!window.KGAME_MOBILE).body/12.8+'cqw'});layer.append(p);
      // A long passage steps its type down (to a floor) until it fits above the options, rather than scroll.
      for(let size=G.render.journeyStory.choiceType(!!window.KGAME_MOBILE).body,floor=window.KGAME_MOBILE?24:19;p.scrollHeight>p.clientHeight+6&&size>floor;)p.style.fontSize=--size/12.8+'cqw';
    }
    if(kind==='map'||kind==='reward'&&!state.reviewReceipt&&(state.reward.referenceContact||!(state.reward.referenceUpgrade&&Number.isInteger(state.reward.reviewSelectedIndex)))){
      const isMap=kind==='map',value=isMap?state.map.referenceGoal:state.reward.referenceLead;
      const removal=!isMap&&state.reward.removal;
      if(value||removal){
        const p=document.createElement('div');p.id='reference-scene-prose';p.tabIndex=0;
        p.ariaLabel=isMap?'行路说明':'场景说明';p.className=isMap?'map-prose':'reward-prose'+(state.reward.referenceContact?' contact-prose':'');
        if(removal)removalIndex(p,state.reward,value);else p.textContent=value;
        layer.append(p);proseOverlay=p;
        if(removal&&p.scrollHeight>p.clientHeight+1&&p.querySelector('.removal-heading')&&!p.querySelector('.removal-cancel')){
          p.classList.add('more-removals');
          p.setAttribute('aria-description','向下浏览其余招式。选中招名可翻到对应的一叠。');
        }
      }
    }
 




    if(kind==='map'){
      const m=state.map,s=document.createElement('span');s.className='atlas-live';
      s.setAttribute('role','status');s.textContent='第 '+(page+1)+' 段。'+(m.referencePin?.caption||'')+' '+m.referenceProgress+' '+(m.referencePin?.cost||'');
      layer.append(s);
    }
    if(kind==='map'&&state.map.referenceOrder&&window.KGamePursuit){
      const m=state.map,n=m.nodes.find(n=>n.id===m.previewNodeId);
      if(n?.referencePursuit){
        const {x,y,w,h}=orderSlipBox(m,n),slip=KGamePursuit.slip(m.referenceOrder);
        Object.assign(slip.style,{left:x/12.8+'%',top:y/7.2+'%',width:w/12.8+'%',height:h/7.2+'%'});
        layer.append(slip);
      }
    }
    if(kind==='reward'&&state.reviewReceipt&&state.reward.referenceDraftLead&&!KGameSceneHandoff.reduced()){
      const p=document.createElement('div');p.id='reference-scene-prose';p.className='reward-prose';
      p.inert=true;p.style.pointerEvents='none';p.setAttribute('aria-hidden','true');
      p.textContent=state.reward.referenceDraftLead;layer.append(p);proseOverlay=p;
    }
  }
  layer.addEventListener('pointermove',hooks.pointer);layer.addEventListener('pointerdown',hooks.pointer);layer.addEventListener('pointerup',hooks.pointer);
  function change(fn){const focus=document.activeElement?.dataset.referenceAction,before=structuredClone(state);fn();G.render.journeyMotion.change(before,state);buildControls();if(focus)layer.querySelector('[data-reference-action="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});}
  function openBook(){if(hooks.book){hooks.book();return;}bookReturn=state.reviewPanel;change(()=>state.reviewPanel={page:0,index:0});}
  function closeBook(){change(()=>{state.reviewPanel=bookReturn;bookReturn=null;});}
  function orderSlipBox(map,selected){
    const touch=!!window.KGAME_MOBILE,w=touch?290:206,h=touch?440:340;
    const y=Math.max(112,Math.min(704-h,selected.y-40));
    // Leave space for the rotated paper, labels and the paired route seals.
    const margin=touch?60:54,active=new Set([...map.reachableNodeIds,map.currentNodeId,selected.id]);
    const sides=new Set(),clamp=x=>Math.max(330,Math.min(1266-w,x));
    function beside(n){sides.add(clamp(n.x+margin));sides.add(clamp(n.x-margin-w));}
    beside(selected);
    for(const n of map.nodes)if(active.has(n.id))beside(n);
    sides.add(330);sides.add(1266-w);
    let best;
    for(const x of sides){
      if(selected.x+margin>x&&selected.x-margin<x+w)continue;
      let blocked=0,covered=0;
      for(const n of map.nodes){
        if(n.x+margin<=x||n.x-margin>=x+w||n.y+70<=y||n.y-48>=y+h)continue;
        if(active.has(n.id))blocked++;
        else covered++;
      }
      // Keep the current station and choices visible first. For distant
      // markers prefer a small offset over covering another label.
      const cost=Math.abs(x+w/2-selected.x)+64*covered;
      if(!best||blocked<best.blocked||(blocked===best.blocked&&cost<best.cost))best={x,blocked,cost};
    }
    return {x:best.x,y,w,h};
  }
  function buildControls(){
    controls=[];extras=[];
    if(storyStage.active){layer.hidden=true;layer.replaceChildren();finishEntry();return;}
    if(state.reviewPanel){
      const rows=G.render.journeyBook.deckRows(state),groups=G.render.journeyBook.groups(state.player.masterDeckNames),p=state.reviewPanel;
      rows.forEach(r=>hit(r.name,r.box,()=>change(()=>p.index=r.index)));
      hit('收起行囊',R.boxes.close,closeBook);hit('上一页',R.boxes.prev,()=>change(()=>{p.page--;p.index=p.page*8;}),!p.page);hit('下一页',R.boxes.next,()=>change(()=>{p.page++;p.index=p.page*8;}),(p.page+1)*8>=groups.length);sync();return;
    }
    if(kind==='rest')restControls();if(kind==='shop')shopControls();if(kind==='reward')rewardControls();if(kind==='event')eventControls();if(kind==='result')hit('继续上路',G.render.referencePolish.resultButton(state.referenceResult),eventData.next);if(kind==='map')mapControls();if(kind==='passage')hit(state.referencePassage.button,G.render.journeyOpening.passageLayout().next,eventData.next);
    sync();finishEntry();
  }
  function restControls(){
    const r=state.rest,L=G.scenes.restShared.getLayout();hit('翻看行囊',R.boxes.restDeck,openBook);
    if(state.reviewReceipt){hit('继续上路',R.boxes.accept,()=>hooks.commit(model.actions.find(a=>a===3)??model.actions[0]));return;}
    if(Number.isInteger(r.reviewUpgradeIndex)){hit('再想想',R.boxes.cancel,()=>change(()=>r.reviewUpgradeIndex=null));hit('确认精进',R.boxes.accept,()=>hooks.commit(r.reviewUpgradeIndex));return;}
    if(r.mode==='upgrade'){
      const count=G.scenes.restShared.buildUpgradeStacks(r.deckEntries).length,p=r.reviewUpgradePage||0;
      R.upgradeBoxes(state).forEach(row=>{
        const label=row.label+(row.entry.referenceUpgradeLabel?' · '+row.entry.text:'');
        hit(label,row,()=>change(()=>r.reviewUpgradeIndex=row.deckIndex),!model.actions.includes(row.deckIndex),'upgrade-'+row.deckIndex);
      });
      hit('上一页',R.boxes.upgradePrev,()=>change(()=>r.reviewUpgradePage--),p===0);hit('下一页',R.boxes.upgradeNext,()=>change(()=>r.reviewUpgradePage++),(p+1)*4>=count);return;
    }
    hit('温酒裹伤',L.heal,()=>change(()=>r.reviewChoice='heal'),!model.actions.includes(0)||!(model.restHeal||model.camp?.canDraft||model.camp?.canCollect));
    hit('残灯练招',L.upgrade,()=>change(()=>r.reviewChoice='upgrade'),!model.actions.includes(1));
    if(r.reviewChoice)hit(r.reviewChoice==='heal'?'就此疗伤':'挑选招式',R.boxes.restConfirm,()=>hooks.commit(r.reviewChoice==='heal'?0:1));
    hit('继续赶路',L.back,()=>hooks.commit(3),!model.actions.includes(3));
    const paper=window.KGameEra?.restPaper(model);if(paper)action(paper.label,paper.box,paper.open);
    const extra=model.actions.filter(a=>![0,1,3].includes(a));if(extra.length)action('其他歇脚选项',box(750,592,280,44),()=>hooks.options('歇脚',extra.map(a=>({label:({2:hooks.words?.().restClone||'复制附有分身的招式',4:'练力',5:'探寻旧物',6:hooks.words?.().restTraining||'照料',7:'舍去两张牌',8:'添灯'})[a]||'继续',run:()=>hooks.commit(a)}))));
  }
  // Goods stand on the wall shelf three at a time: relics on one page, medicine on the next.
  const GOODS_PER_PAGE=3;
  function stock(){
    const per=S.getRemovePageSize(),known=hooks.stock()||{};
    state.shop.referenceGreeting=hooks.shopGreeting?.(model);
    const all=model.phase==='FakeMerchant'?[]:model.shop.cards.map((c,i)=>({...((c||known.cards?.[i])?card(c||known.cards[i],i):{name:'已售出',referenceEmpty:true}),price:model.shop.prices[i],action:i,sold:!c}));
    const shelf=(group,ids,prior,offset)=>ids.map((id,i)=>({...((id||prior?.[i])?good(group,id||prior[i],offset+i,model.phase==='FakeMerchant'?model.fakeMerchant.price:model.shop.prices[offset+i]):{name:group==='potions'?'药品':'旧物',referenceEmpty:true,action:offset+i,group}),sold:!id}));
    const goods=model.phase==='FakeMerchant'?shelf('relics',model.fakeMerchant.stock,known.relics,0):[...shelf('relics',model.shop.relics,known.relics,7),...shelf('potions',model.shop.potions,known.potions,10)];
    const goodsPages=Math.max(1,Math.ceil(goods.length/GOODS_PER_PAGE));
    const pages=Math.max(1,Math.ceil(all.length/per));page=Math.min(page,pages-1);goodsPage=Math.min(goodsPage,goodsPages-1);
     const noMedicine=(model.relics||[]).map(r=>hooks.item('relics',r.defId)).find(d=>d?.key==='SOZU');
    for(const o of [...all,...goods])if(o){o.referenceCanPurchase=model.actions.includes(o.action);if(o.group==='relics'&&model.shop.noTargets?.[o.action-7])o.referenceBlockReason='牌组中没有可附加此修习的招式。';else if(o.group==='potions'&&!o.referenceCanPurchase&&noMedicine)o.referenceBlockReason='身带'+noMedicine.name+'，收不得药。';else if(o.group==='potions'&&!o.referenceCanPurchase&&model.potions.every(Boolean))o.referenceBlockReason='药囊已满，先丢弃一瓶再购买。';}
    Object.assign(state.shop,{cardOffers:all.slice(page*per,(page+1)*per),relicOffers:goods.slice(goodsPage*GOODS_PER_PAGE,(goodsPage+1)*GOODS_PER_PAGE),browsePage:0,referenceBrowse:all.length>per?{page,pages,count:all.length}:null,referenceNoCards:!all.length,referenceNoRemoval:model.phase==='FakeMerchant'});return {pages,goodsPages,nextShelf:goods[((goodsPage+1)%goodsPages)*GOODS_PER_PAGE]?.group};
  }
  // The shelf is rebuilt for each change. Keep keyboard focus on the
  // corresponding control, and enter the quote on its harmless back button.
  function shopChange(fn,destination){
    const focused=layer.contains(document.activeElement);
    change(fn);
    if(focused)layer.querySelector(destination)?.focus({preventScroll:true});
  }
  function cancelPurchase(){
    const r=state.shop,q=r.purchaseSelection;
    const o=(q.type==='card'?r.cardOffers:r.relicOffers)[q.index];
    shopChange(()=>r.purchaseSelection=null,'[data-reference-action="shop-'+o.action+'"]');
  }
  function shopControls(){
    const r=state.shop,L=S.getLayout(),counts=r.mode==='remove'?null:stock();
    if(r.mode==='remove'){
      const size=S.getRemovePageSize();
      r.removePage=Math.max(0,Math.min(r.removePage,Math.ceil(r.deckEntries.length/size)-1));
      const canRemove=i=>!r.deckEntries[i].referenceLocked;
      if(Number.isInteger(r.removeSelectedIndex)){hit('再想想',L.removeCancel,()=>change(()=>r.removeSelectedIndex=null));hit('确认撤去',L.removeConfirm,()=>model.phase==='TransformSelect'?hooks.commit(r.removeSelectedIndex):hooks.remove(r.removeSelectedIndex),!canRemove(r.removeSelectedIndex)||model.gold<r.removeCost);}
      else{S.getRemoveBoxes(r.deckEntries,L,r.removePage).forEach(b=>hit(r.deckEntries[b.index].name+(canRemove(b.index)?'':' · 不可撤去'),b,()=>change(()=>r.removeSelectedIndex=b.index),!canRemove(b.index),'remove-'+b.index));hit('前一叠',L.removePrev,()=>change(()=>r.removePage--),!r.removePage);hit('后一叠',L.removeNext,()=>change(()=>r.removePage++),(r.removePage+1)*size>=r.deckEntries.length);}
      hit('收起行囊',L.backButton,()=>change(()=>r.mode='browse'),model.phase==='TransformSelect');sync();return;
    }
    if(counts.goodsPages>1){
      const pager=G.render.journeyRedesign.shopGoodsLayout(state)?.pager||box(950,322,270,50);
      const index=(goodsPage+1)+' / '+counts.goodsPages;
      const to=counts.nextShelf==='potions'?'翻看药品':model.phase==='FakeMerchant'?'翻看下页':'翻看旧物';
      const label='旧物 · 药囊 '+index+' · '+to;
      extras.push(ctx=>{
        const shade=G.render.placeMotion?.shopPose(state)?.shade??(r.purchaseSelection?1:0);
 
        ctx.save();ctx.globalAlpha*=1-shade;M.action(ctx,pager,index+'　'+to+' ›');ctx.restore();
      });
      if(!r.purchaseSelection){
        const scale=Math.min(window.innerWidth/1280,window.innerHeight/720);
        const touch=window.KGAME_MOBILE&&M.barOn?.()?Math.ceil(44/scale):0;
        hit(label,{...pager,height:Math.max(pager.height,touch)},()=>change(()=>goodsPage=(goodsPage+1)%counts.goodsPages),false,'shelf-turn');
      }
    }
    function offer(o,group){
      const kind=group==='relics'?'旧物':group==='potions'?'药品':'招式';
      const name=o.referenceEmpty?kind:(o.name||kind);
      if(o.sold)return {label:name+' · 已售出',detail:kind+'已售出，不能再买。'};
      const price=Number.isFinite(o.price)?o.price:null;
      const unit=M.currencyLabel(state);
      const cost=price==null?'':price+' '+unit;
      const reason=o.referenceBlockReason||(!o.referenceCanPurchase?
        (price!=null&&price>model.gold?'尚缺 '+(price-model.gold)+' '+unit+'。':'现在不能成交。'):'');
      const detail=[kind,cost&&'需 '+cost+'。',reason].filter(Boolean).join(' ');
      return {label:'查看'+name+(cost?' · '+cost:''),detail};
    }
    if(r.purchaseSelection){
      const q=r.purchaseSelection,o=(q.type==='card'?r.cardOffers:r.relicOffers)[q.index];
      const quote=[o.name,offer(o,o.group).detail].filter(Boolean).join(' ');
      hit('再想想',L.removeCancel,cancelPurchase,false,'counter-back',null,quote);
      hit('确认成交',L.removeConfirm,()=>hooks.commit(o.action),!model.actions.includes(o.action),'counter-buy',null,quote);
      return;
    }
    const inspect=(type,index)=>shopChange(()=>r.purchaseSelection={type,index},'[data-reference-action="counter-back"]');
    S.getCardBoxes(L).forEach((b,i)=>{
      const o=r.cardOffers[i];if(o&&!b.hidden){const a=offer(o,'cards');
        hit(a.label,b,()=>inspect('card',i),o.sold,'shop-'+o.action,held=>hooks.details(o,b,held),a.detail);}
    });
    (G.render.journeyRedesign.shopGoodsLayout(state)?.boxes||S.getRelicBoxes(L)).forEach((b,i)=>{
      const o=r.relicOffers[i];if(o){const a=offer(o,o.group);
        hit(a.label,b,()=>inspect('relic',i),o.sold,'shop-'+o.action,held=>hooks.details(o,b,held),a.detail);}
    });
    if(!r.referenceNoRemoval){
      const price=r.removeCost,unit=M.currencyLabel(state),off=!model.actions.includes(13);
      const reason=!off?'':model.shop.removed?'这次来访已撤过一招。':
        model.gold<price?'尚缺 '+(price-model.gold)+' '+unit+'。':
        model.deck.length<=1?'至少要留一张招式。':'没有可撤去的招式。';
      hit('撤去旧招',L.removeButton,()=>change(()=>{r.mode='remove';r.removeSelectedIndex=null;}),off,null,null,
        '需 '+price+' '+unit+'。'+reason);
    }
    hit('出门',L.leaveButton,()=>hooks.commit(model.phase==='FakeMerchant'?7:14));
    if(!r.referenceNoCards&&(counts.pages>1||window.KGAME_MOBILE)){
      const browse=delta=>shopChange(()=>page+=delta,'[data-reference-action^="shop-"]:enabled,[data-reference-action^="stock-"]:enabled');
      hit('前一叠',L.browsePrev,()=>browse(-1),page===0,'stock-prev');
      hit('后一叠',L.browseNext,()=>browse(1),page+1>=counts.pages,'stock-next');
    }

    if(model.phase==='FakeMerchant'&&model.actions.includes(6)){
      const foul=model.potions.filter(Boolean).map(id=>hooks.item('potions',id)).find(d=>d.key==='FOUL_POTION');
      action('掷出'+(foul?.name||'药瓶')+'开战',box(950,500,270,56),()=>hooks.commit(6));
    }
  }
  function turnDeck(delta,focus=false){
    const atRemoval=!!state.reward?.removal;
    eventData.turn(delta);
    if(focus||atRemoval)layer.querySelector('[data-reference-action^="choice-"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function deckPager(y){
    // A long deck can span six or more stacks. Keep both ends reachable
    // and dedicate the middle slots to the stacks around the current one.
    const total=eventData.pages;
    const first=Math.min(Math.max(1,page-1),Math.max(1,total-5));
    const ids=[0,...Array.from({length:Math.min(total-2,4)},(_,i)=>first+i),total-1];
    const pitch=72;
    const start=640-ids.length*pitch/2;
    action('前一叠',box(start-118,y,112,64),()=>turnDeck(-1),page===0);
    ids.forEach((target,i)=>{
      const b=box(start+i*pitch+2,y,pitch-4,64),current=target===page;
      extras.push(ctx=>{
        if(current){
          M.sheet(ctx,b,{tone:'#d3ba8e'});
          M.ink(ctx,String(target+1),b.x+b.width/2,y+32,25,'#612f1b','center');
        }else M.action(ctx,b,String(target+1));
      });
      hit('第 '+(target+1)+' 叠，共 '+total+' 叠',b,()=>{
        turnDeck(target-page,true);
      },current,'stack-'+target);
    });
    action('后一叠',box(646+ids.length*pitch/2,y,112,64),()=>turnDeck(1),page+1>=total);
  }
  function removalIndex(panel,r,value){
    const {total,groups}=r.removal;
    const selected=r.options[r.reviewSelectedIndex]?.action;
    const heading=(name,cls)=>{
      const part=document.createElement('div');
      part.className=cls;part.textContent=name;panel.append(part);
      return part;
    };
    panel.classList.add('removal-index');
    panel.setAttribute('aria-label','全副招式与撤招预览');
    panel.setAttribute('aria-live','polite');
    const picked=groups.find(g=>g.at.includes(selected));
    if(picked){
      heading('将撤去第 '+(selected+1)+' 张','removal-intro');
      heading(picked.label,'removal-heading');
      heading('此式　'+picked.at.length+' → '+(picked.at.length-1)+' 张','removal-line');
      heading('全副　'+total+' → '+(total-1)+' 张','removal-line');
      const cancel=document.createElement('button');
      cancel.type='button';cancel.textContent='再想想';cancel.className='removal-cancel';
      cancel.onclick=()=>{if(!hooks.busy())cancelRemoval();};
      panel.append(cancel);
      return;
    }
    if(value)heading(value,'removal-intro');
    heading('全副 '+total+' 张　'+(page+1)+'/'+eventData.pages+' 叠','removal-heading');
    for(const g of groups){
      const jump=document.createElement('button');
      jump.type='button';
      const [first]=g.available;
      jump.disabled=first==null;
      const name=document.createElement('span'),amount=document.createElement('strong');
      name.textContent=g.label;amount.textContent='× '+g.at.length;
      jump.append(name,amount);
      const here=g.available.find(i=>Math.floor(i/4)===page);
      const target=here??first;
      jump.setAttribute('aria-label',g.label+'，共 '+g.at.length+' 张，'+
        (target==null?'不可撤去':'翻到第 '+(Math.floor(target/4)+1)+' 叠'));
      jump.classList.toggle('here',here!=null);
      jump.onclick=()=>{
        if(hooks.busy()||target==null)return;
        const delta=Math.floor(target/4)-page;
        if(delta)eventData.turn(delta);
        layer.querySelector('[data-reference-action="choice-'+target+'"]')?.focus({preventScroll:true});
      };
      panel.append(jump);
    }
  }
  function cancelRemoval(){
    const target=state.reward.options[state.reward.reviewSelectedIndex]?.action;
    change(()=>{state.reward.reviewSelectedIndex=null;});
    layer.querySelector('[data-reference-action="choice-'+target+'"]')?.focus({preventScroll:true});
  }
  function rewardControls(){
    const r=state.reward;
    if(r.referenceUpgrade&&Number.isInteger(r.reviewSelectedIndex)){
      if(!r.referenceContact)hit('翻看行囊',R.boxes.restDeck,openBook);
      hit('再想想',R.boxes.cancel,()=>change(()=>r.reviewSelectedIndex=null));
      hit('确认精进',R.boxes.accept,()=>eventData.pick(r.options[r.reviewSelectedIndex]));return;
    }
    if(state.reviewReceipt){hit('翻看行囊',r.referenceDraftReceipt?R.boxes.deck:R.boxes.cancel,openBook);hit('继续上路',R.boxes.accept,()=>hooks.commit(3));return;}
    const choiceBox=i=>r.referenceAncient?G.render.referencePolish.choiceBox(r,i):R.cardBox(r,i);
    if(r.lootSlots)r.lootSlots.forEach((id,slot)=>{
      if(r.options.some(o=>o.id===id))return;
      const b=rewardCardBox({...r,options:r.lootSlots,reviewSelectedIndex:null,reviewHoverIndex:null},slot);
      extras.push(ctx=>{
        const x=b.x+b.width/2,y=b.y+b.height/2;
        ctx.save();ctx.translate(x,y);ctx.rotate(-.09);ctx.globalAlpha*=.8;
        M.sheet(ctx,box(-44,-23,88,46),{tone:'#aa9672'});
        M.ink(ctx,'已取',0,0,23,'#782e1f','center');ctx.restore();
      });
    });
    const choose=(o,i)=>change(()=>{if(!r.referenceDirect)G.audio.playUiCue(r.mode==='card'?'lift':'stamp');r.reviewSelectedIndex=i;
      if(eventData.pickNotes?.[o.action])r.referenceLead=eventData.pickNotes[o.action];
      r.referenceConfirmLabel=o.confirmLabel||r.referenceBaseConfirmLabel;});
    // The selection is still recorded first so the settling motion knows which item was taken.
    r.options.forEach((o,i)=>{
      const group=r.removal?.groups.find(g=>g.at.includes(o.action));
      const name=group?group.label+'，第 '+(o.action+1)+' 张，撤后同式余 '+(group.at.length-1)+' 张':eventData.pickNotes?.[o.action]?o.name+'，'+eventData.pickNotes[o.action]:o.selectionNote?o.name+'，'+o.selectionNote:o.name;
      hit(name,choiceBox(i),()=>{if(r.referenceGroup)return hooks.details(o,choiceBox(i));choose(o,i);if(r.referenceDirect)eventData.pick(o);},!o.enabled,'choice-'+o.action,held=>hooks.details(o,choiceBox(i),held));
    });
    if(!r.referenceDirect&&!r.referenceUpgrade)hit(r.referenceConfirmLabel,r.referenceAncient||r.referenceContact?G.render.referencePolish.confirm:R.boxes.confirm,()=>eventData.pick(r.options[r.reviewSelectedIndex]),r.referenceGroup?!model.actions.includes(2):r.reviewSelectedIndex==null);
    if(eventData.skip)hit(r.referenceSkipLabel,r.referenceContact?G.render.referencePolish.contactSkip:G.scenes.reward.getLayout(r.options.length).skip,eventData.skip);
    if(!r.referenceContact)hit('翻看行囊',R.boxes.deck,openBook);
    if(eventData.pages>=3&&model.phase==='TransformSelect'&&!r.referenceContact){
      deckPager(610+(M.rewardDrop?.('body',r)||0));
    }else if(eventData.pages>1){const d=M.rewardDrop?.('body',r)||0;action('前一叠',box(444,610+d,170,48),()=>turnDeck(-1),page===0);action('后一叠',box(650,610+d,170,48),()=>turnDeck(1),page+1>=eventData.pages);}
    eventData.extras?.forEach((e,i)=>action(e.label,r.referenceContact&&r.referenceGroup?box(414+i*236,620,220,56):box(444+i*240,r.referenceSpoilsOverview?668:658,224,42),e.run));
  }
  function eventControls(){
    const e=state.event,L=G.render.journeyStory.eventLayout(e.choices.length,e.referenceChoiceTop!=null?e.choices:null,e.referenceChoiceTop,e.referencePaged);
    e.choices.forEach((choice,i)=>hit(choice.label,L.choiceBoxes[i],()=>{
      const {run,hasConfirmation}=eventData.currentOptions[i];if(!hasConfirmation&&choice.detail.length>50)hooks.options(choice.label,[{label:'确认选择',run}],choice.detail);else run();
    },false,'event-'+eventData.currentOptions[i].action,null,choice.detail));
    // Page turns are written on the paper (render/journey-story.js paperPager); the old buttons remain as the fallback.
    if(eventData.pages>1&&L.pager){extras.push(ctx=>G.render.journeyStory.paperPager(ctx,L.pager,page,eventData.pages));hit('前一页',L.pager.prev,()=>eventData.turn(-1),page===0);hit('后一页',L.pager.next,()=>eventData.turn(1),page+1>=eventData.pages);}
    else if(eventData.pages>1){action('前一页',box(48,524,144,52),()=>eventData.turn(-1),page===0);action('后一页',box(212,524,144,52),()=>eventData.turn(1),page+1>=eventData.pages);}
  }
  function activate(v,nextKind){if(nextKind!=='reward')spoilsRow=null;enterFrom=state||previousPage;previousPage=null;entryPending=true;storyStage.hide(nextKind==='result');model=v;kind=nextKind;state=base(v,nextKind==='passage'?'map':nextKind);selected=null;document.querySelector('#entry-ui').hidden=true;document.querySelector('#surface').hidden=true;document.querySelector('#run-ledger').hidden=true;}
  async function prepareShop(v,ctx){
    const known=hooks.stock(),cards=v.shop.cards.slice(0,S.getRemovePageSize()).map((offer,i)=>{
      const entry=offer||known?.cards[i];
      return entry?{...card(entry,i),sold:!offer}:null;
    });
    const goods=[...v.shop.relics.map((id,i)=>['relics',id||known?.relics[i]]),...v.shop.potions.map((id,i)=>['potions',id||known?.potions[i]])];
    const paths=[G.render.journeyRedesign.art.shop,...cards.map(offer=>offer?.artPath),
      ...goods.slice(0,GOODS_PER_PAGE).map(([group,id])=>id&&G.render.assets.getRelicPath(good(group,id,-1).id))];
    await Promise.allSettled([...new Set(paths.filter(Boolean))].map(path=>G.render.assets.decodeImage(path)));
    if(!KGameSceneHandoff.reduced())G.render.journeyRedesign.warmShopEntry(ctx,cards);
  }
  function show(v,receipt=''){
    // Shop stock survives later rooms in reference snapshots. Location, rather
    // than stale stock, determines whether a pending removal belongs here.
    const shopSelection=v.phase==='TransformSelect'&&v.choose.kind==='Remove'&&v.map.some(n=>n.x===v.position?.x&&n.y===v.position?.y&&n.type===4);
    if(!['Shop','FakeMerchant','Rest'].includes(v.phase)&&!(v.phase==='TransformSelect'&&(v.choose.rest||shopSelection)))return false;
    const previous=kind;activate(v,v.phase==='Rest'||v.choose.rest?'rest':'shop');
    if(kind==='rest'){
      const selecting=v.phase==='TransformSelect',variants=new Map();
      const deckEntries=state.deckEntries.map(d=>{
        const canUpgrade=d.canUpgrade&&v.actions.includes(selecting?d.index:1);
        // Compute once per visit from both actual faces. The engine's deck view has
        // no presentation indices, so truly identical copies still share one row.
        const referenceUpgradeKey=canUpgrade?JSON.stringify(v.deck[d.index]):null;
        if(canUpgrade){
          if(!variants.has(d.deckName))variants.set(d.deckName,new Set());
          variants.get(d.deckName).add(referenceUpgradeKey);
        }
        return {...d,canUpgrade,referenceUpgradeKey};
      });
      // An enchantment can fall beyond the two-line description. Mark only
      // names that have distinct selectable versions, even across pages.
      for(const entry of deckEntries){
        if(!entry.canUpgrade||variants.get(entry.deckName).size<2)continue;
        const traits=[],enchant=hooks.enchantment?.(entry.enchantment);
        if(entry.key==='GENETIC_ALGORITHM')traits.push('架势 '+entry.block);
        if(enchant)traits.push(enchant.name+(enchant.text.includes('{amount}')?' '+(entry.enchantAmount||1):''));
        // A fresh Goopy enchantment starts at one and adds no block yet.
        if(entry.enchantment==='Goopy'&&entry.enchantAmount>1)traits.push((entry.block>0?'架势 +':'成长 +')+(entry.enchantAmount-1));
        entry.referenceUpgradeLabel=[entry.name,...traits].join(' · ');
      }
      state.rest={mode:selecting?'upgrade':'choice',referenceCommittedUpgrade:selecting,healAmount:v.actions.includes(0)?v.restHeal:0,deckEntries,reviewUpgradePage:0,reviewChoice:null,reviewUpgradeIndex:null};
      if(v.camp){
        const c=v.camp,r=state.rest;
        r.camp=c;
        if(c.tent){
          const learned=c.trained&&Number.isInteger(v.restUpgradeIndex)?deckEntries[v.restUpgradeIndex]?.name:null;
          r.note=learned?'已精进「'+learned+'」。还可另作安排。':
            v.actions.every(a=>a===3)&&!selecting?'帐中歇过，可以上路了。':'有行军小帐，各项可做一次。';
        }
      }
      if(v.restResult){
        const cardIndex=v.restUpgradeIndex,upgraded=Number.isInteger(cardIndex)?deckEntries[cardIndex]:null;
        const lines=receipt.split('\n').filter(Boolean);
        const cardName=upgraded?.name||lines.find(x=>x.startsWith('获得 '))?.slice(3);
        const title=upgraded?'再练一式':receipt.includes('气血')?'伤口已裹好':cardName?'再练一式':'破庙暂歇';
        // Discarding a potion can replace the last action's prose; the camp
        // receipt still belongs to the confirmed upgrade, including on reload.
        // An upgrade is one changed instance. Keep any independent rewards
        // from that rest, without reporting the change as two transactions.
        const summary=upgraded?['精进 '+cardName]:lines;
        if(upgraded&&lines.includes('获得 '+cardName)){
          const matching=['获得 '+cardName,'移出 '+cardName.replace(/⁺$/,'')];
          for(const line of lines){
            const match=matching.indexOf(line);
            if(match<0)summary.push(line);else matching.splice(match,1);
          }
        }
        state.reviewReceipt={kind:'rest',title,cardIndex,cardName,lines:summary.length?summary:['气血 '+v.hp+' / '+v.maxHp],lockMs:0};
      }
    }else if(kind==='shop'){
      if(lastShopKey!==hooks.stock()?.key){page=0;goodsPage=0;lastShopKey=hooks.stock()?.key;}state.shop={mode:v.phase==='TransformSelect'?'remove':'browse',referenceRemovalPaid:v.phase==='TransformSelect'&&!v.shop.paymentPending,cardOffers:[],relicOffers:[],deckEntries:state.deckEntries.map((entry,i)=>({...entry,referenceLocked:!!v.deck[i].eternal||v.phase==='TransformSelect'&&!v.actions.includes(i)})),removePage:0,removeSelectedIndex:null,removeCost:v.phase==='TransformSelect'&&!v.shop.paymentPending?0:v.shop.prices[13]||0,purchaseSelection:null,note:receipt.replaceAll('\n',' · ')};
    }else return false;
    buildControls();return true;
  }
  function choices(v,{title,backdrop,lead='',cards,goods,pick,skip,skipLabel='跳过',confirm='带走此式',extra=[],group=false,compareUpgrade=false,ancient=false,contact=false,choiceLabel,selectionHint,removal=null,pickNotes=null,overview=false,battleDraft=false,direct=false}){
    activate(v,'reward');if(backdrop)state.referenceEventArt=state.referenceRewardArt=backdrop;
    page=0;const all=cards?cards.map((c,i)=>({...card(c,i),referenceUpgrade:compareUpgrade?upgrade(c):null,action:c.referenceAction??i,enabled:group||v.actions.includes(c.referenceAction??i)})):goods;
    // Direct choices take effect on the press itself, like spoils and card drafts in the reference game.
    direct=direct&&!group&&!compareUpgrade&&!ancient;
    // One instruction per page: the row above the choices says how to choose; a title that already
    // says it (选择…的招式) leaves the row empty. Touch adds the long-press reading here instead of a second line
    // over the art. Nothing is repeated under the choices until one is picked (已选 · …).
    choiceLabel??=group?'整组三式':direct?(cards?'点牌即收，右键细读':'点选即收'):/^选择/.test(title)?'':cards?'点选一张':'点选一件';
    if(window.KGAME_MOBILE)choiceLabel=choiceLabel?choiceLabel+'，长按细读':'长按牌面细读';
    selectionHint??='';
    const lootSlots=overview&&!contact&&all.length<=4&&new Set(all.map(o=>o.id)).size===all.length?spoilsSlots(v,all):null;
    const set=()=>{state.reward={lootSlots,...(removal?{removal}:{}),mode:cards?'card':'relic',referenceDirect:direct,referenceDecisionDraft:battleDraft,referenceExtras:extra.map(item=>item.label),referenceStablePlacement:battleDraft||!!window.KGameRules?.modern(v.rules)&&!cards,referenceAncient:ancient,referenceContact:contact,referenceUpgrade:compareUpgrade,options:all.slice(page*4,page*4+4),goldAward:0,reviewSelectedIndex:null,referenceHeading:title,referenceLead:lead,referenceProseOverlay:true,referenceSpoilsOverview:overview,referenceBaseConfirmLabel:confirm,referenceChoiceLabel:choiceLabel,referenceSelectionHint:selectionHint,referenceConfirmLabel:confirm,referenceSkipLabel:skipLabel,referenceHideSkip:!skip,referenceGroup:group,referenceGroupSelected:group&&v.bundle.selected>=0};eventData={pick,skip,pickNotes,pages:Math.ceil(all.length/4),turn:delta=>{page+=delta;set();},extras:extra};buildControls();};set();return true;
  }
  function event(v,{title,body,options,eventId,context,art}){
    activate(v,'event');page=0;if(storyStage.event(v,{title,body,options,eventId,context,art})){state.event={eventId,title,body,mode:'choice',choices:options.map(o=>({action:o.action,label:o.label,detail:o.detail}))};buildControls();return;}
    // The page size follows the measured option heights (render/journey-story.js eventPlan).
    const plan=G.render.journeyStory.eventPlan?.(options.map(o=>({detail:o.detail||''}))),per=plan?plan.per:options.some(o=>o.detail?.length>35)?2:3;
    const set=()=>{const currentOptions=options.slice(page*per,page*per+per);state.event={eventId:eventId||'reference-'+v.eventInfo.key,actNumber:state.map.actNumber,actTitle:'第 '+v.act+' 程',title,body,referenceBodyOverlay:true,referenceChoiceTop:plan?plan.top:null,referencePaged:Math.ceil(options.length/per)>1,mode:'choice',choices:currentOptions.map(o=>({action:o.action,label:o.label,detail:o.detail||''}))};eventData={currentOptions,pages:Math.ceil(options.length/per),turn:delta=>{page+=delta;set();}};buildControls();};set();
  }
  let lastCollectedRun=null;
  function receipt(v,lines){
    const former=(state||previousPage)?.reward,fromDraft=former?.referenceDecisionDraft;
    const choice=fromDraft&&former.options[former.reviewSelectedIndex];
    const collected=choice&&lines.some(x=>x.startsWith('获得 ')&&x.slice(3)===choice.name);
    // Keep the first closer look. Later picks stay in their original slots.
    // The explicit Continue action is still required, including after restore.
    const received=collected&&v.id!=null&&lastCollectedRun===v.id?
      {options:former.options,index:former.reviewSelectedIndex,heading:former.referenceHeading}:null;
    if(collected)lastCollectedRun=v.id;
    const empty=v.phase==='Treasure'&&v.emptyChest;
    if(empty)lines=['炼银坩埚　首个木箱为空。',...lines];
    activate(v,'reward');state.reward={options:[],received,referenceDraftReceipt:!!fromDraft,referenceDraftLead:fromDraft?former.referenceLead:null};state.reviewReceipt={kind:'reward',caption:empty?'你把箱子翻了个底朝天，连一文钱也没倒出来。':'',title:empty?'空木箱':lines.includes('本次未收新招')?'收招上路':'清点行囊',cardName:lines.find(x=>x.startsWith('获得 '))?.slice(3),lines:lines.length?lines:['气血 '+v.hp+' / '+v.maxHp,'铜钱 '+v.gold+' · 招式 '+v.deck.length+' 张'],lockMs:0};buildControls();}
  function result(v,{next,...data}){activate(v,'result');state.scene='event';state.referenceResult={...data,act:v.act};eventData={next};if(!storyStage.result(v,{...data,next}))storyStage.hide();buildControls();}
  function mapControls(){
    const m=state.map,scale=Math.min(window.innerWidth/1280,window.innerHeight/720);
    const touch=window.KGAME_MOBILE?Math.ceil(44/scale)+2:0;
    // A second press on the already previewed, reachable node travels there; the confirm button stays.
    m.nodes.forEach(n=>{
      const w=Math.max(76,touch,n.referenceLabel.length*(window.KGAME_MOBILE?24:20)+18);
      const a=G.render.referenceAtlas.label(n,m);
      hit(a.name,box(n.x-w/2,n.y-25,w,Math.max(88,touch)),()=>{
        if(m.previewNodeId===n.id&&m.reachableNodeIds.includes(n.id))hooks.commit(n.action);
        else if(m.previewNodeId!==n.id){
          G.audio.playUiCue('stamp');change(()=>eventData.select(n.id));
          if(m.reachableNodeIds.includes(n.id)&&['street','elite','gate'].includes(n.type))
            hooks.warmBattle?.(model,{y:n.tier,type:n.type==='gate'?6:1});
        }
      },false,'route-'+n.id,null,a.description,a.selected);
    });
    if(m.previewNodeId)hit('取消预选',box(172,416,146,56),clearRoute,false,'route-clear');
    const n=m.nodes.find(n=>n.id===m.previewNodeId);
    if(n&&m.reachableNodeIds.includes(n.id)){
      const b=G.scenes.map.getPreviewConfirmBox(),h=Math.max(b.height,touch);
      hit(n.referenceTravelLabel||'前往此处',{...b,y:b.y+b.height-h,height:h},()=>hooks.commit(n.action),false,'route-confirm',null,n.referenceCaption);
    }
    const nav=(id,label,name,x,delta,disabled)=>{
      const b=box(x,650,84,52),h=Math.max(b.height,touch);
      extras.push(ctx=>M.action(ctx,b,label,{enabled:!disabled}));
      hit(name,{...b,y:Math.min(720-h,b.y+(b.height-h)/2),height:h},()=>eventData.turn(delta),disabled,'route-'+id);
    };
    nav('prev','前段','前一段',40,-1,page===0);
    nav('here','归位','回到当前位置',136,eventData.currentPage-page,page===eventData.currentPage);
    nav('next','后段','后一段',232,1,page+1>=eventData.pages);
    extras.push(ctx=>{
      const from=page*G.render.referenceAtlas.stride,to=Math.min(eventData.maxRow,from+G.render.referenceAtlas.stride);
      M.sheet(ctx,box(712,63,184,39),{alpha:.97});
      M.ink(ctx,'第 '+from+' — '+to+' 站',804,83,window.KGAME_MOBILE?23:20,'#402c19','center');
    });
  }
  function routeFocus(previous){
    if(!previous?.startsWith('route-'))return;
    const find=id=>layer.querySelector('button[data-reference-action="'+CSS.escape(id)+'"]:enabled');
    (find(previous)||find('route-'+state.map.previewNodeId)||find('route-here')||
      layer.querySelector('button[data-reference-action^="route-"]:enabled'))?.focus({preventScroll:true});
  }
  function clearRoute(){
    const focus=document.activeElement?.dataset.referenceAction;
    const pin=state.map.previewNodeId;
    change(()=>eventData.select(null));
    if(focus)routeFocus('route-'+pin);
  }
  function map(v,context){
    const source=state||previousPage;
    const prior=source?.scene==='map'&&model?.phase==='Map'&&model.id===v.id&&model.act===v.act&&model.revision===v.revision&&
      model.position.x===v.position.x&&model.position.y===v.position.y?source.map:null;
    activate(v,'map');
    const chart=G.render.referenceAtlas.plan(v,context),routes=chart.routes;
    page=Math.min(prior?.referencePage??chart.currentPage,chart.pages-1);
    // Warm only an already public destination, never a question mark.
    const fights=routes.map(r=>v.map.find(n=>n.x===r.x&&n.y===r.y));
    if(fights.length&&fights.every(n=>n&&[1,2,6].includes(n.type)&&n.y===fights[0].y&&(n.type===6)===(fights[0].type===6)))
      hooks.warmBattle?.(v,fights[0]);
    const select=id=>{state.map=chart.project(page,id)};
    eventData={...chart,select,turn:delta=>{
      page=Math.max(0,Math.min(chart.pages-1,page+delta));
      const pin=state.map.previewNodeId,focus=document.activeElement?.dataset.referenceAction;
      select(pin);buildControls();routeFocus(focus);
    }};
    const old=prior?.previewNodeId;
    select(old&&(!prior.reachableNodeIds.includes(old)||routes.some(n=>n.x+':'+n.y===old))?old:null);
    buildControls();
  }
  function passage(v,{title,body,button='继续',next,art,id,era}){activate(v,'passage');state.referencePassage={act:v.act,title,body,button,readingShade:!art&&v.act===2,art:art||(v.act===2?G.render.journeyArt.places['act2-street'].path:G.render.journeyStory.paths.arrival),era:era||null};state.mission={storyRevision:v.continuity?v.revision+':'+title:v.revision};eventData={next};storyStage.passage(v,{title,body,button,next,art:state.referencePassage.art,id,date:window.KGameEra?.dateLine(era)||''});buildControls();}
  function renderReward(ctx){
    const r=state.reward,selected=r.options[r.reviewSelectedIndex];
    if(r.referenceAncient){G.render.referencePolish.ancient(state,ctx);return;}
    if(!r.referenceUpgrade||!selected){R.renderReward(state,ctx);return;}
    if(r.referenceContact)G.render.referencePolish.contactStage(state,ctx);
    else R.stage(ctx,state,'reward');
    R.renderUpgradeComparison(ctx,state,selected,selected.referenceUpgrade,{contact:r.referenceContact,subtitle:'点选招式，比较原式与精进效果。'});
  }
  function render(ctx,dt){
    if(!kind)return false;
    const motion=G.render.journeyMotion;
    state.timeMs=performance.now();motion.update(dt,state);syncDraftControls();
    if(storyStage.active){motion.capture();return true;}
    const chapter=kind==='map'?window.KGameClosingMotion:null;
    const departure=kind==='reward'?KGameSceneHandoff.rewardDeparture()?.content:undefined;
    const ending=kind==='reward'?(window.KGameClosingMotion?.rewardAlpha()??1):1;
    const departing=departure!==undefined||ending!==1?(departure??1)*ending:undefined;
    const contact=kind==='reward'&&state.reward.referenceContact;
    const choiceOpacity=contact?(window.KGameClosingMotion?.contactAlpha('choices')??1):1;
    if(proseOverlay)proseOverlay.style.opacity=motion.proseOpacity()*(chapter?.alpha('mapNotes')??1)*(G.render.rewardDraftMotion?.prose(!!state.reward?.referenceDraftReceipt)??1)*(kind==='reward'?KGameSceneHandoff.spoilsFade(75,160):1)*(departing??1)*choiceOpacity;
    if(contact)for(const effect of layer.getElementsByClassName('ancient-effect'))effect.style.opacity=choiceOpacity;
    if(state.reviewPanel)G.render.journeyBook.renderDeck(ctx,state);else if(kind==='rest')R.renderRest(state,ctx);else if(kind==='shop')G.scenes.shop.render(state,ctx);else if(kind==='reward')renderReward(ctx);else if(kind==='result')G.render.referencePolish.result(state,ctx);else if(kind==='event')G.render.journeyStory.renderEvent(state,ctx);else if(kind==='map')G.scenes.map.render(state,ctx);else if(kind==='passage')G.render.journeyOpening.renderPassage(state,ctx);
    if(extras.length&&departing!==0){
      ctx.save();
      if(departing!==undefined)ctx.globalAlpha*=departing;
      if(chapter)ctx.globalAlpha*=chapter.alpha('mapPaging');
      if(contact)ctx.globalAlpha*=window.KGameClosingMotion?.contactAlpha('action')??1;
      if(state.reward?.referenceDecisionDraft)ctx.globalAlpha*=G.render.rewardDraftMotion?.controlsOpacity()??1;
      extras.forEach(draw=>draw(ctx));
      ctx.restore();
    }
    motion.render(ctx,state,departing);motion.capture();return true;
  }
  function hide(previous,keepEvent=false){if(previous||state)previousPage=previous||state;entryPending=false;enterFrom=null;storyStage.hide(keepEvent);kind='';state=null;layer.hidden=true;layer.replaceChildren();proseOverlay=null;controls=[];}
  function cancel(){if(storyStage.cancel())return true;if(!kind)return false;if(kind==='map'&&state.map?.previewNodeId&&!state.reviewPanel){clearRoute();return true;}if(state.reviewPanel){closeBook();return true;}if(state.reward?.removal&&Number.isInteger(state.reward.reviewSelectedIndex)){cancelRemoval();return true;}if(state.reward?.referenceUpgrade&&Number.isInteger(state.reward.reviewSelectedIndex)){change(()=>state.reward.reviewSelectedIndex=null);return true;}if(state.shop?.purchaseSelection){cancelPurchase();return true;}if(Number.isInteger(state.shop?.removeSelectedIndex)){change(()=>state.shop.removeSelectedIndex=null);return true;}if(state.shop?.mode==='remove'&&model.phase==='Shop'){change(()=>state.shop.mode='browse');return true;}if(state.rest?.reviewChoice||Number.isInteger(state.rest?.reviewUpgradeIndex)){change(()=>{state.rest.reviewChoice=null;state.rest.reviewUpgradeIndex=null;});return true;}return false;}
  return {show,choices,event,result,map,passage,receipt,good,describeCard:card,prepareShop,render,hide,cancel,lookup:name=>registry.get(name),get state(){return state;},get active(){return !!kind;},click:p=>{const c=controls.find(c=>!c.disabled&&p.x>=c.b.x&&p.x<=c.b.x+c.b.width&&p.y>=c.b.y&&p.y<=c.b.y+c.b.height);if(c&&!hooks.busy()&&(!draftLock()||c.fn===openBook))c.fn();},get controls(){if(storyStage.active)return storyStage.controls();return controls.map(({label,b,disabled,id})=>({label,...b,disabled,id}));}};
};
