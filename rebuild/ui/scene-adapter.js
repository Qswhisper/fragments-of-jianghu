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
    if(delta>0?page+1<eventData.pages:page>0){e.preventDefault();eventData.turn(delta);}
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
  const rewardCardBox=R.cardBox;R.cardBox=(r,i)=>rewardCardBox(r.referenceStablePlacement?{...r,reviewSelectedIndex:null}:r,i);
  const originalMapConfirm=G.scenes.map.getPreviewConfirmBox;G.scenes.map.getPreviewConfirmBox=()=>kind==='map'?box(46,576,256,60):originalMapConfirm();
  const storyStage=KGameStoryStage(hooks);
  const registry=new Map(),artAliases=new Map(),oldRelicPath=G.render.assets.getRelicPath;
  G.render.assets.getRelicPath=id=>artAliases.has(id)?artAliases.get(id):oldRelicPath(id);
  const box=(x,y,width,height)=>({x,y,width,height});
  function card(c,index=0){
    const word=hooks.card(c),style=(hooks.character?.()||model?.character)==='defect'?'combo':(hooks.character?.()||model?.character)==='regent'?'iron':(hooks.character?.()||model?.character)==='silent'?'dirty':'blade',key=String(c.key||'');
    const sourceArt=hooks.art?.('cards',c.id),artKey=sourceArt?.art||(/SHIV|DAGGER|KNIFE/.test(key)?'dirty_hidden_blade':/POISON|VENOM|NOXIOUS/.test(key)?'dirty_lime_throw':/FLURRY|PUMMEL|TWIN/.test(key)?'combo_chain_punch':c.block>0?'basic_defend':c.type==='Power'?'iron_bar':'basic_strike');
    const art=sourceArt?.path||KGAME_CARD_ART_MANIFEST.cards[artKey]||KGAME_CARD_ART_MANIFEST.cards.basic_strike;
    const d={...c,...word,referenceCard:true,referenceRules:hooks.rules?.(),id:'reference:'+c.key,style,type:c.type?.toLowerCase(),cost:c.x?'X':Math.max(0,c.cost),baseCost:c.cost,referenceStarCost:c.printedStarCost>=0||c.starX?c.starCost:null,referenceStarX:c.starX,referenceStarLabel:'余势',referenceArtFraming:sourceArt?.framing,artPath:typeof art==='string'?art:art.path,deckName:word.name,index,sourceIndex:index,canUpgrade:!c.upgraded&&hooks.definition(c.id)?.upgradable!==false,
 
      referenceRarity:hooks.definition(c.id)?.rarity};
    registry.set(d.name,d);return d;
  }
  function upgrade(c){const def=hooks.definition(c.id);return card({...c,upgraded:true,cost:def.cost+def.upgradeCost,damage:def.baseDamage+def.upgradeDamage,block:def.baseBlock+def.upgradeBlock});}
  function good(group,id,action,price=0,visualOverride){
    const d=hooks.item(group,id),key=String(d.key||''),visual=visualOverride||hooks.art?.(group,id)?.art||(group==='potions'?'iron_canteen':/STONE|ROCK|LOCK|GIRYA/.test(key)?'whetstone':/BOOK|MANUAL|SCROLL/.test(key)?'secret_manual':/BAG|PURSE|COIN/.test(key)?'heavy_money_bag':/BLOOD|BANDAGE/.test(key)?'blood_bandage':/BOOT/.test(key)?'beiyang_boots':/WATCH|CLOCK/.test(key)?'doomed_watch':/STAR|ARROW/.test(key)?'sleeve_trigger':/FLAGON|FLASK|JAR/.test(key)?'burning_liquor':'rusty_mirror');
    const alias='reference-'+group+'-'+id+(visualOverride?'-'+visualOverride:'');artAliases.set(alias,(!visualOverride&&hooks.art?.(group,id)?.path)||oldRelicPath(visual));
    return {id:alias,name:d.name,description:d.text,text:d.text,artPath:hooks.art?.(group,id)?.path,action,price,sold:false,group};
  }
  function base(v,scene){
    const deck=v.deck.map((c,i)=>{const d=card(c,i);if(d.canUpgrade)d.referenceUpgrade=upgrade(c);return d;});
    return {referenceView:true,referenceRules:v.rules,referenceRewardArt:G.render.journeyArt.rewardArt(v),referenceCurrencyLabel:window.KGameRules?.modern(v.rules)?hooks.currency?.():undefined,scene,timeMs:performance.now(),settings:{volume:0,quality:'high'},player:{hp:v.hp,maxHp:v.maxHp,gold:v.gold,chosenStyle:v.character==='defect'?'combo':v.character==='regent'?'iron':v.character==='silent'?'dirty':'blade',masterDeckNames:deck.map(c=>c.name),deckSize:deck.length,relics:v.relics.map(r=>good('relics',r.defId,-1).id)},map:{actNumber:v.act===3?5:v.act},combat:{actNumber:v.act===3?5:v.act,nodeType:'street',enemies:[],hand:[]},nemesis:{pool:[]},deckEntries:deck};
  }
  function hit(label,b,fn,disabled=false,id,inspect){controls.push({label,b,fn,disabled,id,inspect});}
  function action(label,b,fn,disabled=false){extras.push(ctx=>M.action(ctx,b,label,{enabled:!disabled}));hit(label,b,fn,disabled);}
  function draftLock(){
    return kind==='reward'&&!!G.render.rewardDraftMotion?.locksControls(state);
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
    for(const c of controls){const b=document.createElement('button');let held=false,timer=null,start=null;b.type='button';b.ariaLabel=c.label;b.disabled=c.disabled;b.textContent=c.label;if(c.id)b.dataset.referenceAction=c.id;if(c.fn===openBook)b.dataset.draftPersistent='';if(kind==='reward'&&c.id?.startsWith('choice-'))b.setAttribute('aria-pressed',String(state.reward.options[state.reward.reviewSelectedIndex]?.action===Number(c.id.slice(7))));Object.assign(b.style,{left:c.b.x/12.8+'%',top:c.b.y/7.2+'%',width:c.b.width/12.8+'%',height:c.b.height/7.2+'%'});b.onclick=()=>{if(held){held=false;return;}if(!hooks.busy()&&(!draftLock()||c.fn===openBook)){G.audio.handleUserGesture();c.fn();}};if(c.inspect){b.onpointerdown=e=>{held=false;start={x:e.clientX,y:e.clientY};timer=setTimeout(()=>{if(b.isConnected&&!hooks.busy()){held=true;c.inspect(true);}},600);};b.onpointermove=e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12)clearTimeout(timer);};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>clearTimeout(timer);b.oncontextmenu=e=>{e.preventDefault();if(!hooks.busy())c.inspect();};}layer.append(b);}
    if(kind==='result')G.render.referencePolish.resultContent(layer,state.referenceResult);
    if(kind==='reward'&&state.reward.referenceAncient&&!state.reviewPanel)G.render.referencePolish.ancientContent(layer,state.reward,i=>{if(!hooks.busy())change(()=>state.reward.reviewSelectedIndex=i);},(i,held)=>{if(!hooks.busy())hooks.details(state.reward.options[i],G.render.referencePolish.choiceBox(state.reward,i),held);});
    if(kind==='event'){
      const e=state.event,L=G.render.journeyStory.eventLayout(e.choices.length,e.referenceChoiceTop!=null?e.choices:null,e.referenceChoiceTop,e.referencePaged),p=document.createElement('div');p.id='reference-event-prose';p.tabIndex=0;p.textContent=state.event.body;p.ariaLabel='事件正文';Object.assign(p.style,{left:L.eventPanel.x/12.8+'%',top:(L.bodyTop??190)/7.2+'%',width:L.eventPanel.width/12.8+'%',height:(L.choiceBoxes[0].y-12-(L.bodyTop??190))/7.2+'%',fontSize:G.render.journeyStory.choiceType(!!window.KGAME_MOBILE).body/12.8+'cqw'});layer.append(p);
      // A long passage steps its type down (to a floor) until it fits above the options, rather than scroll.
      for(let size=G.render.journeyStory.choiceType(!!window.KGAME_MOBILE).body,floor=window.KGAME_MOBILE?24:19;p.scrollHeight>p.clientHeight+6&&size>floor;)p.style.fontSize=--size/12.8+'cqw';
    }
    if(kind==='map'||kind==='reward'&&!state.reviewReceipt&&(state.reward.referenceContact||!(state.reward.referenceUpgrade&&Number.isInteger(state.reward.reviewSelectedIndex)))){
      const isMap=kind==='map',value=isMap?state.map.referenceGoal:state.reward.referenceLead;
      if(value){const p=document.createElement('div');p.id='reference-scene-prose';p.tabIndex=0;p.textContent=value;p.ariaLabel=isMap?'行路说明':'场景说明';p.className=isMap?'map-prose':'reward-prose'+(state.reward.referenceContact?' contact-prose':'');layer.append(p);proseOverlay=p;}
    }
 




    if(kind==='map'&&state.map.referenceOrder&&window.KGamePursuit){const n=state.map.nodes.find(n=>n.id===state.map.previewNodeId);if(n?.referencePursuit){
      const phone=!!window.KGAME_MOBILE,w=phone?290:206,h=phone?440:340,edge=phone?300:262,clamp=x=>Math.max(edge,Math.min(1268-w,x));
      const y=Math.max(64,Math.min(704-h,n.y-40)),own=x=>n.x+30>x&&n.x-30<x+w;
      const hides=x=>state.map.nodes.reduce((sum,o)=>o.id===n.id||!(o.x+38>x&&o.x-38<x+w&&o.y+63>y&&o.y-24<y+h)?sum:sum+(state.map.reachableNodeIds.includes(o.id)?10:o.id===state.map.currentNodeId?6:1),0);
      const sides=[clamp(n.x+46),clamp(n.x-46-w)].filter(x=>!own(x)),x=sides.length?sides.reduce((a,b)=>hides(b)<hides(a)?b:a):clamp(n.x+46);
      const slip=KGamePursuit.slip(state.map.referenceOrder);Object.assign(slip.style,{left:x/12.8+'%',top:y/7.2+'%',width:w/12.8+'%',height:h/7.2+'%'});layer.append(slip);}}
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
      R.upgradeBoxes(state).forEach(row=>hit(row.entry.name,row,()=>change(()=>r.reviewUpgradeIndex=row.deckIndex),!model.actions.includes(row.deckIndex),'upgrade-'+row.deckIndex));
      const count=G.scenes.restShared.buildUpgradeStacks(r.deckEntries).length,p=r.reviewUpgradePage||0;
      hit('上一页',R.boxes.upgradePrev,()=>change(()=>r.reviewUpgradePage--),p===0);hit('下一页',R.boxes.upgradeNext,()=>change(()=>r.reviewUpgradePage++),(p+1)*4>=count);return;
    }
    hit('温酒裹伤',L.heal,()=>change(()=>r.reviewChoice='heal'),!model.actions.includes(0)||!model.restHeal);
    hit('残灯练招',L.upgrade,()=>change(()=>r.reviewChoice='upgrade'),!model.actions.includes(1));
    if(r.reviewChoice)hit(r.reviewChoice==='heal'?'就此疗伤':'挑选招式',R.boxes.restConfirm,()=>hooks.commit(r.reviewChoice==='heal'?0:1));
    hit('继续赶路',L.back,()=>hooks.commit(3),!model.actions.includes(3));
    const paper=window.KGameEra?.restPaper(model);if(paper)action(paper.label,paper.box,paper.open);
    const extra=model.actions.filter(a=>![0,1,3].includes(a));if(extra.length)action('其他歇脚选项',box(750,592,280,44),()=>hooks.options('歇脚',extra.map(a=>({label:({2:hooks.words?.().restClone||'复制附有分身的招式',4:'练力',5:'探寻旧物',6:hooks.words?.().restTraining||'照料',7:'舍去两张牌',8:'添灯'})[a]||'继续',run:()=>hooks.commit(a)}))));
  }
  // Goods stand on the wall shelf three at a time: relics on one page, medicine on the next.
  const GOODS_PER_PAGE=3;
  function stock(){
    const per=window.KGAME_MOBILE?3:5,known=hooks.stock()||{};
    const all=model.phase==='FakeMerchant'?[]:model.shop.cards.map((c,i)=>({...((c||known.cards?.[i])?card(c||known.cards[i],i):{name:'已售出',referenceEmpty:true}),price:model.shop.prices[i],action:i,sold:!c}));
    const shelf=(group,ids,prior,offset)=>ids.map((id,i)=>({...((id||prior?.[i])?good(group,id||prior[i],offset+i,model.phase==='FakeMerchant'?model.fakeMerchant.price:model.shop.prices[offset+i]):{name:'已售出',referenceEmpty:true,action:offset+i,group}),sold:!id}));
    const goods=model.phase==='FakeMerchant'?shelf('relics',model.fakeMerchant.stock,known.relics,0):[...shelf('relics',model.shop.relics,known.relics,7),...shelf('potions',model.shop.potions,known.potions,10)];
    const goodsPages=Math.max(1,Math.ceil(goods.length/GOODS_PER_PAGE));
    const pages=Math.max(1,Math.ceil(all.length/per));page=Math.min(page,pages-1);goodsPage=Math.min(goodsPage,goodsPages-1);
     const noMedicine=(model.relics||[]).map(r=>hooks.item('relics',r.defId)).find(d=>d?.key==='SOZU');
    for(const o of [...all,...goods])if(o){o.referenceCanPurchase=model.actions.includes(o.action);if(o.group==='potions'&&!o.referenceCanPurchase&&noMedicine)o.referenceBlockReason='身带'+noMedicine.name+'，收不得药。';else if(o.group==='potions'&&!o.referenceCanPurchase&&model.potions.every(Boolean))o.referenceBlockReason='药囊已满，先丢弃一瓶再购买。';}
    Object.assign(state.shop,{cardOffers:all.slice(page*per,(page+1)*per),relicOffers:goods.slice(goodsPage*GOODS_PER_PAGE,(goodsPage+1)*GOODS_PER_PAGE),browsePage:0,referenceBrowse:all.length>per?{page,pages,count:all.length}:null,referenceNoCards:!all.length,referenceNoRemoval:model.phase==='FakeMerchant'});return {pages,goodsPages};
  }
  function shopControls(){
    const r=state.shop,L=S.getLayout(),counts=r.mode==='remove'?null:stock();
    if(r.mode==='remove'){
      if(Number.isInteger(r.removeSelectedIndex)){hit('再想想',L.removeCancel,()=>change(()=>r.removeSelectedIndex=null));hit('确认撤去',L.removeConfirm,()=>model.phase==='TransformSelect'?hooks.commit(r.removeSelectedIndex):hooks.remove(r.removeSelectedIndex),model.gold<r.removeCost);}
      else{S.getRemoveBoxes(r.deckEntries,L,r.removePage).forEach(b=>hit(r.deckEntries[b.index].name,b,()=>change(()=>r.removeSelectedIndex=b.index),false,'remove-'+b.index));const size=S.getRemovePageSize();hit('前一叠',L.removePrev,()=>change(()=>r.removePage--),!r.removePage);hit('后一叠',L.removeNext,()=>change(()=>r.removePage++),(r.removePage+1)*size>=r.deckEntries.length);}
      hit('收起行囊',L.backButton,()=>change(()=>r.mode='browse'),model.phase==='TransformSelect');sync();return;
    }
    if(counts.goodsPages>1){
      const pager=G.render.journeyRedesign.shopGoodsLayout(state)?.pager||box(950,322,270,50);
      const label='旧物 · 药囊 '+(goodsPage+1)+' / '+counts.goodsPages;
      extras.push(ctx=>{
        const shade=G.render.placeMotion?.shopPose(state)?.shade??(r.purchaseSelection?1:0);
 
        ctx.save();ctx.globalAlpha*=1-shade;M.action(ctx,pager,label);ctx.restore();
      });
      if(!r.purchaseSelection)hit(label,pager,()=>change(()=>goodsPage=(goodsPage+1)%counts.goodsPages));
    }
    if(r.purchaseSelection){const q=r.purchaseSelection,o=(q.type==='card'?r.cardOffers:r.relicOffers)[q.index];hit('再想想',L.removeCancel,()=>change(()=>r.purchaseSelection=null));hit('确认成交',L.removeConfirm,()=>hooks.commit(o.action),!model.actions.includes(o.action));return;}
    S.getCardBoxes(L).forEach((b,i)=>{const o=r.cardOffers[i];if(o&&!b.hidden)hit(o.name+' · '+o.price,b,()=>change(()=>r.purchaseSelection={type:'card',index:i}),o.sold,'shop-'+o.action,held=>hooks.details(o,b,held));});
    (G.render.journeyRedesign.shopGoodsLayout(state)?.boxes||S.getRelicBoxes(L)).forEach((b,i)=>{const o=r.relicOffers[i];if(o)hit(o.name+' · '+o.price,b,()=>change(()=>r.purchaseSelection={type:'relic',index:i}),o.sold,'shop-'+o.action,held=>hooks.details(o,b,held));});
    if(!r.referenceNoRemoval)hit('撤去旧招',L.removeButton,()=>change(()=>{r.mode='remove';r.removeSelectedIndex=null;}),!model.actions.includes(13));hit('出门',L.leaveButton,()=>hooks.commit(model.phase==='FakeMerchant'?7:14));
    if(!r.referenceNoCards&&(counts.pages>1||window.KGAME_MOBILE)){hit('前一叠',L.browsePrev,()=>change(()=>page--),page===0);hit('后一叠',L.browseNext,()=>change(()=>page++),page+1>=counts.pages);}

    if(model.phase==='FakeMerchant'&&model.actions.includes(6))action('使用药囊中的污水',box(950,500,270,56),()=>hooks.commit(6));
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
    const choose=(o,i)=>change(()=>{r.reviewSelectedIndex=i;r.referenceConfirmLabel=o.confirmLabel||r.referenceBaseConfirmLabel;});
    // The selection is still recorded first so the settling motion knows which item was taken.
    r.options.forEach((o,i)=>hit(o.name,choiceBox(i),()=>{if(r.referenceGroup)return hooks.details(o,choiceBox(i));choose(o,i);if(r.referenceDirect)eventData.pick(o);},!o.enabled,'choice-'+o.action,held=>hooks.details(o,choiceBox(i),held)));
    if(!r.referenceDirect&&!(r.referenceContact&&r.referenceUpgrade))hit(r.referenceConfirmLabel,r.referenceAncient?G.render.referencePolish.confirm:R.boxes.confirm,()=>eventData.pick(r.options[r.reviewSelectedIndex]),r.referenceGroup?!model.actions.includes(2):r.reviewSelectedIndex==null);
    if(eventData.skip)hit(r.referenceSkipLabel,G.scenes.reward.getLayout(r.options.length).skip,eventData.skip);
    if(!r.referenceContact)hit('翻看行囊',R.boxes.deck,openBook);
    if(eventData.pages>1){const d=M.rewardDrop?.('body',r)||0;action('前一叠',box(444,610+d,170,48),()=>eventData.turn(-1),page===0);action('后一叠',box(650,610+d,170,48),()=>eventData.turn(1),page+1>=eventData.pages);}
    eventData.extras?.forEach((e,i)=>action(e.label,box(444+i*240,r.referenceSpoilsOverview?668:658,224,42),e.run));
  }
  function eventControls(){
    const e=state.event,L=G.render.journeyStory.eventLayout(e.choices.length,e.referenceChoiceTop!=null?e.choices:null,e.referenceChoiceTop,e.referencePaged);
    e.choices.forEach((choice,i)=>hit(choice.label,L.choiceBoxes[i],()=>{
      const run=eventData.currentOptions[i].run;if(choice.detail.length>50)hooks.options(choice.label,[{label:'确认选择',run}],choice.detail);else run();
    },false,'event-'+eventData.currentOptions[i].action));
    // Page turns are written on the paper (render/journey-story.js paperPager); the old buttons remain as the fallback.
    if(eventData.pages>1&&L.pager){extras.push(ctx=>G.render.journeyStory.paperPager(ctx,L.pager,page,eventData.pages));hit('前一页',L.pager.prev,()=>eventData.turn(-1),page===0);hit('后一页',L.pager.next,()=>eventData.turn(1),page+1>=eventData.pages);}
    else if(eventData.pages>1){action('前一页',box(48,524,144,52),()=>eventData.turn(-1),page===0);action('后一页',box(212,524,144,52),()=>eventData.turn(1),page+1>=eventData.pages);}
  }
  function activate(v,nextKind){enterFrom=state||previousPage;previousPage=null;entryPending=true;storyStage.hide(nextKind==='result');model=v;kind=nextKind;state=base(v,nextKind==='passage'?'map':nextKind);selected=null;document.querySelector('#entry-ui').hidden=true;document.querySelector('#surface').hidden=true;document.querySelector('#run-ledger').hidden=true;}
  async function prepareShop(v,ctx){
    const known=hooks.stock(),cards=v.shop.cards.slice(0,window.KGAME_MOBILE?3:5).map((offer,i)=>{
      const entry=offer||known?.cards[i];
      return entry?{...card(entry,i),sold:!offer}:null;
    });
    const goods=[...v.shop.relics.map((id,i)=>['relics',id||known?.relics[i]]),...v.shop.potions.map((id,i)=>['potions',id||known?.potions[i]])];
    const paths=[G.render.journeyRedesign.art.shop,...cards.map(offer=>offer?.artPath),
      ...goods.slice(0,GOODS_PER_PAGE).map(([group,id])=>id&&G.render.assets.getRelicPath(good(group,id,-1).id))];
    await Promise.allSettled([...new Set(paths.filter(Boolean))].map(path=>G.render.assets.getImageEntry(path).image.decode()));
    if(!KGameSceneHandoff.reduced())G.render.journeyRedesign.warmShopEntry(ctx,cards);
  }
  function show(v,receipt=''){
    // Shop stock survives later rooms in reference snapshots. Location, rather
    // than stale stock, determines whether a pending removal belongs here.
    const shopSelection=v.phase==='TransformSelect'&&v.choose.kind==='Remove'&&v.map.some(n=>n.x===v.position?.x&&n.y===v.position?.y&&n.type===4);
    if(!['Shop','FakeMerchant','Rest'].includes(v.phase)&&!(v.phase==='TransformSelect'&&(v.choose.rest||shopSelection)))return false;
    const previous=kind;activate(v,v.phase==='Rest'||v.choose.rest?'rest':'shop');
    if(kind==='rest'){
      state.rest={mode:v.phase==='TransformSelect'?'upgrade':'choice',referenceCommittedUpgrade:v.phase==='TransformSelect',healAmount:v.actions.includes(0)?v.restHeal:0,deckEntries:state.deckEntries.map(d=>({...d,canUpgrade:d.canUpgrade&&(v.phase==='TransformSelect'?v.actions.includes(d.index):v.actions.includes(1))})),reviewUpgradePage:0,reviewChoice:null,reviewUpgradeIndex:null};
      if(v.restResult)state.reviewReceipt={kind:'rest',title:receipt.includes('气血')?'伤口已裹好':receipt.includes('获得 ')?'再练一式':'破庙暂歇',cardName:receipt.split('\n').find(x=>x.startsWith('获得 '))?.slice(3),lines:receipt?receipt.split('\n').filter(Boolean):['气血 '+v.hp+' / '+v.maxHp],lockMs:0};
    }else if(kind==='shop'){
      if(lastShopKey!==hooks.stock()?.key){page=0;goodsPage=0;lastShopKey=hooks.stock()?.key;}state.shop={mode:v.phase==='TransformSelect'?'remove':'browse',referenceRemovalPaid:v.phase==='TransformSelect',cardOffers:[],relicOffers:[],deckEntries:state.deckEntries,removePage:0,removeSelectedIndex:null,removeCost:v.phase==='TransformSelect'?0:v.shop.prices[13]||0,purchaseSelection:null,note:receipt.replaceAll('\n',' · ')};
    }else return false;
    buildControls();return true;
  }
  function choices(v,{title,lead='',cards,goods,pick,skip,skipLabel='跳过',confirm='带走此式',extra=[],group=false,compareUpgrade=false,ancient=false,contact=false,choiceLabel,selectionHint,overview=false,battleDraft=false,direct=false}){
    activate(v,'reward');page=0;const all=cards?cards.map((c,i)=>({...card(c,i),referenceUpgrade:compareUpgrade?upgrade(c):null,action:c.referenceAction??i,enabled:group||v.actions.includes(c.referenceAction??i)})):goods;
    // Direct choices take effect on the press itself, like spoils and card drafts in the reference game.
    direct=direct&&!group&&!compareUpgrade&&!ancient;
    // One instruction per page: the row above the choices says how to choose; a title that already
    // says it (选择…的招式) leaves the row empty. Touch adds the long-press reading here instead of a second line
    // over the art. Nothing is repeated under the choices until one is picked (已选 · …).
    choiceLabel??=group?'整组三式':direct?(cards?'点牌即收':'点选即收'):/^选择/.test(title)?'':cards?'点选一张':'点选一件';
    if(window.KGAME_MOBILE)choiceLabel=choiceLabel?choiceLabel+'，长按细读':'长按牌面细读';
    selectionHint??='';
    const set=()=>{state.reward={mode:cards?'card':'relic',referenceDirect:direct,referenceDecisionDraft:battleDraft,referenceExtras:extra.map(item=>item.label),referenceStablePlacement:battleDraft||!!window.KGameRules?.modern(v.rules)&&!cards,referenceAncient:ancient,referenceContact:contact,referenceUpgrade:compareUpgrade,options:all.slice(page*4,page*4+4),goldAward:0,reviewSelectedIndex:null,referenceHeading:title,referenceLead:lead,referenceProseOverlay:true,referenceSpoilsOverview:overview,referenceBaseConfirmLabel:confirm,referenceChoiceLabel:choiceLabel,referenceSelectionHint:selectionHint,referenceConfirmLabel:confirm,referenceSkipLabel:skipLabel,referenceHideSkip:!skip,referenceGroup:group,referenceGroupSelected:group&&v.bundle.selected>=0};eventData={pick,skip,pages:Math.ceil(all.length/4),turn:delta=>{page+=delta;set();},extras:extra};buildControls();};set();return true;
  }
  function event(v,{title,body,options,eventId,context,art}){
    activate(v,'event');page=0;if(storyStage.event(v,{title,body,options,eventId,context,art})){state.event={eventId,title,body,mode:'choice',choices:options.map(o=>({label:o.label,detail:o.detail}))};buildControls();return;}
    // The page size follows the measured option heights (render/journey-story.js eventPlan).
    const plan=G.render.journeyStory.eventPlan?.(options.map(o=>({detail:o.detail||''}))),per=plan?plan.per:options.some(o=>o.detail?.length>35)?2:3;
    const set=()=>{const currentOptions=options.slice(page*per,page*per+per);state.event={eventId:eventId||'reference-'+v.eventInfo.key,actNumber:state.map.actNumber,actTitle:'第 '+v.act+' 程',title,body,referenceBodyOverlay:true,referenceChoiceTop:plan?plan.top:null,referencePaged:Math.ceil(options.length/per)>1,mode:'choice',choices:currentOptions.map(o=>({label:o.label,detail:o.detail||''}))};eventData={currentOptions,pages:Math.ceil(options.length/per),turn:delta=>{page+=delta;set();}};buildControls();};set();
  }
  function receipt(v,lines){const former=(state||previousPage)?.reward,fromDraft=former?.referenceDecisionDraft;activate(v,'reward');state.reward={options:[],referenceDraftReceipt:!!fromDraft,referenceDraftLead:fromDraft?former.referenceLead:null};state.reviewReceipt={kind:'reward',title:lines.includes('本次未收新招')?'收招上路':'清点行囊',cardName:lines.find(x=>x.startsWith('获得 '))?.slice(3),lines:lines.length?lines:['气血 '+v.hp+' / '+v.maxHp,'铜钱 '+v.gold+' · 招式 '+v.deck.length+' 张'],lockMs:0};buildControls();}
  function result(v,{next,...data}){activate(v,'result');state.scene='event';state.referenceResult={...data,act:v.act};eventData={next};if(!storyStage.result(v,{...data,next}))storyStage.hide();buildControls();}
  function mapControls(){
    const m=state.map,scale=Math.min(window.innerWidth/1280,window.innerHeight/720);
    const touch=window.KGAME_MOBILE?Math.ceil(44/scale)+2:0;
    // A second press on the already previewed, reachable node travels there; the confirm button stays.
    m.nodes.forEach(n=>{const w=Math.max(62,touch);hit(n.referenceLabel+' · 第 '+n.tier+' 站'+(n.referenceSpoilsMark?' · 暗图藏银':''),box(n.x-w/2,n.y-25,w,Math.max(76,touch)),()=>{if(m.previewNodeId===n.id&&m.reachableNodeIds.includes(n.id))hooks.commit(n.action);else change(()=>m.previewNodeId=n.id);},false,'route-'+n.id);});
    const n=m.nodes.find(n=>n.id===m.previewNodeId);if(n&&m.reachableNodeIds.includes(n.id)){const b=G.scenes.map.getPreviewConfirmBox(),h=Math.max(b.height,touch);hit('前往此处',{...b,y:b.y+b.height-h,height:h},()=>hooks.commit(n.action),false,'route-confirm');}
    const nav=(label,name,x,fn,disabled)=>{const b=box(x,650,84,52),h=Math.max(b.height,touch);extras.push(ctx=>M.action(ctx,b,label,{enabled:!disabled}));hit(name,{...b,y:Math.min(720-h,b.y+(b.height-h)/2),height:h},fn,disabled);};
    nav('前段','前一段',40,()=>eventData.turn(-1),page===0);
    nav('归位','回到当前位置',136,()=>eventData.turn(eventData.currentPage-page),page===eventData.currentPage);
    nav('后段','后一段',232,()=>eventData.turn(1),page+1>=eventData.pages);
    extras.push(ctx=>M.ink(ctx,'第 '+page*G.render.referenceAtlas.stride+' — '+Math.min(eventData.maxRow,(page+1)*G.render.referenceAtlas.stride)+' 站',804,700,20,'#594a35','center'));
  }
  function map(v,{lead,firstFight=null,visited=[],pursuit=null,order=null}){
    activate(v,'map');const types={1:['street','交锋'],2:['elite','强敌'],3:['rest','破庙'],4:['shop','黑市'],5:['event','藏物'],6:['gate','关底'],7:['event','奇遇'],8:['event','会面']};
    const atlas=G.render.referenceAtlas,stride=atlas.stride,positions=atlas.positions(v.map,v.act);
    const routes=v.routes.filter(r=>r.x!=null&&v.actions.includes(r.action)),maxRow=Math.max(...v.map.map(n=>n.y)),pages=Math.max(1,Math.ceil(maxRow/stride));const currentPage=Math.min(pages-1,Math.floor(Math.max(0,(routes[0]?.y??v.position.y)-1)/stride));page=currentPage;
    const descriptions={1:firstFight,5:'领取途中藏物。',8:'查看本程会面与选择。',...(pursuit?{2:pursuit}:{})};
    const set=()=>{const nodes=atlas.page(v.map,v.act,page,positions).map(n=>({id:n.x+':'+n.y,x:n.screenX,y:n.screenY,tier:n.y,type:types[n.type]?.[0]||'event',referenceLabel:types[n.type]?.[1]||'奇遇',referenceDescription:descriptions[n.type],referencePursuit:!!pursuit&&n.type===2,referenceSpoilsMark:n.spoilsMark===true,nextIds:n.edges.map(e=>e.x+':'+e.y),action:routes.find(r=>r.x===n.x&&r.y===n.y)?.action}));state.map={...state.map,nodes,actTitle:'第 '+v.act+' 程',referenceGoal:lead,referenceOrder:order,referenceProseOverlay:true,referenceProgress:'本程 '+v.position.y+' / '+maxRow+' 站',referenceStatus:'',reachableNodeIds:routes.map(n=>n.x+':'+n.y),visitedNodeIds:visited,currentNodeId:v.position.x+':'+v.position.y,previewNodeId:null,completed:false};eventData={maxRow,pages,currentPage,turn:delta=>{page=Math.max(0,Math.min(pages-1,page+delta));set();}};buildControls();};set();
  }
  function passage(v,{title,body,button='继续',next,art,id,era}){activate(v,'passage');state.referencePassage={act:v.act,title,body,button,readingShade:!art&&v.act===2,art:art||(v.act===2?G.render.journeyArt.places['act2-street'].path:G.render.journeyStory.paths.arrival),era:era||null};state.mission={storyRevision:v.continuity?v.revision+':'+title:v.revision};eventData={next};storyStage.passage(v,{title,body,button,next,art:state.referencePassage.art,id,date:era?.date?era.date+'　'+era.place:''});buildControls();}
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
    const contact=kind==='reward'&&state.reward.referenceAncient&&state.reward.referenceContact;
    const choiceOpacity=contact?(window.KGameClosingMotion?.contactAlpha('choices')??1):1;
    if(proseOverlay)proseOverlay.style.opacity=motion.proseOpacity()*(chapter?.alpha('mapNotes')??1)*(G.render.rewardDraftMotion?.prose(!!state.reward?.referenceDraftReceipt)??1)*(kind==='reward'?KGameSceneHandoff.spoilsFade(75,160):1)*(departing??1)*choiceOpacity;
    if(contact)for(const effect of layer.getElementsByClassName('ancient-effect'))effect.style.opacity=choiceOpacity;
    if(state.reviewPanel)G.render.journeyBook.renderDeck(ctx,state);else if(kind==='rest')R.renderRest(state,ctx);else if(kind==='shop')G.scenes.shop.render(state,ctx);else if(kind==='reward')renderReward(ctx);else if(kind==='result')G.render.referencePolish.result(state,ctx);else if(kind==='event')G.render.journeyStory.renderEvent(state,ctx);else if(kind==='map')G.scenes.map.render(state,ctx);else if(kind==='passage')G.render.journeyOpening.renderPassage(state,ctx);
    if(extras.length&&departing!==0){
      ctx.save();
      if(departing!==undefined)ctx.globalAlpha*=departing;
      if(chapter)ctx.globalAlpha*=chapter.alpha('mapPaging');
      if(state.reward?.referenceDecisionDraft)ctx.globalAlpha*=G.render.rewardDraftMotion?.controlsOpacity()??1;
      extras.forEach(draw=>draw(ctx));
      ctx.restore();
    }
    motion.render(ctx,state,departing);motion.capture();return true;
  }
  function hide(previous,keepEvent=false){if(previous||state)previousPage=previous||state;entryPending=false;enterFrom=null;storyStage.hide(keepEvent);kind='';state=null;layer.hidden=true;layer.replaceChildren();proseOverlay=null;controls=[];}
  function cancel(){if(storyStage.cancel())return true;if(!kind)return false;if(state.reviewPanel){closeBook();return true;}if(state.reward?.referenceUpgrade&&Number.isInteger(state.reward.reviewSelectedIndex)){change(()=>state.reward.reviewSelectedIndex=null);return true;}if(state.shop?.purchaseSelection||Number.isInteger(state.shop?.removeSelectedIndex)){change(()=>{state.shop.purchaseSelection=null;state.shop.removeSelectedIndex=null;});return true;}if(state.shop?.mode==='remove'&&model.phase==='Shop'){change(()=>state.shop.mode='browse');return true;}if(state.rest?.reviewChoice||Number.isInteger(state.rest?.reviewUpgradeIndex)){change(()=>{state.rest.reviewChoice=null;state.rest.reviewUpgradeIndex=null;});return true;}return false;}
  return {show,choices,event,result,map,passage,receipt,good,describeCard:card,prepareShop,render,hide,cancel,lookup:name=>registry.get(name),get state(){return state;},get active(){return !!kind;},click:p=>{const c=controls.find(c=>!c.disabled&&p.x>=c.b.x&&p.x<=c.b.x+c.b.width&&p.y>=c.b.y&&p.y<=c.b.y+c.b.height);if(c&&!hooks.busy()&&(!draftLock()||c.fn===openBook))c.fn();},get controls(){if(storyStage.active)return storyStage.controls();return controls.map(({label,b,disabled,id})=>({label,...b,disabled,id}));}};
};
