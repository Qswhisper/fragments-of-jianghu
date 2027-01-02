/* Independent reference run. Only presentation helpers are shared with the shipped game. */
(() => {
  'use strict';
  if(KGameHost.storageBlocked){KGameHost.storageUnavailable();return;}
  const PRODUCT_VERSION='2.2.0';
  window.KGAME_MOBILE=matchMedia('(pointer:coarse)').matches;
  // The current rules live in rules-version.js. A new journey starts on RULES; a check of
  // a journey's own rules asks modern() (r8 or later), so an r8 save keeps its look after the rules move on.
  const RULES=KGameRules.current,R7=KGameRules.id(7),LEGACY='sts2-0.107.1-a0-r1',isWuxia=(v=view)=>KGameRules.wuxia(v?.rules||RULES),modern=KGameRules.modern,knownRules=rules=>rules===LEGACY||KGameRules.wuxia(rules);
  const currentRules=()=>view?.rules||RULES;
  const SAMPLE=!window.KGAME_PRODUCT_MODE&&['fire','handoff','pursuit','dossier','delivered','delivered-silent','regent-stars','regent-forge','regent-generate','defect-queue','defect-cycle','defect-status'].includes(new URLSearchParams(location.search).get('sample'))?new URLSearchParams(location.search).get('sample'):null;
  const SAMPLE_CHARACTER=SAMPLE?.startsWith('defect-')?'defect':SAMPLE?.startsWith('regent-')?'regent':SAMPLE==='delivered-silent'?'silent':'ironclad',SAMPLE_RULES=SAMPLE?.startsWith('defect-')?KGameRules.id(8):SAMPLE?.startsWith('regent-')?R7:KGameRules.id(6);
  const practiceQuery=new URLSearchParams(location.search).get('practice'),PRACTICE=!!window.KGAME_PRODUCT_MODE&&['1','regent','prepared','causality'].includes(practiceQuery),COURSE=practiceQuery==='1'?'basic':practiceQuery;
  window.KGAME_SIGHTS_OFF=!!SAMPLE||PRACTICE; // scene samples and practice courses never add to the 见闻录
  const entryParams=new URLSearchParams(location.search),styleCourses={regent:'regent',defect:'prepared'},seedValid=s=>typeof s==='string'&&/^[A-Za-z0-9]{1,20}$/.test(s);
  const practiceOrigin=PRACTICE&&entryParams.get('from')==='styles'&&['regent','prepared'].includes(COURSE)&&seedValid(entryParams.get('seed'))?{character:COURSE==='regent'?'regent':'defect',seed:entryParams.get('seed')}:null;
  const NORMAL_SAVE=window.KGAME_STORAGE_NAMESPACE,SAVE=NORMAL_SAVE+(PRACTICE?'-practice'+(COURSE==='basic'?'':'-'+COURSE):''), canvas=document.querySelector('#game-canvas'),ctx=canvas.getContext('2d',{alpha:false});
  const surface=document.querySelector('#surface'),reader=document.querySelector('#reader'),readerBody=document.querySelector('#reader-body');
  const reportDialog=document.querySelector('#journey-dialog'),busyStatus=document.querySelector('#busy');
  document.querySelector('#close-dialog').onclick=()=>reportDialog.close();
  let reportReveal=null;
  reportDialog.addEventListener('close',()=>{reportReveal?.cancel();reportReveal=null;canvas.focus({preventScroll:true});});
  for(const type of ['pointerdown','keydown'])reportDialog.addEventListener(type,()=>reportReveal?.finish(),{capture:true});
  let continuityCopy={},initialContinuity=null,storyReads=[];
  const hasContinuity=(v=view)=>v?.continuity?.schema===1,C=KGameContinuity;
  let view=null,catalog=null,copy={},legacyCopy={},wuxiaCopy={},regentCopy={},defectCopy={},revision7Copy={},currentCopy={},readingCopy={},contentArt={},contentCopy={},wuxiaArt={},state=null,busy=false,selected=-1,potion=-1,pointer={x:0,y:0,isDown:false,type:'mouse'},down=null,lastFrame=0,hoverTimer=0,hoverId=null,hoverElapsed=0;
  const saveObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const saveInt=v=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647;
  const ascensionCharacters=['ironclad','silent','regent','defect'];
  const validAscension=v=>Number.isInteger(v)&&v>=0&&v<=10;
  let ascensionProgress=null;
 

  const chosenAscension={};let ascensionRaise=null;
  function readAscensionProgress(){
    if(ascensionProgress)return ascensionProgress;
    ascensionProgress=Object.fromEntries(ascensionCharacters.map(c=>[c,0]));
    try{const data=JSON.parse(localStorage.getItem(NORMAL_SAVE+'-ascension')||'null');if(data?.schema===1)for(const c of ascensionCharacters)if(validAscension(data.levels?.[c]))ascensionProgress[c]=data.levels[c];}catch{}
    return ascensionProgress;
  }
  function getUnlockedAscension(character){
    if(!ascensionCharacters.includes(character))throw Error('未知流派');
    return readAscensionProgress()[character];
  }
  // Debug-only setter; failure keeps this session usable and returns false.
  function setUnlockedAscension(character,level){
    if(!ascensionCharacters.includes(character)||!validAscension(level))throw Error('进阶档必须是 0 至 10 的整数');
    const levels=readAscensionProgress();levels[character]=level;
    try{localStorage.setItem(NORMAL_SAVE+'-ascension',JSON.stringify({schema:1,levels}));return true;}catch{return false;}
  }
  function rememberAscensionWin(v){
    if(PRACTICE||SAMPLE||v?.phase!=='Complete'||!v.won||!ascensionCharacters.includes(v.character))return;
    const level=v.ascension??0;
    if(!validAscension(level))return;
    // Unlike the debug setter, publish the new level only after acknowledgement.
    // Merge the durable values afresh. A retry must not lower a later unlock.
    const key=NORMAL_SAVE+'-ascension',raw=localStorage.getItem(key);
    let prior;
    try{prior=JSON.parse(raw||'null');}catch{}
    const levels=Object.fromEntries(ascensionCharacters.map(c=>[
      c,prior?.schema===1&&validAscension(prior.levels?.[c])?prior.levels[c]:0
    ]));
    const next=Math.min(10,level+1);
    if(levels[v.character]<next){
      levels[v.character]=next;
      localStorage.setItem(key,JSON.stringify({schema:1,levels}));
      ascensionRaise={character:v.character,seed:v.seed,level:next};
      delete chosenAscension[v.character];
    }
    ascensionProgress=levels;
  }
  const saveArray=(v,test)=>Array.isArray(v)&&v.every(test);
  const saveOptional=(v,key,test)=>v[key]==null||test(v[key]);
  const saveAct=v=>Number.isInteger(v)&&v>=1&&v<=3;
  const saveCard=v=>saveObject(v)&&saveInt(v.id)&&typeof v.key==='string';
  // The web serializer also accepts older PascalCase fields. Check those
  // aliases too so an invalid value cannot bypass the lower-case checks.
  function carryFields(value,names){
    if(!saveObject(value))return null;
    const fields={};
    for(const key of Object.keys(value)){
      const name=names.find(n=>n.toLowerCase()===key.toLowerCase());
      if(!name)continue;
      if(Object.hasOwn(fields,name))return null;
      fields[name]=value[key];
    }
    return fields;
  }
  const battleKeys=['generation','floor','encounter','lastCard','turns','act','hp','preparation','memory','won','disrupted','station'];
  const carryKeys=['attempt','retryAct','generation','defeats','lastCard','caseClosed','memory','history'];
  // JSON.parse allows escaped lone surrogates. The engine cannot read them
  // as strings. Unicode mode treats a valid pair as one code point.
  const carryText=value=>typeof value==='string'&&!/[\uD800-\uDFFF]/u.test(value);
  function saveBattle(value){
    const v=carryFields(value,battleKeys);
    return !!v&&['generation','floor','encounter','lastCard','turns'].every(k=>saveInt(v[k]))&&saveAct(v.act)&&
      Number.isInteger(v.hp)&&v.hp>=-2147483648&&v.hp<=2147483647&&['preparation','memory'].every(k=>carryText(v[k]))&&
      ['won','disrupted'].every(k=>typeof v[k]==='boolean')&&
      saveOptional(v,'station',x=>saveInt(x)&&x<=17&&x<v.floor);
  }
  function saveCarry(v){
    v=carryFields(v,carryKeys);
    return !!v&&['attempt','retryAct','generation','defeats','lastCard'].every(k=>v[k]===undefined||saveInt(v[k]))&&
      (v.caseClosed===undefined||typeof v.caseClosed==='boolean')&&(v.memory===undefined||carryText(v.memory))&&saveOptional(v,'history',h=>saveArray(h,saveBattle));
  }
  // Preserve extension data in the receipt. The engine only needs these
  // validated fields, not arbitrary nested metadata from an older client.
  function engineCarry(value){
    if(value==null)return null;
    const result=carryFields(value,carryKeys);
    if(!result)throw Error('上回旧事无法读取。');
    if(Array.isArray(result.history))result.history=result.history.map(b=>carryFields(b,battleKeys));
    return result;
  }
  function compatibleSave(s){
    if(!saveObject(s)||s.schema!==1||!knownRules(s.rules)||!['ironclad','silent','regent','defect'].includes(s.character)||typeof s.seed!=='string'||!/^[A-Za-z0-9]{1,20}$/.test(s.seed)||s.sample)return false;
    if(s.character==='regent'&&!KGameRules.atLeast(s.rules,7)||s.character==='defect'&&!modern(s.rules))return false;
    if(s.ascension!==undefined&&!validAscension(s.ascension))return false;
    if(KGameJourneyLimit.exceeded(s)||!saveArray(s.actions,m=>saveObject(m)&&saveInt(m.action)&&(m.target===undefined||Number.isInteger(m.target)&&m.target>=-1&&m.target<=2147483647)))return false;
    // Presentation metadata is restored alongside the replay. Reject damaged
    // containers before import can overwrite a good save or strand its map UI.
    return saveOptional(s,'seenActs',v=>saveArray(v,saveAct))&&
      saveOptional(s,'routeVisits',v=>saveArray(v,p=>saveObject(p)&&saveAct(p.act)&&saveInt(p.x)&&saveInt(p.y)))&&
      saveOptional(s,'storyReads',v=>saveArray(v,n=>Number.isInteger(n)&&n>=1&&n<=5))&&
      saveOptional(s,'receipt',v=>typeof v==='string')&&
      saveOptional(s,'nemesis',v=>saveObject(v)&&(v.id==null||typeof v.id==='string')&&saveArray(v.encounters,e=>saveObject(e)&&saveAct(e.act)&&saveInt(e.floor)&&typeof e.result==='string'&&(e.actor===undefined||saveInt(e.actor))))&&
      saveOptional(s,'shopStock',v=>saveObject(v)&&typeof v.key==='string'&&saveArray(v.cards,c=>c===null||saveCard(c))&&['relics','potions'].every(k=>saveArray(v[k],n=>n===null||saveInt(n))))&&
      saveOptional(s,'eventOrigin',v=>saveObject(v)&&typeof v.key==='string'&&saveAct(v.act)&&saveInt(v.floor)&&(v.option==null||typeof v.option==='string')&&saveOptional(v,'story',x=>typeof x==='string')&&saveObject(v.before)&&['hp','maxHp','gold'].every(k=>Number.isFinite(v.before[k]))&&saveArray(v.before.deck,saveCard)&&saveArray(v.before.relics,r=>saveObject(r)&&saveInt(r.defId)&&Number.isInteger(r.counter))&&saveArray(v.before.potions,saveInt))&&
      saveOptional(s,'initialContinuity',saveCarry);
  }
  const journal=KGameJourneyStore({
    key:SAVE,accept:s=>!window.KGAME_PRODUCT_MODE||PRACTICE||compatibleSave(s),
    acceptCarry:saveCarry,unlock:rememberAscensionWin,
    review:window.KGAME_PRODUCT_MODE&&!SAMPLE&&!PRACTICE?s=>replaySave(s,'read-delivery'):null
  });
  let saved=journal.current,savedEnded=false,saveNotice=journal.notice||window.KGAME_STORAGE_NOTICE||'';
  let log=[],actions=[],lastReceipt='',eventOrigin=null,lastEvent=null,cardSerial=0,shopStock=null,seenActs=[],routeVisits=[],nemesis={id:null,encounters:[]};
  let entryMode='menu',chosenStyle='ironclad',runSeed='',readerParent=null,readerOpeningHold=false,readerOpeningClick=null;
  if(journal.unreadable){KGameHost.storageUnavailable();return;}
  const soundSettings={volume:.65,musicVolume:1,sfxVolume:1,ambienceVolume:1};
  try{
    let stored;
    try{stored=JSON.parse(localStorage.getItem(SAVE+'-sound')||'null');}catch{}
    if(stored&&typeof stored==='object'&&!Array.isArray(stored)){
      for(const key of Object.keys(soundSettings))if(Number.isFinite(stored[key]))soundSettings[key]=Math.max(0,Math.min(1,stored[key]));
      // Legacy rooms were scaled by both sliders. Preserve the old effective
      // level, even zero. Persist the split only when the player edits a level.
      if(!(stored.mixVersion>=2))soundSettings.ambienceVolume*=soundSettings.sfxVolume;
    }else if(localStorage.getItem(SAVE+'-audio')==='off')soundSettings.volume=0;
  }catch{}
  const applySound=()=>G.audio.applySettings(soundSettings);
  const journeyScore={alternateTrack:'journey-2'};
  const nemesisScores=['nemesis','nemesis-3','nemesis-2'];
  const ordinaryScoreKey='kgame-combat-music-v1:'+location.pathname;
  let ordinaryScore=null;
  try{
    const savedScore=JSON.parse(localStorage.getItem(ordinaryScoreKey)||'null');
    if(typeof savedScore?.entry==='string'&&['combat','combat-2'].includes(savedScore.track))ordinaryScore=savedScore;
  }catch{}
  function syncEntrySound(reading=false){
    applySound();
    const ambience=reading?'archive':entryMode==='styles'?'shelter':'street';
    G.audio.syncState(null,{scene:'title',ambience:window.KGAME_PRODUCT_MODE?ambience:null},{rebase:true,score:window.KGAME_PRODUCT_MODE?journeyScore:null});
    if(window.KGAME_PRODUCT_MODE&&entryMode==='menu'&&!reading){
      G.audio.startTitle();
      G.audio.preloadCues(['ui_confirm','ui_press','ui_return','card_inspect','ui_unfold','ui_leaf']);
    }
  }
  function syncRunSound(model,passage){
    const fight=model.combat;
    const nodeType=fight?.isElite?'nemesis':fight?.isBoss?'gate':'street';
    let scene=({Combat:'combat',Map:'map',Shop:'shop',Rest:'rest'})[model.phase]||'reward',score=null;
    if(window.KGAME_PRODUCT_MODE){
      // Use the visible chapter reading, even when the rules have advanced behind it.
      if(passage)scene=[2,3].includes(passage.id)?'rest':'map';
      if(!passage&&model.phase==='TransformSelect'&&model.choose.rest)scene='rest';
      if(scene==='combat'&&fight){
        const entry=[model.rules,model.character,model.seed,model.act,model.floor,model.position?.x,model.position?.y,fight.encounter].join(':');
        if(nodeType==='nemesis')score={entry,track:nemesisScores[model.act-1]||'nemesis'};
        else if(nodeType==='gate')score={entry};
        else{
          if(ordinaryScore?.entry!==entry){
            ordinaryScore={entry,track:ordinaryScore?.track==='combat'?'combat-2':'combat'};
            try{localStorage.setItem(ordinaryScoreKey,JSON.stringify(ordinaryScore));}catch{}
          }
          score=ordinaryScore;
        }
      }else score=scene==='rest'?{track:'interlude'}:journeyScore;
    }
    // Beds follow the room on screen, including a chapter shown over the next rules phase.
    const ambience=window.KGAME_PRODUCT_MODE?journeyAmbience(model,scene,passage):null;
    G.audio.syncState(null,{scene,ambience,combat:{nodeType}},{rebase:true,score});
  }
  function battleAmbience(act,gate,street){
    if(act===3)return 'port';
    if(act===2||gate)return 'scorched';
    if(street.endsWith('/market.webp'))return 'counter';
    if(street.endsWith('/lane.webp'))return 'lane';
    return 'avenue';
  }
  function journeyAmbience(model,scene,passage){
    const road=['road','postroad','landing'][model.act-1]||'road';
    if(passage)return passage.id===5?'archive':passage.id===2?'shelter':passage.id===3?'bank':road;
    if(G.render.journeyArt.openingFollowUp(model))return 'desk';
    if(scene==='rest')return 'temple';
    if(model.phase==='Ancient'&&model.act===1&&!model.ancient.proceed)return 'shelter';
    // Retain the physical location for loot, card selection and the return
    // from a card detail. The map has its own more distant soundscape.
    if(scene==='combat'||(['RelicReward','CardReward'].includes(model.phase)&&battleRewardRoom(model))){
      const gate=model.combat?.isBoss??model.map.some(n=>n.type===6&&n.x===model.position?.x&&n.y===model.position?.y);
      return battleAmbience(model.act,gate,model.act===1&&!gate?G.render.journeyArt.northStreet(model,routeVisits):null);
    }
    const atShop=model.phase==='TransformSelect'&&model.choose.kind==='Remove'&&
      model.map.some(n=>n.type===4&&n.x===model.position?.x&&n.y===model.position?.y);
    if(scene==='shop'||model.phase==='FakeMerchant'||atShop)return 'counter';
    if(model.phase==='Complete')return model.won?'archive':'shelter';
    if(model.phase==='Treasure')return 'desk';
    if(model.phase==='Event'){
      // Receipts use the same room as the event even when the host reports RESULT.
      const origin=isEventResult(model)?eventOrigin:null;
      const story=origin?.story||storyKey(model);
      if(story){
        const id=C.eventId(story);
        if(id==='act1_child_in_embers')return 'scorched';
        if(id==='act2_overturned_caravan')return 'mountain';
        if(id==='act1_teahouse_poison'||id==='echo_school_closed')return 'temple';
        if(id==='echo_transport_crossing')return 'bank';
        return 'archive';
      }
      const key=origin?.key||model.eventInfo?.key;
      const place=window.KGAME_EVENT_BACKDROPS?.events?.[key];
      const special={SLIPPERY_BRIDGE:'mountain',PUNCH_OFF:'counter',WATERLOGGED_SCRIPTORIUM:'archive',
        COLORFUL_PHILOSOPHERS:'archive',ROUND_TEA_PARTY:'temple',WELCOME_TO_WONGOS:'counter'};
      const rooms={cellar:'archive','canal-night':'crossing','river-reeds':'bank','old-forest':'forest',
        'ruined-temple':'temple','old-mansion':'archive','night-street':'shelter','mountain-road':'mountain',
        'burial-mounds':'forest','kiln-yard':'scorched'};
      return special[key]||rooms[place]||road;
    }
    return road;
  }
  // Called only after a successful step. Drawer previews, imports and re-renders
  // share the scene renderer and must never suggest that an item was acquired.
  // Classify the accepted action, not a change in stock. An event may break
  // or trade a bottle, and a refill can put the same item back in the slot.
  function committedPotionCue(before,next,action){
    if(action>=1000&&action<1100)return before.potions[action-1000]?'tuck':null;
    if(before.phase==='RelicReward'&&action>=4&&before.potions[action-4]&&!next.potions[action-4])return 'tuck';
    if(before.phase==='FakeMerchant'&&next.phase==='Combat'&&before.potions.some((id,i)=>
      id!==next.potions[i]&&potionDefs.get(id)?.entry==='FOUL_POTION'))return 'splash';
    if(before.combat?.selection)return null;
    const slot=action-(before.combat?before.combat.hand.length+1:2000);
    const id=before.potions[slot];
    if(!id)return null;
    const entry=potionDefs.get(id)?.entry;
    if(!before.combat)return before.phase==='Shop'&&entry==='FOUL_POTION'?'splash':'dose';
    switch(entry){
      case 'POTION_SHAPED_ROCK':return 'stone';
      case 'EXPLOSIVE_AMPOULE':case 'FIRE_POTION':case 'FOUL_POTION':
      case 'POISON_POTION':case 'POWDERED_DEMISE':case 'WEAK_POTION':case 'VULNERABLE_POTION':
      case 'POTION_OF_BINDING':case 'SHACKLING_POTION':case 'POTION_OF_DOOM':return 'splash';
      case 'BEETLE_JUICE':case 'BLESSING_OF_THE_FORGE':case 'FYSH_OIL':case 'SNECKO_OIL':return 'apply';
      case 'ENTROPIC_BREW':return 'vial';
      default:return 'dose';
    }
  }
  function journeyResult(before,next,action,atContact=false){
    if(!window.KGAME_PRODUCT_MODE)return;
    const result=G.audio.playJourneyResult;
    const cue=committedPotionCue(before,next,action);
    if(cue){result(cue);return;}
    if(before.phase==='Combat'||before.phase==='Map')return;
    // A black-market removal commits through an intermediate picker in the
    // host. The player already saw the picker. Only sound the finished cut.
    if(before.phase==='Shop'&&next.phase==='TransformSelect'&&next.choose.kind==='Remove')return;
    const received=next.relics.find(r=>!before.relics.some(old=>old.defId===r.defId));
    if(['Shop','FakeMerchant'].includes(before.phase)&&next.gold<before.gold){
      if(next.deck.length<before.deck.length)result('remove');
      else result('purchase');
    }else if(received)result('relic',referenceArt('relics',received.defId),atContact);
    else if(next.deck.length>before.deck.length)result(atContact?'tuck':'card');
    else if(next.deck.length<before.deck.length)result('remove');
    else if(next.deck.filter(c=>c.upgraded).length>before.deck.filter(c=>c.upgraded).length)result('upgrade');
    else if(next.potions.some(id=>id&&next.potions.filter(p=>p===id).length>before.potions.filter(p=>p===id).length))result('vial');
    else if(next.gold>before.gold)result('coins');
    else if(next.hp>before.hp)result('heal');
    else if(['CardReward','RelicReward'].includes(before.phase)&&next.phase===before.phase)G.audio.playUiCue('page');
    else if(next.phase==='Map'&&before.phase==='Ancient')G.audio.playUiCue('travel');
    else if(before.phase==='Event'&&!['Combat','CardReward','TransformSelect','BundleSelect'].includes(next.phase))G.audio.playUiCue('page');
  }
  function revealChoices(before,next,pickupAt){
    if(!window.KGAME_PRODUCT_MODE||before.phase==='Map'||before.phase==='Combat')return;
    if(before.phase==='Shop'&&next.phase==='TransformSelect'&&next.choose.kind==='Remove')return;
    if(['CardReward','TransformSelect','BundleSelect'].includes(next.phase)&&before.phase!==next.phase){
      // Keep the two attacks distinct even if reduced motion skips the fade.
      // Only the audio is scheduled. Controls never wait for a sound.
      if(G.render.journeyArt.openingFollowUp(next))
        G.audio.playUiCue('manual',pickupAt===null?0:Math.max(0,310-(performance.now()-pickupAt)));
      else G.audio.playUiCue('fan');
    }
  }
  document.querySelector('#entry-ui').addEventListener('pointerdown',()=>G.audio.handleUserGesture(),{capture:true});
  document.querySelector('#entry-ui').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key))G.audio.handleUserGesture();},{capture:true});
  const cardDefs=new Map(),relicDefs=new Map(),potionDefs=new Map();
  const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
  const add=(parent,...children)=>{children.forEach(c=>parent.append(c));return parent;};
  const button=(name,fn,parent,disabled=false,cls='')=>{const b=el('button',name,cls);b.type='button';b.disabled=disabled;b.onclick=e=>{G.audio.handleUserGesture();fn(e);};parent?.append(b);return b;};
  const notice=text=>{const n=document.querySelector('#notice');n.textContent=text;n.style.display='block';clearTimeout(n.timer);n.timer=setTimeout(()=>n.style.display='none',6500);};
  // The stop a 赃银暗图 marks pays the moment you arrive. 黑市 and 藏物 already list it on their own
  // page; a fight, a 破庙 or an encounter said nothing, so one line stands where 黑市 puts its receipt and fades by itself.
  let cacheNote=null;
  const clearCacheNote=()=>{clearTimeout(cacheNote?.timer);cacheNote?.remove();cacheNote=null;};
  const cacheGold=(before,next)=>before.phase==='Map'?
    before.map.find(n=>n.spoilsMark&&n.x===next.position?.x&&n.y===next.position?.y)?.spoilsGold:null;
  const showCacheNote=(before,next)=>{
    const maps=v=>v.deck.filter(c=>c.key==='SPOILS_MAP').length;
    // Some card rewards return straight to the road. Show the just-closed
    // receipt here too, without adding an acknowledgement or another move.
    let paid=next.phase==='Map'&&before.phase==='Event'&&before.eventInfo?.burdens&&burdenReceipt(before,next);
    if(next.phase==='Map'&&['RelicReward','CardReward','TransformSelect'].includes(before.phase)){
      const story=storyKey(before);
      if(story){
        const match=v=>(story.startsWith('echo:')?v.continuity?.echoes:v.continuity?.facts)?.find(e=>
          e.act===before.act&&e.floor===before.floor&&(e.key||'root:'+e.chain)===story);
        const record=match(next);
        if(match(before)?.receipt?.closed===false&&record?.receipt?.closed)paid=C.receiptText(record);
      }
    }
    let text;
    if(paid)text=[paid,next.gold>before.gold?'铜钱 +'+(next.gold-before.gold):''].filter(Boolean).join('　');
    else{
      if(before.phase!=='Map'||maps(next)>=maps(before))return;
      // The bank and a chest can pay at the same stop. Use only the marked gain.
      const coins=cacheGold(before,next);
      if(next.phase==='Shop')return; // the shop has a receipt in this exact area
      if(coins!=null)
        text=coins?'暗图所指不虚，起出 '+coins+' 铜钱。':'暗图已尽，藏银却一文未得。';
      else{
        if(!['Combat','Rest','Event'].includes(next.phase))return;
        text=next.gold>before.gold?'暗图所指不虚，起出六百铜钱。':'暗图已尽，藏银却一文未得。';
      }
    }
    clearCacheNote();
    const note=cacheNote=el('p',text,'cache-note'+(window.KGAME_MOBILE?' phone':'')+(paid?' receipt-note':next.phase==='Event'?' below-title':''));
    note.setAttribute('role','status');document.querySelector('#game-shell').append(note);
    note.timer=setTimeout(()=>{note.classList.add('gone');note.timer=setTimeout(()=>{if(cacheNote===note)clearCacheNote();},500);},5000);
  };
  const stationAt=(act,floor,entry,archive=false)=>KGameCausality.stationAt(view,act,floor,entry,archive);
  function journeyPlace(entry,archive=false,ordinal=false){
    const row=stationAt(entry.act,entry.floor,entry,archive);
    return '第 '+entry.act+' 程'+(row===null?'':' · '+(ordinal?'第 ':'')+row+' 站');
  }
  // The ledger body, 旧事 and support lines (causal-context.js) count stations the same way.
  window.KGameCausality?.useStation?.(stationAt);
  C.useReceipts((kind,id)=>kind==='enchantments'?enchantment(id):item(kind,id));
  // Engine and host errors stay in the console; the player reads a plain line instead.
  const plainError=(e,fallback)=>{const m=String(e?.message??e??'');console.warn('[KGame] 操作未完成：',m);if(/[㐀-鿿]/.test(m)&&!/[A-Za-z]{3,}/.test(m))return m;if(/Session expired|Stale action/i.test(m))return '这一步没有接上。回主菜单点「再续前路」，可从上一步接着走。';if(/Failed to fetch|NetworkError|Load failed/i.test(m))return '暂时连不上后台，请稍后再试。';return fallback;};
  function setBusy(value,label=''){
    busy=value;
    busyStatus.textContent=value?label:'';
    busyStatus.hidden=!value;
    document.querySelectorAll('.scene-sample-nav button').forEach(b=>b.disabled=value);
    if(!value&&pausePending)flushPause();
  }
  const api=(path,data)=>KGameHost.api(PRACTICE&&path==='step'?'practice-step':path,PRACTICE&&path==='step'?{...data,kind:'move'}:data);
  function regentCost(o){return '体力 '+o.cost+(o.referenceStarCost!=null?' · '+regentCopy.ui.starLabel+' '+(o.referenceStarX?'X（当前'+o.referenceStarCost+'）':o.referenceStarCost):'');}
  function symbols(text){return String(text).replace(/\[energy:(\d+)\]/g,(token,n,at,all)=>(/(?:[0-9点]|\{amount\})\s*$/.test(all.slice(0,at))?'':n)+'体力');}
  function item(kind,id){const def=(kind==='cards'?cardDefs:kind==='relics'?relicDefs:potionDefs).get(id)||{}, key=(isWuxia()?wuxiaArt[kind]?.[id]?.key:null)||def.entry||String(def.name||'').replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase(),item={...def,...(copy[kind]?.[key]||{}),key};for(const field of ['text','upgradeText'])if(item[field])item[field]=item[field].replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,'');if(isWuxia())for(const field of ['text','upgradeText'])if(item[field])item[field]=symbols(item[field]);
    if(isWuxia()&&kind==='relics'&&view?.character&&['LEAFY_POULTICE','LARGE_CAPSULE'].includes(key)){
      const style=view.character.toUpperCase(),strike=copy.cards['STRIKE_'+style],guard=copy.cards['DEFEND_'+style];
      if(strike&&guard)item.text=item.text.replace('本门的打击和格挡','「'+strike.name+'」和「'+guard.name+'」');
    }
    // FreeThisTurn only waives a fixed energy cost. X effects and stars still resolve.
    if(kind==='potions'&&key==='OROBIC_ACID'&&KGameRules.atLeast(currentRules(),14))
      item.text='攻击牌、技法牌、心法牌各随机入手1张，手满即止。这些牌本回合各免一次固定体力耗费，X与余势另计。';
    if(modern(currentRules())&&kind==='relics'&&key==='NEOWS_TORMENT'){const card=copy.cards?.[wuxiaArt.cards?.[321]?.key||cardDefs.get(321)?.entry];if(card)item.text='拾取时，将1张《'+card.name+'》收入牌组。'+card.text;}return item;}
  function copyForRules(rules){return isWuxia({rules})?(modern(rules)?currentCopy:rules===R7?revision7Copy:wuxiaCopy):legacyCopy;}
  const plain=s=>symbols(String(s||'').replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,''));
  const witherText=amount=>'无法打出。回合结束仍在手中，受到 '+amount+' 点伤害，架势可挡。';
  function cardBody(c,d){
    let body=(c.upgraded?d.upgradeText:d.text)||d.text||'规则说明缺失';if(c.key==='SOVEREIGN_BLADE')body=body.replaceAll('{damage}',c.damage);if(c.printedStarCost>=0||c.starX)body=body.replace(/^((?:(?:消耗|虚无|保留|固有|巧变)[。；;]\s*)*)耗费\d+点余势[。；，]\s*/, '$1');if(modern(view?.rules)&&c.key==='CLAW')body=body.replace(/造成\d+点伤害/, '造成'+c.damage+'点伤害');if(modern(view?.rules)&&c.key==='GENETIC_ALGORITHM')body=body.replace(/获得\d+点架势/, '获得'+c.block+'点架势');const selection=view?.combat?.selection;
    if(c.key==='CHARGE'&&KGameRules.atLeast(currentRules(),14))
      body=body.replace('选择抽牌堆中的2张牌，将其变化为','从抽牌堆选2次，所选牌变为');
    if(c.hits&&Number.isFinite(c.damage)&&KGameRules.atLeast(currentRules(),14)){
      if(c.key==='WITHER')return witherText(c.damage);
      const hit=c.hits>1?c.damage+' 点伤害，共 '+c.hits+' 次':c.damage+' 点伤害';
      if(c.key==='MURDER')return '造成 '+hit+'。'+(Number.isFinite(c.drawsCounted)?'已计本场抽牌，每再抽一张加 1 点。':'本场每抽一张牌，伤害加 1 点。');
      body=body.replace(/^造成\s*\d+\s*点伤害(?:2次)?。/,'造成 '+hit+'。');
    }
    if(c.target==='AllEnemies'&&(c.key==='SHIV'||
      (c.key==='SOVEREIGN_BLADE'&&KGameRules.atLeast(currentRules(),14))))
      body=body.replace(/(^|。)造成/,'$1对所有敌人造成');
    return c.key==='DISINTEGRATION'&&selection?.kind==='CurseOfKnowledge'&&Number.isFinite(selection.amount)
      ?body.replace(/\d+(?=点伤害)/,String(selection.amount)):body;
  }
  function enchantment(id){return copy.enchantments?.[String(id||'').replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase()];}
  // The long read can show the named card before the player commits. Use
  // the catalog's base text, not a simulated play (or the small face).
  const madeCards={
    BLADE_DANCE:'SHIV',BLADE_OF_INK:'SHIV',CLOAK_AND_DAGGER:'SHIV',FAN_OF_KNIVES:'SHIV',
    HIDDEN_DAGGERS:'SHIV',INFINITE_BLADES:'SHIV',LEADING_STRIKE:'SHIV',STORM_OF_STEEL:'SHIV',UP_MY_SLEEVE:'SHIV',
    BEGONE:'MINION_STRIKE',CHARGE:'MINION_DIVE_BOMB',GUARDS:'MINION_SACRIFICE',
    COLLISION_COURSE:'DEBRIS',CRASH_LANDING:'DEBRIS',PRIMAL_FORCE:'GIANT_ROCK',
    BOOST_AWAY:'DAZED',FIGHT_THROUGH:'WOUND',GUNK_UP:'SLIMED',OVERCLOCK:'BURN',TURBO:'VOID'
  };
  const makesUpgrade=new Set(['HIDDEN_DAGGERS','STORM_OF_STEEL','BEGONE','CHARGE','GUARDS','PRIMAL_FORCE']);
  function madeCardNote(c,d){
    const key=madeCards[c.key],made=key&&cardByEntry(key);
    if(!made)return '';
    const plus=c.upgraded&&makesUpgrade.has(c.key);
    let note='\n「'+made.name+(plus?'⁺':'')+'」';
    if(key==='DEBRIS')return note+'需 '+made.cost+' 体力，打出后移入消耗堆。';
    if(made.cost>=0)note+='需 '+made.cost+' 体力。';
    note+=(plus?made.upgradeText:made.text).replaceAll('\n','');
    if(c.key==='CHARGE')note+='\n可重选同一张，精进与否随「'+d.name+'」。';
    if(c.key==='BLADE_OF_INK'){
      const ink=copy.enchantments.INKY;
      note+='\n「'+ink.name+'」'+ink.text.replace(/^此招/,'使每支染墨袖箭');
    }
    if(key==='GIANT_ROCK')note+='\n普通为 '+made.baseDamage+' 点，精进为 '+(made.baseDamage+made.upgradeDamage)+' 点。';
    return note;
  }
  function taggedCardText(c,d,body,face=false){
    const tags=[];
    if(!face&&isWuxia()&&(c.strikeTag||d.strikeTag))tags.push(modern(view?.rules)?'类别：打击类':copy.ui.strikeTag);
    if(!face&&isWuxia()&&(c.defendTag||d.defendTag))tags.push(modern(view?.rules)?'类别：防御类':copy.ui.defendTag);
    // Only a stand-alone keyword can be removed by an upgrade or enchantment.
    // A sentence such as “消耗一张手牌” is an instruction and must survive.
    for(const [active,tag] of [[c.exhaust,'消耗'],[c.ethereal,'虚无'],[c.retain,'保留'],[c.innate,'固有'],[c.sly,'巧变']]){
      if(typeof active!=='boolean')continue;
      const keyword=new RegExp('(^|[。；;\\n])\\s*'+tag+'\\s*(?=[。；;\\n]|$)','g');
      if(active){if(!keyword.test(body))tags.push(tag);}
      else body=body.replace(new RegExp(keyword.source+'[。；;]?','g'),'$1').trim();
    }
    if(c.replay)tags.push('额外打出 '+c.replay+' 次');
    const enchant=enchantment(c.enchantment);
    const grown=c.enchantment==='Goopy'&&c.block>0&&c.enchantAmount>1?'（架势 +'+(c.enchantAmount-1)+'）':'';
    const extra=enchant?'\n'+enchant.name+grown+'：'+enchant.text.replaceAll('{amount}',c.enchantAmount||1)+(c.enchantSpent?'（本场已触发）':''):'';
    if(!face&&KGameRules.atLeast(currentRules(),14))body+=madeCardNote(c,d);
    return body+extra+(tags.length?'\n'+tags.join(' · '):'');
  }
  function textCard(c){const d=item('cards',c.id),text=taggedCardText(c,d,cardBody(c,d));return {...c,name:(d.name||c.key)+(c.upgraded?'⁺':''),text,...(modern(currentRules())?{referenceFaceText:taggedCardText(c,d,cardBody(c,{...d,text:d.shortText||d.text,upgradeText:d.upgradeShortText||d.upgradeText}),true),referenceSynergyTags:[...(c.strikeTag||d.strikeTag?['打击类']:[]),...(c.defendTag||d.defendTag?['防御类']:[])]}:{})};}
  function showReader(title,render,inspect=false){if(!inspect)cancelPotion();const opening=!reader.open;reader.classList.remove('recollection-reading','pause-root','relic-reading','item-reading','help-panel','potion-reading','pursuit-reading','prepared-reading','causal-reading','clarity-reading','run-import','replace-run','settings-reading','seed-reading','credits-reading','starter-reading','onboarding-reading','subpage-reading','enemy-note','card-reading','deck-reading','battle-reading','mission-reading');readerBody.classList.remove('r8-reading');reader.style.removeProperty('left');reader.style.removeProperty('top');reader.style.removeProperty('width');G.render.animations.clearCardDrag('combat');document.querySelector('#reader-title').textContent=title;queueMicrotask(()=>{const close=document.querySelector('#reader-close');close.textContent=readerParent?'返回':'关闭';close.setAttribute('aria-label',readerParent?'返回上级':'关闭');});readerBody.replaceChildren();if(title==='起手招式')reader.classList.add('starter-reading');render(readerBody);if(!reader.open)reader.showModal();
    // Replacing a focused menu item can leave focus on the body. Keep Escape on this dialog.
    else if(!reader.contains(document.activeElement))reader.focus({preventScroll:true});
    if(opening&&!document.hidden)G.audio.playUiCue(!window.KGAME_PRODUCT_MODE?'open':title==='起手招式'?'fan':
      ['制作与鸣谢','行程种子','行路手册','招式','牌组'].includes(title)?'book':title==='设置'?'clasp':'open');if(modern(currentRules())){const top=()=>{readerBody.scrollTop=0;readerBody.scrollLeft=0;reader.scrollTop=0;};top();queueMicrotask(top);}}
  // Callers add their reading class after showReader returns, and only then does #reader-body
  // scroll (subpage-reading); the microtask above resets it once that class is on, so 行路手册 opens at its top.
  document.querySelector('#reader-close').onclick=closeReader;
  reader.addEventListener('close',()=>{
    readerParent=null;
    if(window.KGAME_PRODUCT_MODE&&entryMode==='menu'&&reader.classList.contains('credits-reading'))syncEntrySound();
  });
  function closeReader(){G.audio.playUiCue(window.KGAME_PRODUCT_MODE&&reader.matches('.credits-reading,.starter-reading,.card-reading,.deck-reading,.seed-reading')?(readerParent?'page':'fold'):'return');if(readerParent){const parent=readerParent;readerParent=null;parent();if(reader.open&&!reader.contains(document.activeElement))reader.focus({preventScroll:true});}else reader.close();}
  reader.addEventListener('cancel',e=>{e.preventDefault();closeReader();});
  reader.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeReader();}});
  reader.addEventListener('click',e=>{const r=reader.getBoundingClientRect();if(e.target===reader&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeReader();});
  function cardTile(c,parent,onClick,disabled=false,preparedSheet=null){
    const d=sceneAdapter.describeCard(c),tile=el(onClick?'button':'article',null,'item reference-card-tile');
    const picture=el('canvas'),art=G.render.assets.getImageEntry(d.artPath);
    tile.disabled=disabled;picture.width=420;picture.height=640;
    picture.ariaLabel=d.name+'。'+d.text;picture.role='img';
    tile.append(picture);if(onClick)tile.onclick=onClick;parent.append(tile);
    const draw=()=>{
      if(!picture.isConnected&&(!preparedSheet||preparedSheet!==starterSheet))return;
      const detail=parent.classList.contains('card-original');
      if(detail){
        const px=Math.round(picture.getBoundingClientRect().width*devicePixelRatio);
        if(px>0&&px!==picture.width){picture.width=px;picture.height=Math.round(px*320/210);}
      }
      const brush=picture.getContext('2d');
      brush.setTransform(picture.width/210,0,0,picture.height/320,0,0);brush.clearRect(0,0,210,320);
      // Each tile already owns a high-density canvas. Avoid upscaling a second,
      // smaller cached raster inside it; keep combat selections on their own scale.
      const library=parent.classList.contains('cards')||detail;
      G.render.journeyBook.card(brush,{...d,skipCache:true,readingScale:library?G.render.journeyBook.readingScale:1},{x:0,y:0,width:210,height:320});
      picture.dataset.artReady=String(!!art?.loaded&&!art.failed);
    };
    // A pending illustration must never hide the cost, title or effect. The
    // normal renderer already has a printable fallback. Repaint only on change.
    if(picture.isConnected)draw();else queueMicrotask(draw);
    window.KGameCardRarity?.onLoad(d,draw);
    if(art&&!art.loaded&&!art.failed)art.image.addEventListener('load',draw,{once:true});
    const seal=KGameCardSeals.meta(d);
    if(seal){
      const icon=G.render.assets.getImageEntry(seal.iconPath);
      if(!icon.loaded&&!icon.failed)icon.image.addEventListener('load',draw,{once:true});
    }
    if(!G.fonts?.settled)G.fonts?.ready.then(draw);
    if(document.fonts.status==='loading')document.fonts.ready.then(draw);
    if(parent.classList.contains('card-original'))tile.redraw=draw;
    return tile;
  }
  // A touch release which opened a reading note belongs to that hold, even when
  // the note is beside the finger and the browser retargets its click to the backdrop.
  function rememberReaderClick(e){readerOpeningClick={x:e.clientX,y:e.clientY,until:performance.now()+500};}
  document.addEventListener('pointerup',e=>{if(readerOpeningHold){readerOpeningHold=false;rememberReaderClick(e);e.preventDefault();}},true);
  document.addEventListener('pointercancel',()=>{readerOpeningHold=false;},true);
  document.addEventListener('click',e=>{const opening=readerOpeningClick;readerOpeningClick=null;if(opening&&performance.now()<opening.until&&Math.hypot(e.clientX-opening.x,e.clientY-opening.y)<8){e.preventDefault();e.stopImmediatePropagation();}},true);
  function itemReader(o,source,held=false){
    readerOpeningHold=held;readerOpeningClick=null;
    showReader(o.name,p=>{
      const rows=el('dl',null,'help-rows');
      const row=(label,text)=>{const r=el('div',null,'help-row');if(label)r.append(el('dt',label));r.append(el('dd',text));rows.append(r);};
      if(['Shop','FakeMerchant'].includes(view.phase)&&o.price!=null){const unit=modern(view.rules)?contentCopy.ui.currencyLabel:'大洋';row('价钱',o.price+' '+unit+' · 现有 '+view.gold+' '+unit);}
      if(o.referenceCard&&modern(view.rules)){const r=el('div',null,'help-row'),dd=el('dd');r.append(el('dt',regentCost(o)),dd);rows.append(r);p.append(rows);KGameReadingClarity.item(dd,o.text||o.description);}
      else{row(o.referenceCard?regentCost(o):'效果',o.text||o.description);p.append(rows);}
    });
    reader.classList.add('item-reading','help-panel');
    besideCanvas(source||{x:700,y:220,width:100,height:100},420);
  }
  // A small note beside its subject (canvas units), height following its content.
  function besideCanvas(anchor,width){
    const frame=canvas.getBoundingClientRect(),scale=frame.width/1280;
    const w=Math.min(width,frame.width-32);
    const right=frame.left+(anchor.x+anchor.width)*scale+18,left=frame.left+anchor.x*scale-w-18;
    const x=right+w<frame.right-12?right:left>frame.left+12?left:frame.left+(frame.width-w)/2;
    reader.style.width=w+'px';reader.style.left=x+'px';
    const h=reader.getBoundingClientRect().height;reader.style.top=Math.max(frame.top+16,Math.min(frame.bottom-h-16,frame.top+anchor.y*scale))+'px';
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches)reader.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
  }
  function fitCardNotes(notes,more,tile){
    // Fit a whole entry, or a whole line for a single long definition. The
    // original flow stays scrollable, including with a keyboard or touch.
    const shell=notes.parentElement;
    const update=()=>{more.textContent=notes.scrollTop+notes.clientHeight>=notes.scrollHeight-2?'↑ 回到开头':'↓ 继续阅读';};
    const fit=()=>{
      if(!shell.isConnected){observer.disconnect();return;}
      const top=notes.scrollTop;
      notes.style.height='';more.hidden=true;
      if(notes.scrollHeight>notes.clientHeight+1){
        more.hidden=false;
        const box=notes.getBoundingClientRect(),scale=box.height/notes.clientHeight;
        const limit=notes.clientHeight-more.offsetHeight-4;
        const bottoms=[...notes.querySelectorAll(':scope > p, .reading-definitions dl > div')]
          .map(n=>(n.getBoundingClientRect().bottom-box.top)/scale+notes.scrollTop);
        let cut=bottoms.filter(y=>y<=limit).at(-1);
        if(!cut||cut<limit*.62){
          const range=document.createRange();
          range.selectNodeContents(notes);
          cut=Math.max(0,...[...range.getClientRects()].map(r=>(r.bottom-box.top)/scale+notes.scrollTop).filter(y=>y<=limit-3))+3;
        }
        notes.style.height=Math.floor(cut>limit*.5?cut:limit)+'px';
        notes.scrollTop=top;update();
      }
      tile.redraw();
    };
    const observer=new ResizeObserver(fit);
    observer.observe(shell);
    notes.addEventListener('scroll',update,{passive:true});
    more.onclick=()=>{notes.scrollTop=notes.scrollTop+notes.clientHeight>=notes.scrollHeight-2?0:notes.scrollTop+Math.max(1,notes.clientHeight-30);update();};
    document.fonts.ready.then(fit);
  }
  function combatCosts(card){
    if(!card||card.cost<0&&!card.x&&card.cost!==-1)return [];
    const costs=[(card.x||card.cost===-1?'X':Math.max(0,card.cost||0))+' 体力'];
    if(card.starCost>0||card.starX||card.printedStarCost>=0)costs.push((card.starX?'X':card.starCost||0)+' 余势');
    return costs;
  }
  function attackFactors(c,enemy){
    const labels=(list,keys,side)=>list.filter(b=>b.magnitude&&keys.includes(b.id)).map(b=>side+powerName(b.id));
    return [...labels(c.buffs,['Shrink','Weak','Strength','Vigor'],'我方'),
      ...labels(enemy.refBuffs,['Vulnerable','Tainted'],'对方')];
  }
  function playLimit(c,card){
    if(c.ringingUsed!=null)return c.ringingUsed?'耳鸣 · 本回合已出一张牌，不能再出':'耳鸣 · 本回合只能出一张牌';
    if(card?card.bound:c.hand.some(x=>x.bound))
      return c.boundUsed?'本回合已出过一张受缚牌':'本回合只能出一张受缚牌';
    return '';
  }
  function unavailableReason(card){
    const c=view.combat;
    if(c.ringingUsed||card.bound&&c.boundUsed)return playLimit(c,card)+'。';
    const stars=!card.starX&&card.starCost>c.stars,energy=!card.x&&card.cost>c.energy;
    if(stars&&energy)return '体力和余势都不足。';
    if(stars)return regentCopy.ui.insufficientStars+'，还差 '+(card.starCost-c.stars)+' 点。';
    if(energy)return '体力不足，还差 '+(card.cost-c.energy)+' 点。';
    return '此刻不能使出这一招。';
  }
  function cardReader(card,decision=null){
    const d=sceneAdapter.describeCard(card);
    showReader(decision?decision.name+' · '+d.name:d.name,body=>{
      reader.classList.add('subpage-reading','card-reading');
      const face=el('div',null,'card-original'),notes=el('section',null,'card-notes');
      const column=el('div',null,'card-note-column'),more=el('button','↓ 继续阅读','card-note-more');
      more.hidden=true;column.append(notes,more);body.append(face,column);
      const tile=cardTile(card,face);
      notes.tabIndex=0;
      const c=view?.combat;
      if(c&&(c.hand.includes(card)||c.selection?.cards?.includes(card))){
        const costs=combatCosts(card);
        const held=c.energy+' 体力'+(costs.length>1?'、'+c.stars+' 余势':'');
        if(costs.length)notes.append(el('p','需 '+costs.join('、')+'　现有 '+held,'combat-card-costs'));
        if(!c.selection&&c.hand.includes(card)){
          const limit=playLimit(c,card);
          if(limit)notes.append(el('p',(card.bound?'此牌受缚。':'')+limit+'。','combat-card-costs'));
          if(card.type==='Attack'&&view.actions.includes(c.hand.indexOf(card))){
            const targets=state.combat.enemies.filter(e=>e.hp>0);
            if(card.firstHits){
              for(const e of targets){
                const i=e.refIndex,loss=card.firstLoss?.[i];
                const factors=attackFactors(c,e);
                const line=e.name+'　首击伤害 '+card.firstHits[i]+(factors.length?'（'+factors.join('、')+'）':'')+
                  (e.block?'，架势挡下 '+Math.min(e.block,card.firstHits[i]):'')+
                  (Number.isInteger(loss)?'，失血 '+loss:'')+'。';
                notes.append(el('p',line));
              }
            }else if(card.damage>0)notes.append(el('p','牌面为基础伤害，实际伤害随战况变化。点上方回合牌可查战况。'));
          }
        }
      }
      if(decision){
        notes.append(el('p',decision.prompt,'event-card-terms'));
        const controls=el('div',null,'event-card-buttons');
        button('确认选择',()=>{reader.close();decision.commit();},controls);
        button('返回',()=>reader.close(),controls);
        column.append(controls);
      }else notes.append(el('h3',card.firstHits?'牌面效果':'效果说明'));
      KGameReadingClarity.item(notes,d.text);
      fitCardNotes(notes,more,tile);
    },true);
    reader.querySelector('#reader-close').focus({preventScroll:true});
  }
  function cardsReader(title,cards,restore=null){
    const readable=modern(currentRules());
    if(readable&&cards.length===1){cardReader(cards[0]);return;}
    let grid;
    showReader(title,body=>{
      reader.classList.add('subpage-reading');
      grid=el('div',null,'cards');
      if(readable){
        reader.classList.add('deck-reading');
        if(!cards.length){body.append(el('p','这里还没有招式。','deck-empty'));return;}
        body.append(el('p','点选招式查看完整说明','deck-hint'));
      }
      body.append(grid);
      cards.forEach((card,index)=>{
        if(!readable){cardTile(card,grid);return;}
        const openCard=()=>{
          const back={index,scroll:body.scrollTop,parent:readerParent};
          readerParent=()=>cardsReader(title,cards,back);
          cardReader(card);
        };
        const tile=cardTile(card,grid,openCard);
        tile.setAttribute('aria-haspopup','dialog');
        tile.addEventListener('contextmenu',e=>{e.preventDefault();if(tile.isConnected)openCard();});
      });
    },true);
    if(restore){
      readerParent=restore.parent;
      // showReader resets the scroll in a microtask, once the new dialog has its size.
      queueMicrotask(()=>{
        if(!grid.isConnected)return;
        readerBody.scrollTop=restore.scroll;
        grid.children[restore.index]?.focus({preventScroll:true});
      });
    }
  }
  function powerName(name){const key=String(name).replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase();return copy.powers?.[key]?.name||copy.powers?.[key.replace(/_POWER$/,'')]?.name||copy.buffs?.[name]?.name||({Strength:'劲力',Dexterity:'身法',Weak:'虚弱',Vulnerable:'易伤',Frail:'脆弱',Poison:'毒',Artifact:'护持'})[name]||name;}
  // An opponent's 暂失劲力 is Strength it gets back when its turn ends
  // (EnemyAI.RestoreTemporaryEnemyStrength); on your side the same counter is Strength lent for the turn and lost then,
  // which is what the shared copy says. A point status below zero lowers what it would raise (劲力 -3: 降低3点).
  function powerDetail(b,side){
    if(side==='enemy'&&b.id==='TemporaryStrength')return '在本方回合结束时，'+(b.magnitude<0?'失去'+(-b.magnitude):'恢复'+b.magnitude)+'点劲力。';
    const key=String(b.id).replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase();
    const d=copy.powers?.[key]||copy.powers?.[key.replace(/_POWER$/,'')]||copy.buffs?.[b.id];
    let raw=String(d?.text||''),shown=b.magnitude;
    if(b.magnitude<0&&/^(?:Strength|Dexterity|Focus)$/.test(b.id)){const lowered=raw.replace(/提高(\s*\[blue\]\s*)?(\{amount\}|\[Amount\])/i,'降低$1$2');if(lowered!==raw){raw=lowered;shown=-b.magnitude;}}
    const text=raw.replace(/\[blue\]\s*\[\/blue\]/g,String(shown)).replace(/\[Amount\]|\{amount\}/gi,String(shown)).replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,'');
    return isWuxia()?symbols(text):text;
  }
  function appendStatuses(p,list,side){for(const b of list||[]){if(!b.magnitude&&!(isWuxia()&&b.id==='HardenedShell'))continue;p.append(el('strong',powerName(b.id)+' '+b.magnitude+(b.id==='CrabRage'?' 层':'')),el('p',powerDetail(b,side)));}}
  // C5 move effects: {kind:'status'|'card',id,amount,target:'player'|'enemy',enemyIndex,pile}. Unnamed statuses stay unsaid,
  // as the status chips leave them out too; a status this opponent already shows is explained once, in its list below.
  // Summon counters and the marks a newly called helper arrives with are bookkeeping, not part of the move (a summon,
  // once the view reports it as kind 'summon', is said as such). Points (劲力/身法) can be lost; other negative
  // amounts (畏缩 -1) mean "until removed" and are shown without a number.
  const POINT_STATUS=/^(?:Temporary)?(?:Strength|Dexterity|Focus)$/,UNSAID_STATUS=new Set(['SummonCooldown','BackupCount','Minion','Illusion']);
  const PILE_WORDS={hand:'向你手牌加入',draw:'向你抽牌堆洗入',discard:'向你弃牌堆放入',exhaust:'向你消耗堆放入'};
  function cardByEntry(entry){for(const d of cardDefs.values())if(d.entry===entry)return item('cards',d.id);return null;}
  // A move's preview runs to the end of the opponent's turn, where the Strength it lost for
  // this turn alone comes back (EnemyAI.RestoreTemporaryEnemyStrength). That return is not part of the move: take the
  // opponent's 暂失劲力 back out of the Strength the preview credits to it, and say nothing when that was all of it.
  function ownEffects(list,e,index){
    const back=(e?.buffs||[]).find(b=>b.id==='TemporaryStrength')?.magnitude|0;
    if(e?.intent?.hitDamage||!back||!list)return list;
    return list.flatMap(f=>f.kind==='status'&&f.id==='Strength'&&f.target==='enemy'&&f.enemyIndex===index?(f.amount===back?[]:[{...f,amount:f.amount-back}]):[f]);
  }
  function moveEffects(list,index,e,noted){
    const groups=new Map(),phrases=new Map(),texts=[],notes=[];let called=0;
    for(const f of ownEffects(list,e,index)||[]){
      if(f.kind==='summon'){called+=Math.max(1,f.amount|0);continue;}
      if(f.kind==='stealCard'){texts.push('试图从你的抽牌堆或弃牌堆夺走一张牌');continue;}
      if(f.kind==='stealGold'){texts.push('最多夺走 '+f.amount+' 文铜钱');continue;}
      if(f.kind==='choice'&&f.id==='CurseOfKnowledge'){texts.push('逼你从两种惩罚中选一种');continue;}
      if(f.kind==='status'&&UNSAID_STATUS.has(f.id))continue;
      const whom=f.kind==='card'?'pile':f.target==='player'?'player':f.enemyIndex===index?'self':'ally',key=[f.kind,f.id,f.amount,whom,f.pile||''].join('|');
      const g=groups.get(key);if(g)g.count++;else groups.set(key,{...f,whom,count:1});
    }
    if(called)texts.push('唤来 '+called+' 名帮手');
    for(const g of groups.values()){
      if(g.kind==='heal'){
        const who=g.whom==='self'?'自身':state.combat.enemies.find(x=>x.refIndex===g.enemyIndex)?.name||'同伴';
        texts.push(who+'最多恢复 '+g.amount+' 点气血');continue;
      }
      if(g.kind==='block'){
        const who=g.count>1?'同伴各':state.combat.enemies.find(x=>x.refIndex===g.enemyIndex)?.name||'同伴';
        texts.push('为'+who+'增加 '+g.amount+' 点架势');continue;
      }
      if(g.kind==='card'){
        const c=cardByEntry(g.id);if(!c?.name)continue;
        const damage=g.cardDamage??view?.combat?.witherDamage;
        if(g.id==='WITHER'&&Number.isFinite(damage))c.text=witherText(damage);
        const name='【'+c.name+'】';texts.push((PILE_WORDS[g.pile]||'向你牌中加入')+' '+g.amount+' 张'+name);
        if(c.text&&!noted.has('card|'+g.id)){noted.add('card|'+g.id);notes.push(name+'：'+String(c.text).replace(/\s+/g,''));}
        continue;
      }
      const n=Math.abs(g.amount),s=statusOf({id:g.id,magnitude:n},g.whom==='player'?'player':'enemy');if(!s)continue;
      const point=POINT_STATUS.test(g.id),verb=g.amount<0&&point?'失去':g.whom==='player'&&s.kind==='debuff'?'施加':'获得';
      const who=g.whom==='player'?(verb==='施加'?'对你':'使你'):g.whom==='self'?'自身':g.count>1?'同伴各':(state.combat.enemies.find(x=>x.refIndex===g.enemyIndex)?.name||'同伴');
      const part=(s.single||g.amount<0&&!point?'':n+(point?' 点':' 层'))+s.label,lead=who+verb;
      if(!phrases.has(lead)){phrases.set(lead,[]);texts.push(lead);}
      phrases.get(lead).push(part);
      // A lost point needs no note: the status text describes the gain.
      const known=g.whom==='self'&&(e.buffs||[]).some(b=>b.id===g.id&&b.magnitude)||g.amount<0&&point;
      if(!known&&s.detail&&!noted.has('status|'+g.id)){noted.add('status|'+g.id);notes.push(s.label+'：'+s.detail);}
    }
    const joined=t=>{const p=phrases.get(t).join('、');return t+(/^\d/.test(p)?' ':'')+p;};
    return {texts:texts.map(t=>phrases.has(t)?joined(t):t),notes};
  }
  function moveGuard(intent){
    return intent.block??(intent.type==='Defend'?intent.damage:0);
  }
  function moveAttack(intent,detail=false){
    const hits=intent.hits,each=intent.perHit??intent.damage/Math.max(1,hits);
    const varied=intent.hitDamage?.some(n=>n!==each);
    if(!detail)return hits>1?(varied?intent.hitDamage.join('+'):each+'×'+hits):String(intent.damage);
    if(hits<=1)return intent.damage+' 点伤害';
    return (varied?'依次造成 '+intent.hitDamage.join('、')+' 点伤害':'每次 '+each+' 点，共 '+hits+' 次')+'（合计 '+intent.damage+'）';
  }
  // Never infer a timer from the turn number. Only use the public intent
  // and the original card identified by the current rules.
  function theftWarning(e){
    if(!e.stolenCard||e.hp<=0)return null;
    const name=textCard(e.stolenCard).name;
    return {card:name,escaping:e.escapeNext,risk:e.stolenPermanent?(e.escapeNext?'永久失牌':'逃脱即永久失去'):'本战临时牌',
      detail:(e.escapeNext?'下一招他要逃走。':'')+(e.stolenPermanent?
        '在他逃走前击倒他，可夺回原牌。若让他逃脱，这张牌将从牌组中永久失去。':
        '这是临时牌，行程牌组不受影响。')};
  }
  function moveSummary(e,shown,index){
    const intent=e.intent;
    const damage=moveAttack(intent,true),guard=moveGuard(intent);
    // The view now says what a move does. Name it in the row, explain it below in small type.
    const noted=new Set(),hidden=intent.type==='Unknown',main=hidden?null:moveEffects(intent.effects,index,e,noted);
    const guardText=guard?'自身获得 '+guard+' 点架势':'';
    const attackText=intent.attacks?(shown.intentData.firearm?'射击':'攻击')+' · '+damage:'';
    const action=[attackText,guardText].filter(Boolean).join('，');
    const base=action||shown.intentLabel;
    const details=main?.texts.length?base+(action?'，':' · ')+main.texts.join('，'):base;
    const next=(intent.ifEndNow?'若此刻收势，':'')+details;
    const notes=[...(intent.attacks?['来伤已算入当前增减，尚未扣除你的架势。']:[]),...(main?.notes||[])];
    const stolen=theftWarning(e);
    if(stolen)notes.unshift('被夺走的「'+stolen.card+'」 · '+stolen.detail);
    const extra=secondaryIntent(e,shown.intentData.firearm),side=extra&&!hidden?moveEffects(e.secondary.effects,index,e,noted):null;
    const secondary=extra?(side?.texts.length?extra.label+' · '+side.texts.join('，'):extra.label+(extra.value?' '+extra.value:'')):'';
    return {next,notes,secondary,sideNotes:side?.notes};
  }
  function enemyReader(index){
    const e=view.combat.enemies[index],shown=state.combat.enemies.find(x=>x.refIndex===index);
    showReader(shown.name,p=>{
      if(hasContinuity()&&KGameCausality.atPost(view))p.append(el('p',continuityCopy.ui.pursuitTitle+' · '+C.name(continuityCopy,view.continuity.generation)));
      const rows=el('dl',null,'help-rows');
      const row=(label,text,notes=[])=>{const r=el('div',null,'help-row'),d=el('dd',text);for(const n of notes)d.append(el('small',n,'help-note'));r.append(el('dt',label),d);rows.append(r);};
      const line=moveSummary(e,shown,index);
      row('下次行动',line.next,line.notes);
      if(line.secondary)row('附加行动',line.secondary,line.sideNotes);
      row('当前状态','气血 '+e.hp+'/'+e.maxHp+' · 架势 '+e.block);
      if(isWuxia()&&e.member>0)row(copy.ui.memberLabel,String(e.member+1));
      p.append(rows);appendStatuses(p,e.buffs,'enemy');
    },true);
    onboarding.inspected(index);
    // A small note beside the opponent, height following its few lines, instead of a page over the
    // whole field (11-23 feedback: 子页面铺满).
    reader.classList.add('item-reading','help-panel','enemy-note');
    const box=G.scenes.combat.getEnemyLayoutBoxes(state).find(b=>b.enemy.refIndex===index);
    besideCanvas(box?{x:box.baseX??box.x,y:box.baseY??box.y,width:box.width,height:box.height}:{x:812,y:84,width:378,height:414},380);
  }
 

  const STATUS_NAMES={Stunned:['晕厥','本回合无法行动。'],NextTurnEnergy:['后劲','下回合开始时获得 {n} 点体力。'],NextTurnDraw:['备招','下回合开始时多抽 {n} 张牌。']};
  let powerIndex=null;
  function powerMeta(id){powerIndex??=new Map((catalog?.powers||[]).map(p=>[p.name,p]));return powerIndex.get(id)||powerIndex.get(id+'Power')||null;}
  function statusOf(x,side){
    const name=powerName(x.id),named=name!==x.id,fallback=STATUS_NAMES[x.id];
    if(!named&&!fallback)return null;
    const meta=powerMeta(x.id),label=named?name:fallback[0],detail=named?powerDetail(x,side):fallback[1].replaceAll('{n}',x.magnitude);
    return {id:x.id,text:label+' '+x.magnitude,label,value:x.magnitude,detail,kind:x.magnitude<0||meta&&!meta.isBuff?'debuff':side==='player'?'power':'buff',single:meta?.stackType==='Single'};
  }
  const buffs=(b,side)=>(b||[]).filter(x=>x.magnitude!==0).map(x=>statusOf(x,side)).filter(Boolean);
  const templateIds=Object.keys(G.enemies.definitions||{});
  function enemyTemplate(e,index,model){
    if(!hasContinuity(model)&&model.combat.isElite&&e.actor===nemesis.encounters.find(r=>r.act===model.act&&r.floor===model.floor)?.actor&&nemesis.id)return G.enemies.definitions[nemesis.id];
    if(isWuxia(model)){const entry=wuxiaArt.enemies?.[e.id];if(entry){const v=entry.variants?.length?entry.variants[entry.key==='TEST_SUBJECT'?Math.min(e.member||0,entry.variants.length-1):((e.slot<0?index:e.slot)+(e.member||0))%entry.variants.length]:entry;const t=G.enemies.definitions[v.template];if(t)return {...t,referenceWeapon:v.weapon,referencePortraitFacing:v.portraitFacing};}}
    const templates=Object.values(G.enemies.definitions||{});let list=templates.filter(t=>t.kind===(model.combat.isElite?'elite':model.combat.isBoss?'boss':'normal'));
    const act=model.act===3?5:model.act;const local=list.filter(t=>act===1?!/^act[2-5]_/.test(t.id):t.id.startsWith('act'+act+'_'));if(local.length)list=local;if(!list.length)list=templates.filter(t=>t.kind==='normal');
    return list[(e.id+model.act*5)%list.length]||{id:'city_tracker',name:'九门缉捕',behavior:'city_tracker'};
  }
 

  function secondaryIntent(e,gun){
    const s=e.secondary;if(!s?.type||e.intent.type==='Unknown'||s.type==='Attack'&&e.intent.attacks||
      s.type==='Defend'&&moveGuard(e.intent)>0&&!s.effects?.length)return null;
    const label=({Attack:gun?'射击':'出招',Defend:'守势',Buff:'蓄势',Debuff:'扰乱'})[s.type];
    return label?{type:s.type.toLowerCase(),label,value:s.magnitude||0}:null;
  }
  // The caption under the seal names the one status a secondary move brings to you or to the
  // opponent itself (出招 8 · 虚弱 1); the seal keeps its type mark, the note says the rest.
  function captionSecondary(e,gun){
    const block=moveGuard(e.intent);
    if(block>0&&e.intent.type!=='Defend')return {type:'defend',label:'守势',value:block};
    const extra=secondaryIntent(e,gun),list=(ownEffects(e.secondary?.effects,e,e.index)||[]).filter(f=>!(f.kind==='status'&&UNSAID_STATUS.has(f.id)));
    const f=list.length===1&&list[0].kind==='status'&&list[0].amount>0&&(list[0].target==='player'||list[0].enemyIndex===e.index)?list[0]:null;
    const s=extra&&f&&statusOf({id:f.id,magnitude:f.amount},f.target==='player'?'player':'enemy');
    return s?{...extra,label:s.label,value:s.single?0:f.amount}:extra;
  }
  function presentationState(model,prior=null,omitted=null){
    const c=model.combat,showRegent=model.character==='regent'||c.stars>0||[...c.hand,...c.draw,...c.discard,...c.exhaust].some(x=>x.key!=='DEBRIS'&&regentCopy.cards?.[x.key]),library={},used=new Set(),style=model.character==='defect'?'combo':model.character==='regent'?'iron':model.character==='silent'?'dirty':'blade';
    // During the last hit, the next screen's action indices already belong to rewards.
    const hand=c.hand.map((card,i)=>{const d=sceneAdapter.describeCard(card);const existing=prior?.combat.hand.find(h=>h.refKey===card.key&&!used.has(h.id)&&h.id!==omitted);const id=existing?.id||'reference_card_'+(++cardSerial);used.add(id);const h={id,refKey:card.key,referenceBound:!!card.bound,name:d.name,text:d.text,...(d.referenceFaceText?{referenceFaceText:d.referenceFaceText}:{}),...(d.referenceSynergyTags?{referenceSynergyTags:d.referenceSynergyTags}:{}),cost:card.x?c.energy:Math.max(0,card.cost),referenceEnergyX:card.x,referenceStarsShort:!card.starX&&card.starCost>c.stars,referenceEnergyShort:!card.x&&card.cost>c.energy,referenceStarCost:card.printedStarCost>=0||card.starX?card.starCost:null,referenceStarX:card.starX,referenceStarLabel:regentCopy.ui?.starLabel,baseCost:card.cost,style,type:card.type.toLowerCase(),target:card.target==='AnyEnemy'?'enemy':'self',referenceTarget:card.target,exhaust:card.exhaust,retain:card.retain,playable:model.phase==='Combat'&&model.actions.includes(i),upgraded:card.upgraded,artPath:d.artPath,referenceArtFraming:d.referenceArtFraming,referenceCard:true,referenceRules:model.rules,damage:card.damage,block:card.block,sourceIndex:i};library[h.name]={...h,id:'ref-'+card.key,cardTarget:card.target};return h;});
    const enemies=c.enemies.map((e,i)=>{const t=enemyTemplate(e,i,model),gun=t.referenceWeapon&&t.referenceWeapon!=='normal'&&t.referenceWeapon!=='blade'||/rifle|gunner|machine_loader|quick_officer/.test(t.behavior||'')||/act[2-5]_elite_(qin_biao|meng_kui)|elite_mack/.test(t.id);const attacks=e.intent.attacks;return {id:'ref-enemy-'+e.actor,refIndex:i,portraitActor:t.id==='act2_cinder_looter'||(t.id==='act2_rifle_cart'&&c.encounter===54&&modern(model.rules))||c.encounter===13||c.encounter===36||c.encounter===72||c.encounter===82?e.actor:undefined,refPortraitFacing:t.referencePortraitFacing,templateId:t.id,baseId:t.id,name:t.name,kind:c.isElite?'nemesis':t.kind||'normal',behavior:t.behavior,hp:e.hp,maxHp:e.maxHp,block:e.block,refSide:isWuxia(model)?(e.buffs.some(b=>b.id==='BackAttackLeft')?'left':e.buffs.some(b=>b.id==='BackAttackRight')?'right':null):null,firearmStage:t.referenceWeapon&&t.referenceWeapon!=='normal'?t.referenceWeapon:gun?(t.id==='act2_rifle_cart'||/machine_loader|qin_biao/.test(t.id)?'rifle':/river_gunner/.test(t.id)?'carbine':'revolver'):undefined,gunState:attacks?'aim':'reload',intent:attacks?'attack':e.intent.type.toLowerCase(),intentValue:attacks?moveAttack(e.intent):e.intent.type==='Defend'?moveGuard(e.intent):0,intentLabel:attacks?(gun?'射击':'出招'):({Buff:'蓄势',Debuff:'扰乱',Defend:'守势',Unknown:'未明'})[e.intent.type]||'蓄势',intentData:{type:attacks?'attack':e.intent.type.toLowerCase(),damage:attacks?e.intent.damage:0,block:moveGuard(e.intent),hits:e.intent.hits,ifEndNow:e.intent.ifEndNow,firearm:gun&&attacks,pierce:0,label:attacks?(gun?'射击':'出招'):'蓄势'},intentSecondary:captionSecondary(e,gun),theft:theftWarning(e),refBuffs:e.buffs,staggerTurns:0,poison:0,flaw:0,fester:0,crippleTurns:0,blind:0};});
    const result={referenceView:true,referenceCurrencyLabel:modern(model.rules)?contentCopy.ui.currencyLabel:undefined,referenceWuxia:isWuxia(model),referencePincer:isWuxia(model)&&c.enemies.some(e=>e.buffs.some(b=>b.id==='BackAttackLeft'||b.id==='BackAttackRight')),referenceFacing:c.facing,referenceRegent:showRegent,referencePrepared:c.prepared,scene:'combat',fixedWidth:1280,fixedHeight:720,timeMs:performance.now(),frameCount:0,viewportScale:1,settings:{...soundSettings,quality:'high'},player:{hp:model.hp,maxHp:model.maxHp,energy:c.energy,maxEnergy:c.maxEnergy,stars:showRegent?c.stars:undefined,starLabel:regentCopy.ui?.starLabel,block:c.block,gold:model.gold,chosenStyle:style,displayName:copy.ui.styles.find(s=>s.id===model.character)?.name,deckSize:model.deck.length,relics:[],refBuffs:c.buffs},combat:{seeded:true,result:'active',hand,enemies,cardLibrary:library,drawPileCount:c.draw.length,discardPileCount:c.discard.length,turn:c.turn+1,actNumber:model.act===3?5:model.act,nodeType:c.isElite?'nemesis':c.isBoss?'gate':'street',encounterId:'reference-'+c.encounter,encounterName:hasContinuity(model)&&c.isElite?C.name(continuityCopy,model.continuity.generation):'第'+model.act+'程',selectedCardId:selected>=0?hand[selected]?.id:null,inspectCardId:null,hoverCardId:null,comboCount:0,comboDiscountUses:0,log:log.slice(-12),playedCards:[],ui:{overlay:null},presentation:{pendingScene:null,transitionMs:0},inspectPresentation:{cardId:null,progress:0,targetVisible:false}},map:{actNumber:model.act===3?5:model.act,currentNodeId:'reference'},nemesis:{pool:[],nextId:1}};
    if(model.act===1&&!c.isBoss&&!PRACTICE){
      result.combat.streetArt=G.render.journeyArt.northStreet(model,routeVisits);
    }
    if(model===view&&selected>=0&&model.actions.includes(selected)){
      const aimed=c.hand[selected];
      if(aimed?.firstHits)for(const enemy of enemies)if(enemy.hp>0){
        const i=enemy.refIndex,amount=aimed.firstHits[i],loss=aimed.firstLoss?.[i];
        if(!Number.isInteger(amount))continue;
        // Growth cards already have an established per-hit, pre-guard readout.
        if(aimed.hits||!Number.isInteger(loss))
          enemy.aimHit=(aimed.hits>1?'首击 ':'此击 ')+amount+' · 未扣架势';
        else if(enemy.block||loss!==amount)
          enemy.aimHit='首击 '+amount+' · 失血 '+loss;
        else if(aimed.damage!==amount){
          const factors=attackFactors(c,enemy);
          enemy.aimHit=factors.length===1&&factors[0].length<=4
            ?'基础 '+aimed.damage+' → '+amount+'（'+factors[0]+'）'
            :'基础 '+aimed.damage+' · 首击 '+amount;
        }else enemy.aimHit='首击伤害 '+amount;
      }
    }
    G.scenes.combat.getPlayerStatusChips=s=>buffs(s.player.refBuffs,'player');
    G.scenes.combat.getEnemyStatusChips=e=>buffs(e.refBuffs,'enemy');
    // The terminal trace can remove every enemy, including both flank tags.
    // Retain the last rendered formation while the existing actor leaves.
    if(model.phase!=='Combat'&&prior?.referencePincer){
      result.referencePincer=true;
      result.referenceFacing=c.facing||prior.referenceFacing;
    }
    return result;
  }
  function makeState(){
    // Reselecting within the same hand must not cut a hover preview off mid-fade.
    const prior=state?.combat?.inspectPresentation;
    state=presentationState(view,state);
    if(window.KGAME_PRODUCT_MODE&&state?.combat){
      for(const enemy of state.combat.enemies){
        if(enemy.firearmStage&&enemy.firearmStage!=='blade'&&enemy.firearmStage!=='none')
          G.audio.preloadCues(['gun_prep_'+G.render.journeyArt.firearmCueStage(enemy),'firearm_echo']);
      }
    }
    if(selected>=0&&prior?.progress>0&&state?.combat?.hand.some(c=>c.id===prior.cardId)){
      state.combat.inspectPresentation={...prior,targetVisible:false};
    }
  }
  function battleRewardRoom(model){
    const at=model.position;
    return !!at&&model.map.some(node=>node.x===at.x&&node.y===at.y&&[1,2,6].includes(node.type));
  }
  async function prepareScene(model,options){
    // The step may be committed before a slow scene image has decoded.
    // Leave the current scene visible. Only label a genuine handoff wait.
    if(!window.KGAME_PRODUCT_MODE||!busy||busyStatus.textContent||
       (state?.combat&&model.phase==='RelicReward'))return decodeScene(model,options);
    const label=model.phase==='Combat'?'正在进入交锋…':'正在载入下一幕…';
    const timer=setTimeout(()=>{if(busy&&!busyStatus.textContent)busyStatus.textContent=label;},700);
    try{return await decodeScene(model,options);}
    finally{clearTimeout(timer);if(busyStatus.textContent===label)busyStatus.textContent='';}
  }
  const schoolStyle={ironclad:'blade',silent:'dirty',regent:'iron',defect:'combo'};
  const battleChrome=['panelWood','intentSeal','bloodStroke','healthLedger'].map(G.render.assets.getCombatTexturePath);
  const victoryAtlas='assets/ui/victory-ink-v1/atlas.png';
  function warmImages(paths){
    for(const path of new Set(paths.filter(Boolean))){
      const entry=G.render.assets.getImageEntry(path);
      if(!entry.loaded&&!entry.failed)G.render.assets.decodeImage(path).catch(()=>{});
    }
  }
  function warmBattle(model,node){
    if(!window.KGAME_PRODUCT_MODE||document.hidden)return;
    const act=model.act===3?5:model.act,kind=node.type===6?'gate':'street';
    // A resumed run may have no itinerary. Include the departing node exactly
    // as travel will, without changing the saved visits during preview.
    const here=model.position;
    const visits=here&&!routeVisits.some(p=>p.act===model.act&&p.x===here.x&&p.y===here.y)
      ?[...routeVisits,{act:model.act,x:here.x,y:here.y}]:routeVisits;
    const backdrop=act===1&&kind==='street'
      ?G.render.journeyArt.northStreet({...model,position:node},visits)
      :G.render.journeyArt.places['act'+act+'-'+kind]?.path;
    warmImages([backdrop,G.render.realisticCombat.playerArt(schoolStyle[model.character]),...battleChrome,victoryAtlas]);
    void KGameCardSeals.ready;
    G.audio.preloadCues(['card_draw','ui_travel_long','ui_travel_short']);
    G.audio.prepareAmbience(battleAmbience(model.act,kind==='gate',backdrop));
  }
  async function decodeScene(model,{placeDip=false,atlas=false}={}){
    if(window.KGAME_PRODUCT_MODE)G.render.assets.beginCardScene();
    const art=G.render.realisticJourney.art;
    // The first hand needs the deal, not every possible attack variant.
    if(model.combat){
      if(window.KGAME_PRODUCT_MODE){
        const opening={
          ironclad:['player_contact_blade','blade_contact'],
          silent:['needle_release','player_contact_needle','player_contact_powder','technique_venom','technique_pins'],
          regent:['player_contact_heavy'],defect:['player_contact_fist']
        };
        G.audio.preloadCues(['card_draw','ui_lift','ui_target','impact_down','enemy_melee',
          'unarmed_swing','block','block_enemy','guard_ready','turn_confirm','card_discard',
          ...(opening[model.character]||[])]);
      }
      else G.audio.preloadCombatSfx?.(true);
    }
    if(!model.combat){
      if(window.KGAME_PRODUCT_MODE){
        const cues={
          Ancient:['ui_clasp','ui_manual','result_bound','result_tuck'],
          Map:['ui_travel','ui_stamp'],Rest:['result_heal','result_upgrade'],
          Shop:['result_purchase','result_remove','ui_stamp'],FakeMerchant:['result_purchase'],
          RelicReward:['result_coins','result_vial','result_relic','ui_fan'],
          CardReward:['ui_fan','ui_lift','card_acquire'],TransformSelect:['result_upgrade','result_remove']
        };
        G.audio.preloadCues(cues[model.phase]||[]);
      }
      const paths=model.phase==='Rest'||model.choose?.rest?[art.background,art.idle,art.lift,art.heal,art.practice]:model.phase==='TransformSelect'&&model.choose.kind==='Upgrade'&&!G.render.journeyArt.openingUpgrade(model)?[art.study]:[];
      if(model.phase==='Ancient'&&!model.ancient.proceed&&window.KGameEra){
        await KGameEra.ready;paths.push(KGameEra.intro(model).art);
      }
      if(atlas||model.phase==='Map')paths.push(G.render.journeyAtlas.paths[model.act===3?4:model.act-1],'assets/ui/combat_card_red_stamp_gpt4ovip_transparent_02_cropped.png');
      if(model.phase==='Shop'||model.phase==='FakeMerchant')paths.push(G.render.journeyRedesign.art.shop);
      if(model.phase==='Ancient'&&model.ancient.proceed)paths.push(G.render.journeyStory.paths.arrival);
      const rewardArt=eventChoiceArt(model)||G.render.journeyArt.rewardArt(model);if(rewardArt)paths.push(rewardArt);
      if(model.phase==='RelicReward'&&model.rewards){
        const r=model.rewards,A=G.render.assets;
        if(r.card)paths.push(A.getRelicPath('secret_manual'));
        for(const [group,id] of [['potions',r.potion],['relics',r.relic]]){
          if(id)paths.push(A.getRelicPath(sceneAdapter.good(group,id,-1).id));
        }
      }
      const continuity=hasContinuity(model),passage=continuity&&C.passage(continuityCopy,storyView(model).continuity,storyReads);
      let resultFallback;
      if(passage)paths.push(KGameStoryStage.passageArt(model,passage));
      else if(isEventResult(model)){
        // RESULT no longer identifies the room. Reuse the same origin that
        // story-stage and the canvas receipt use, including after a restore.
        const story=eventOrigin?.story;
        const stage=continuity&&story&&KGameStoryStage.eventArts[C.eventId(story)];
        const place=!story&&G.render.journeyStory.placeFor?.(eventOrigin?.key);
        const fallback=G.render.journeyStory.paths.events[(model.act===3?5:model.act)-1];
        paths.push(stage||place||fallback);
        if(!stage&&place)resultFallback={place,fallback};
      }else if(model.phase==='Event'){
        const story=storyKey(model),key=model.eventInfo.key,eventId=story?C.eventId(story):'reference-'+key;
        const assigned=modern(model.rules)?contentArt.events?.[key]?.path:null;
        paths.push(assigned||KGameStoryStage.eventArts[eventId]||
          G.render.journeyStory.eventBackground({eventId},model.act===3?5:model.act));
      }else if(continuity&&model.phase==='Complete')paths.push(model.won?KGameStoryStage.endingArt(model.character):G.render.journeyStory.paths.defeat);

      let candidates=[];
      if(G.render.journeyArt.openingFollowUp(model)){
        const choices=model.phase==='TransformSelect'?(model.choose.offer.length?model.choose.offer:model.deck.slice(0,4)):
          model.phase==='CardReward'?[...model.rewards.cards,model.rewards.fourth]:
          model.phase==='BundleSelect'?model.bundle.cards.slice(0,6):[];
        paths.push(...choices.filter(Boolean).map(c=>sceneAdapter.describeCard(c).artPath));
      }
      if(!KGameSceneHandoff.reduced()&&battleRewardRoom(model)&&(model.phase==='CardReward'||model.phase==='RelicReward'&&model.rewards.card)){
        candidates=[...model.rewards.cards.slice(0,3),model.rewards.fourth].filter(Boolean).map(sceneAdapter.describeCard);
        paths.push(...candidates.map(entry=>entry.artPath).filter(Boolean));
      }
      await Promise.allSettled([...new Set(paths.filter(Boolean))].map(p=>G.render.assets.decodeImage(p)));
      if(resultFallback&&G.render.assets.getImageEntry(resultFallback.place).failed)
        await G.render.assets.getImageEntry(resultFallback.fallback).image.decode().catch(()=>{});
      if(placeDip&&model.phase==='Shop')await sceneAdapter.prepareShop(model,ctx);
      if(placeDip&&model.phase==='Rest'&&!KGameSceneHandoff.reduced())G.render.realisticJourney.warmRestEntry(ctx);
      if(candidates.length)G.render.rewardDraftMotion.warm(ctx,candidates);
      return;
    }
    const seals=KGameCardSeals.ready;
    const shown=presentationState(model,state),paths=[G.render.journeyArt.place(shown).path,G.render.journeyArt.streetLedge(shown),G.render.realisticCombat.playerArt(shown.player.chosenStyle),...battleChrome,...shown.combat.hand.map(c=>c.artPath),...shown.combat.enemies.map(e=>G.render.journeyArt.enemyArt(e)||G.render.realisticCombat.enemyArt(e))];
    for(const e of shown.combat.enemies){
      if(e.templateId==='act5_boss_final'&&e.firearmStage==='carbine'){
        const poses=G.render.journeyArt.redraw?.enemies?.[e.templateId]?.stages?.carbine;
        if(poses)paths.push(poses.aim.path,poses.ready.path);
      }
    }
    // Keep the previous scene until this encounter's existing art is decoded.
    // This does not preload the full gallery or change the action history.
    await Promise.allSettled([seals,...[...new Set(paths.filter(Boolean))].map(p=>G.render.assets.decodeImage(p))]);
    warmImages([victoryAtlas]);
    return shown;
  }
  const originalLookup=G.cards.getCardByName;
  G.cards.getCardByName=name=>(sceneAdapter.active?sceneAdapter.lookup(name):state?.combat?.cardLibrary?.[name])||sceneAdapter.lookup(name)||originalLookup(name);
  G.cards.getRuleNotes=(s,c)=>c?.name&&state?.combat?.cardLibrary[c.name]?[{title:'完整效果',text:c.text,lines:c.text.split('\n')}]:[];
  function referenceArt(group,id){
    const d=cardDefs.get(id);
    const layer=modern(currentRules())?contentArt:contentArt.historical||contentArt;
    if(isWuxia()&&layer[group]?.[id])return layer[group][id];
    if(group==='cards'&&(copy===currentCopy||copy===revision7Copy)&&d?.entry!=='DEBRIS'&&regentCopy.cards?.[d?.entry])return {art:d.entry==='SOVEREIGN_BLADE'?'iron_crush_drop':d.type==='Attack'?'iron_bone_break':d.baseBlock>0?'iron_bridge_guard':d.type==='Power'?'iron_horse_stance':'iron_skin_step'};
    if(group==='cards'&&copy===currentCopy&&defectCopy.cards?.[d?.entry])return {art:d.type==='Attack'?'combo_chain_punch':d.baseBlock>0?'combo_short_guard':d.type==='Power'?'combo_body_chain':'combo_side_step'};
    const prior=isWuxia()?wuxiaArt[group]?.[id]:null;
    // Current runs use the retained adopted class artwork, including its red,
    // green/white, earth/ivory and orange accents. Historical views keep their map.
    const adopted=modern(currentRules())&&group==='cards'&&window.KGAME_ART_REVISION?.cards?.[prior?.art];
    return adopted?{...prior,...adopted}:prior;
  }
  const sceneAdapter=KGameSceneAdapter({rules:currentRules,currency:()=>contentCopy.ui.currencyLabel,causes:causalReader,
    // Only the first signposted shop on the opening map calls out. A
    // question-mark visit doesn't record its outcome in routeVisits.
    shopGreeting:v=>v.phase!=='Shop'||!modern(v.rules)||C.shopGreeting(v,routeVisits),
    priorChoice:(story,brief=false)=>{
      const ui=contentCopy.ui;
      if(!brief){
        const recall=KGameCausality.recollection(story,view.continuity,continuityCopy,copy,ui)[0];
        if(recall&&recall!==ui.unknownOrigin&&recall.length<=42)return recall;
      }
      return KGameCausality.priorChoices(story,view.continuity,continuityCopy,copy,ui).find(line=>line&&line!==ui.unknownOrigin);
    },warmBattle,art:referenceArt,words:()=>copy.ui,enchantment,card:textCard,character:()=>view?.character||chosenStyle,definition:id=>cardDefs.get(id),item,stock:()=>shopStock,busy:()=>busy||reader.open,pointer:e=>{pointer=coords(e);},commit:act,
    book:()=>cardsReader('行囊',view.deck),details:(o,b,held)=>itemReader(o,b,held),
    remove:async index=>{if(KGameRules.atLeast(view.rules,13))return act(13,index);await act(13);if(view.phase==='TransformSelect'&&view.choose.kind==='Remove')await act(index);},
    options:(title,options,body)=>showReader(title,p=>{if(body)p.append(el('p',body));for(const o of options)button(o.label,()=>{reader.close();o.run();},p);})});
  G.main={getPointer:()=>pointer,getState:()=>structuredClone(sceneAdapter.state||state||{scene:'title',title:{mode:'reference'}}),getSceneName:()=>sceneAdapter.state?.scene||(state?.combat&&surface.hidden?'combat':'map'),isPaused:()=>busy||reader.open||reportDialog.open,renderNow:()=>draw(),getRafId:()=>0,
    canEndTurn:()=>!busy&&!reader.open&&!reportDialog.open&&!sceneAdapter.active&&!!view?.combat&&!view.combat.selection&&view.actions.includes(view.combat.hand.length),
    getLayoutState:()=>{const s=sceneAdapter.state;return {rewardOverview:!!sceneAdapter.state?.reward?.referenceSpoilsOverview,rewardExtras:s?.reward?.referenceExtras?.length||0,referenceCombat:!sceneAdapter.active&&!!state?.combat,referenceDense:!sceneAdapter.active&&state?.combat?.enemies.length>3,restChoice:s?.rest?.reviewChoice,receiptKind:s?.reviewReceipt?.kind,hasReceipt:!!s?.reviewReceipt,receiptCard:s?.reviewReceipt?.cardName};},queueSceneClick:p=>sceneAdapter.click(p),replaceState:()=>sceneAdapter.cancel()};
  const onboarding=KGameOnboarding({costs:combatCosts,reason:unavailableReason,saveKey:SAVE,shell:document.querySelector('#game-shell'),canvas,card:(c,p)=>cardTile(c,p),enabledByDefault:!!window.KGAME_PRODUCT_MODE&&!saved,getState:()=>sceneAdapter.state||state,selected:()=>selected,guide:onboardingReader,prepared:()=>document.querySelector('#prepared-actions')?.click(),storageError:()=>notice('教学提示的进度暂未保存，可继续行程。'),ready:()=>potion<0&&!busy&&!state?.combat?.inspectPresentation?.progress&&!reader.open&&!reportDialog.open&&!entryMode&&!down&&!pointer.isDown&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.render.journeyMotion.debug().transition&&!state?.combat?.presentation?.pendingScene&&!G.scenes.combat.feedback.isBusy()&&Object.keys(G.render.animations.getActiveCardMoveCardIds('combat','draw_card_move')).length===0});
  const combatChoice=KGameCombatSelection({canvas,battle:combatReader,shell:document.querySelector('#game-shell'),busy:()=>busy,view:()=>view,reading:()=>reader.open||reportDialog.open,act,card:cardTile,name:c=>textCard(c).name,source:s=>{
      // Toolbox and Invoke share number 267 in different catalogs.
      if(s.kind==='GeneratedCardToHand'&&s.source===267&&view.relics.some(r=>r.defId===s.source))
        return {name:item('relics',s.source).name,origin:'旧物'};
      const name=s.source&&cardDefs.has(s.source)?item('cards',s.source).name:'';
      return {name,origin:'正在使出'};
    },details:c=>cardsReader('招式',[c])});
  const combatTools=[['roundPlaque','战况',combatReader]].map(([key,label,open])=>{const n=el('button',null,'combat-tool-hit');n.type='button';n.ariaLabel=label;n.title=label;n.hidden=true;document.querySelector('#game-shell').append(n);n.onclick=()=>{if(!busy&&!reader.open)open();};return{key,node:n};});
  function syncCombatTools(){
    for(const {key,node:n} of combatTools){
      const b=!PRACTICE&&view?.phase==='Combat'?G.scenes.combat.debugGetLayout()[key]:null;
      const visible=!!b&&!sceneAdapter.active&&!G.render.sceneEntry.active()&&!state?.combat?.presentation?.pendingScene;
      n.hidden=!visible;
      if(!visible)continue;
      Object.assign(n.style,{left:b.x/12.8+'%',top:b.y/7.2+'%',width:b.width/12.8+'%',height:b.height/7.2+'%'});
      n.disabled=busy;
      const c=view.combat,card=c.hand[selected];
      let hint='';
      if(!busy&&!c.selection&&!reader.open){
        hint=playLimit(c);
        const alert=document.querySelector('#notice');
        if(hint&&alert.style.display==='block'&&alert.textContent===hint+'。')hint='';
        else if(!hint&&card?.type==='Attack'&&card.damage>0&&!card.firstHits&&view.actions.includes(selected))
          hint='牌面为基础伤害 · 点回合查战况';
      }
      if(n.dataset.hint!==hint){n.dataset.hint=hint;n.ariaDescription=hint;}
    }
  }
  const practice=PRACTICE?KGameBasicPractice({shell:document.querySelector('#game-shell'),canvas,state:()=>state,command:practiceCommand,exit:()=>leavePractice(false),returnLabel:practiceOrigin?'返回流派选择':null}):null;
  function drawWaiting(s,brush){if(!s.referenceWuxia||s.combat.enemies.some(e=>e.hp>0))return;const waiting=s.combat.enemies.map(e=>e.refBuffs.find(b=>b.id==='Reviving'&&b.magnitude>0)).filter(Boolean);const W=G.render.woodcut;waiting.forEach((b,i)=>{const x=990,y=294+i*110,size=window.KGAME_MOBILE?66:58;brush.save();brush.globalAlpha*=.88;brush.beginPath();brush.arc(x,y,size/2,0,Math.PI*2);brush.fillStyle='#29241b';brush.fill();brush.strokeStyle='#ae9672';brush.lineWidth=1.2;brush.stroke();W.text(brush,String(b.magnitude),x,y+9,window.KGAME_MOBILE?31:27,'#d9bd91','center',500,true);W.text(brush,powerName('Reviving'),x,y+size/2+25,window.KGAME_MOBILE?25:21,'#bba889','center',500,true);brush.restore();});}
  // Use the visible playfield, excluding the extended scenery on wide screens.
  // Resize only on a paint pass: changing the backing store clears the frame.
  function fitGameCanvas(){
    const width=canvas.getBoundingClientRect().width;
    if(!width)return;
    // Whole 16 × 9 blocks keep both axes and cached layers at the same density.
    const units=Math.max(80,Math.min(160,Math.round(width*(window.devicePixelRatio||1)/16)));
    const scale=units/80;
    if(canvas.renderScale===scale||KGameSceneHandoff.holdingFrame()||
       (!sceneAdapter.active&&state?.combat?.presentation?.pendingScene))return;
    canvas.logicalWidth=1280;canvas.logicalHeight=720;canvas.renderScale=scale;
    canvas.width=units*16;canvas.height=units*9;
    ctx.setTransform(scale,0,0,scale,0,0);
    // Entry screens are painted on demand, outside the scene renderers.
    if(entryMode)KGameHeritage.repaint();
  }
  function draw(dt=0){
    try{
      if(window.KGAME_PRODUCT_MODE)fitGameCanvas();
      const combatVisible=!!state?.combat&&surface.hidden&&!sceneAdapter.active;

      const stageArt=document.querySelector('#reference-story-stage:not([hidden])>.story-stage-art');
      G.render.worldViewport?.begin(sceneAdapter.state||(combatVisible?state:entryMode==='menu'||entryMode==='styles'?{scene:'entry',entry:entryMode}:{scene:'title',title:{mode:'menu'}}),{picture:!!stageArt});
      if(stageArt)G.render.worldViewport?.picture(stageArt);
      const feedback=G.scenes.combat.feedback;
      const queue=(combatVisible?feedback.getView(state):state)?.referencePrepared;
      preparedActions.update(queue,defectCopy.ui,!!queue&&combatVisible&&(view.character==='defect'||queue.capacity>0),PRACTICE||state?.referencePincer,feedback.activeRoutes?.());
      syncCombatControls(combatVisible?state:null);
      if(sceneAdapter.render(ctx,dt)||!combatVisible){if(regentHelp)regentHelp.hidden=true;return;}
      state.timeMs=performance.now();
      // Hit shake moves the whole fight by whole backing pixels (cached HUD layers stay valid);
      // the dark fill covers the edge it uncovers. Reduced motion never queues a shake.
      const shake=G.scenes.combat.feedback.shakeOffset?.(),density=G.render.canvasUtils.density(ctx);
      const sx=shake?Math.round(shake.x*density)/density:0,sy=shake?Math.round(shake.y*density)/density:0;
      if(sx||sy){ctx.save();ctx.fillStyle='#060708';ctx.fillRect(0,0,1280,720);ctx.translate(sx,sy);}
      try{
        G.scenes.combat.render(state,ctx);drawWaiting(state,ctx);
        const animations=G.render.animations;
        // Pass the battle effects behind the fixed strip, even during camera
        // shake. A card held by the player still travels above the whole scene.
        const mask=state.referencePincer&&animations.hasVisuals('combat')&&!animations.getCardDrag('combat');
        if(mask){
          const b=G.render.referenceComposition.pincerVitals().frame,path=new Path2D();
          path.rect(-sx,-sy,1280,720);path.rect(b.x-sx,b.y-sy,b.width,b.height);
          ctx.save();ctx.clip(path,'evenodd');
        }
        try{animations.render(ctx,'combat');}finally{if(mask)ctx.restore();}
        G.scenes.combat.feedback.renderNumbers?.(ctx);G.render.journeyMotion.render(ctx,state);
      }finally{if(sx||sy)ctx.restore();}
      G.render.journeyMotion.capture();
      drawRegentHelp();
    }catch(e){if(!window.renderFailure){window.renderFailure=e.stack;console.error(e);notice('画面载入失败：'+plainError(e,'请稍后再试。'));}}
  }
  const preparedActions=KGamePreparedActions({open:(q,w)=>{if(busy)return;showReader(modern(view.rules)?readingCopy.prepared.title:w.helpTitle,p=>{
    if(modern(view.rules)){KGameReadingClarity.prepared(p,q,w,plain);return;}
    p.append(el('p',plain(w.queueHelp)),el('p',plain(w.focusHelp)),el('p',w.capacityLabel+' '+q.capacity+' · '+w.focusLabel+' '+q.focus));
    const grid=el('div',null,'prepared-list');
    for(let i=0;i<q.capacity;i++){const o=q.queue[i],part=el('section',null,'prepared-detail');part.dataset.order=String(i+1);part.append(el('h3',(i+1)+' · '+(o?w.orbs[o.type].name:w.emptyLabel)+(i===0?' · '+w.firstLabel:i===q.queue.length-1&&o?' · '+w.lastLabel:'')));
      if(o){const d=w.orbs[o.type];part.append(el('p',w.passiveLabel+' '+o.passive+' · '+d.timing),el('p',plain(d.passiveText).replaceAll('{value}',o.passive)),el('p',w.evokeLabel+' '+o.evoke+' · '+plain(d.evokeText).replaceAll('{value}',o.evoke)));}grid.append(part);
    }p.append(grid);
  });reader.classList.add('prepared-reading');}});
  // Medicine and relics stay visible in a fight; the belt arrives with the other combat controls.
  // Only items painted as single goods have an icon of their own; shared legacy pictures stay as seals.
  const paintedIcon=(group,id)=>{const p=isWuxia()?referenceArt(group,id)?.path:null;return p&&p.includes('/items-20261128/')?p:null;};
  const combatBelt=window.KGameCombatBelt?.({shell:document.querySelector('#game-shell'),item,def:(group,id)=>(group==='relics'?relicDefs:potionDefs).get(id),
    icon:paintedIcon,
    openPotion:i=>potionReader(i),openRelics:()=>relicReader()})||null;
 

  const journeyBar=window.KGameJourneyBar?.({shell:document.querySelector('#game-shell'),belt:combatBelt,
    currency:()=>modern(currentRules())?contentCopy.ui.currencyLabel:'大洋',
    openDeck:()=>{if(!busy&&view)cardsReader('牌组',view.deck);},menu:document.querySelector('#open-pause')})||null;
  const combatControls=[
    {node:document.getElementById('potionbar'),delay:550,duration:280},
    {node:document.getElementById('prepared-actions'),delay:430,duration:300},
    ...(combatBelt?[{node:combatBelt.node,delay:500,duration:280}]:[])
  ];
  function syncCombatControls(combat){
    const entry=G.render.sceneEntry,age=combat?entry.elapsed('combat'):null;
    const exit=combat?G.render.combatDeparture.controlPose(combat):{alpha:1,y:0};
    for(const control of combatControls){
      const {node}=control;
      const arrival=age===null?1:entry.opacity(age,control),alpha=arrival*exit.alpha;
      const offset=(14*(1-arrival)+exit.y)/12.8;
      node.style.opacity=alpha===1?'':String(alpha);
      node.style.translate=offset?'0 '+offset+'cqw':'';
      node.inert=!!combat&&alpha===0;
    }
  }
  let regentHelp;
  function drawRegentHelp(){
    if(!regentHelp){regentHelp=document.createElement('button');regentHelp.id='regent-resource-help';regentHelp.type='button';regentHelp.ariaLabel='余势与主招';Object.assign(regentHelp.style,{position:'absolute',left:'2.8%',top:'68%',width:'10%',height:'max(44px,9%)',zIndex:'4',padding:'0',background:'transparent',border:'0',color:'transparent'});document.querySelector('#game-shell').append(regentHelp);regentHelp.onclick=()=>{if(busy)return;showReader(modern(view.rules)?readingCopy.regent.title:regentCopy.ui.style.name,p=>{if(modern(view.rules)){KGameReadingClarity.resource(p,view.combat,regentCopy.ui);return;}p.append(el('p',regentCopy.ui.starHelp),el('p',regentCopy.ui.forgeHelp));const cards=[...view.combat.hand,...view.combat.draw,...view.combat.discard,...view.combat.exhaust].filter(c=>c.key==='SOVEREIGN_BLADE');for(const c of cards)p.append(el('p',regentCopy.ui.bladeLabel+' · '+regentCopy.ui.bladeDamageLabel+' '+c.damage+' · '+regentCopy.ui.bladeGrowthLabel+' '+c.blade.growth+(c.blade.allEnemies?' · '+regentCopy.ui.bladeAoELabel:'')+(c.blade.blockAfter?' · '+regentCopy.ui.bladeBlockLabel:'')+' · '+(1+c.replay)+'次'));});};}
    regentHelp.hidden=!state?.referenceRegent||!!sceneAdapter.active||!surface.hidden;
  }
  let coveredFrame='';
  function tick(time){
    requestAnimationFrame(tick);
    // An open book covers the playfield. Keep its last frame until resize or
    // return. A move, scene change or ongoing combat feedback must finish first.
    const covered=window.KGAME_PRODUCT_MODE && !busy && (reader.open||reportDialog.open) &&
      !G.scenes.combat.feedback?.isBusy() && !KGameSceneHandoff.holdingFrame();
    const coveredSize=covered?innerWidth+'x'+innerHeight+'@'+devicePixelRatio:'';
    if(!covered)coveredFrame='';
    else if(coveredFrame===coveredSize){lastFrame=time;return;}
    // The artwork and frame must stay registered throughout the local lift.
    const frameInterval=G.render.placeMotion?.active()||G.render.rewardDraftMotion?.active()?15:33;
    if(time-lastFrame<frameInterval)return;
    const dt=lastFrame?Math.min(100,time-lastFrame):33;
    lastFrame=time;
    if(state&&!sceneAdapter.active){
      G.render.animations.update(dt,'combat');
      G.scenes.combat.feedback?.update(dt,state);
      G.render.combatInteraction.update(dt,state);
      G.render.journeyMotion.update(dt,state);
      if(state.combat.presentation.pendingScene&&!G.scenes.combat.feedback.isBusy())state.combat.presentation.transitionMs=Math.max(0,state.combat.presentation.transitionMs-dt);
      updateHover(dt);
    }
    // The veil moves over two complete, stationary frames.
    if(!KGameSceneHandoff.holdingFrame()){
      draw(dt);
      coveredFrame=coveredSize;
    }
    if(!PRACTICE)onboarding.update(time);combatChoice.update(view);syncCombatTools();
    practice?.update(view,!busy&&!reader.open&&!reportDialog.open&&!entryMode&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.scenes.combat.feedback.isBusy());
  }
  requestAnimationFrame(tick);
  function updateHover(dt){
    if(!state?.combat)return;
    const hit=!busy&&!down&&!reader.open&&surface.hidden&&pointer.type==='mouse'&&selected<0?G.scenes.combat.getHandCardAtPoint(state,pointer):null;
    const id=hit?.id||hit?.card?.id||null;
    if(id!==hoverId){hoverId=id;hoverElapsed=0;}else hoverElapsed+=dt;
    const shown=id&&hoverElapsed>=550, p=state.combat.inspectPresentation;
    state.combat.inspectCardId=shown?id:null;state.combat.hoverCardId=id;
    if(shown&&p.cardId!==id){p.cardId=id;p.progress=0;}
    // Count just the part of the first frame after the 550 ms threshold.
    const opening=Math.min(dt,Math.max(0,hoverElapsed-550));
    p.targetVisible=!!shown;p.progress=Math.max(0,Math.min(1,p.progress+(shown?opening/190:-dt/140)));
    if(!p.progress&&!shown)p.cardId=null;
  }
  // Aimed medicine stays visible until it is used or explicitly superseded.
  const aim=el('div'),aimLabel=el('span');
  aim.id='potion-target';aim.hidden=true;aimLabel.setAttribute('role','status');aim.append(aimLabel);
  const stopAim=button('取消',()=>{cancelPotion();canvas.focus({preventScroll:true});},aim);
  stopAim.id='potion-cancel';document.querySelector('#game-shell').append(aim);
  function cancelPotion(){
    if(potion>=0)clearCombatCursor();
    potion=-1;aim.hidden=true;
  }
  function aimPotion(slot,name){
    clearCombatCursor();cancelCardPress();selected=-1;makeState();
    potion=slot;aimLabel.textContent=name+' · 点选对手';aim.hidden=false;
    canvas.focus({preventScroll:true});
  }
  const contains=(b,p)=>p.x>=(b.hitX??b.x)&&p.x<=(b.hitX??b.x)+(b.hitWidth??b.width)&&p.y>=(b.hitY??b.y)&&p.y<=(b.hitY??b.y)+(b.hitHeight??b.height);
  function coords(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*1280/r.width,y:(e.clientY-r.top)*720/r.height,type:e.pointerType||'mouse',isDown:e.buttons>0};}
  // Only the pointer that began a press can move or release that card.
  function handIndex(hit){
    return hit?state.combat.hand.findIndex(c=>c.id===(hit.id||hit.card?.id)):-1;
  }
  function enemyAt(point){
    return G.scenes.combat.getEnemyLayoutBoxes(state).find(b=>b.enemy.hp>0&&contains(b,point));
  }
  // The cursor is presentation state. Only play(), act() or the existing
  // medicine buttons can send a move. Keep original enemy indices after a KO.
  const combatCursor=el('div',null,'combat-key-focus'),cursorLabel=el('span');
  combatCursor.hidden=true;
  combatCursor.setAttribute('role','status');
  combatCursor.append(cursorLabel);
  document.querySelector('#game-shell').append(combatCursor);
  const onTarget=()=>pointer.type==='keyboard'&&Number.isInteger(pointer.enemyIndex);
  function clearCombatCursor(){
    combatCursor.hidden=true;
    if(pointer.type==='keyboard')pointer={x:-999,y:-999,type:'mouse',isDown:false};
  }
  function keyboardBox(box,index,enemy,label){
    if(!box)return;
    canvas.focus({preventScroll:true});
    pointer={type:'keyboard',isDown:false,x:box.x+box.width/2,y:box.y+box.height*.45,
      enemyIndex:enemy?index:undefined};
    combatCursor.dataset.kind=enemy?'enemy':'hand';
    combatCursor.dataset.index=String(index);
    Object.assign(combatCursor.style,{left:box.x/12.8+'%',top:box.y/7.2+'%',
      width:box.width/12.8+'%',height:box.height/7.2+'%',
      transform:enemy?'none':'rotate('+box.rotation+'rad) scale('+box.scale+')'});
    combatCursor.hidden=false;
    cursorLabel.textContent=label;
  }
  function chooseHand(index){
    const card=view.combat.hand[index];
    if(!card)return;
    cancelPotion();selected=index;makeState();
    const box=G.scenes.combat.getHandLayoutBoxes(state).find(b=>b.index===index);
    const label=['第 '+(index+1)+' 张',textCard(card).name,...combatCosts(card)];
    if(card.bound)label.push('受缚');
    if(!view.actions.includes(index))label.push(unavailableReason(card));
    else if(playLimit(view.combat,card))label.push(playLimit(view.combat,card));
    keyboardBox(box,index,false,label.join('，'));
  }
  function chooseOpponent(step=0){
    const boxes=G.scenes.combat.getEnemyLayoutBoxes(state).filter(b=>b.enemy.hp>0)
      .sort((a,b)=>a.x-b.x||a.y-b.y);
    if(!boxes.length)return;
    const prior=boxes.findIndex(b=>b.enemy.refIndex===pointer.enemyIndex);
    const at=prior<0?(step<0?boxes.length-1:0):(prior+step+boxes.length)%boxes.length;
    const box=boxes[at],index=box.enemy.refIndex,e=view.combat.enemies[index];
    keyboardBox(box,index,true,'对手 '+(at+1)+'，'+box.enemy.name+'，气血 '+e.hp+'，架势 '+e.block+(box.enemy.aimHit?'，'+box.enemy.aimHit:''));
  }
  function showKeyboardPotion(slot){
    potionReader(slot);
    const use=readerBody.querySelector('.potion-entry:not([hidden]) .potion-use:enabled');
    (use||readerBody.querySelector('.potion-slot[aria-pressed="true"]'))?.focus({preventScroll:true});
  }
  reader.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
       !reader.classList.contains('potion-reading')||!view?.combat||!view.potions.length||
       !['ArrowLeft','ArrowRight'].includes(e.key))return;
    const current=readerBody.querySelector('.potion-slot[aria-pressed="true"]');
    if(!current)return;
    e.preventDefault();e.stopPropagation();
    const count=view.potions.length;
    showKeyboardPotion((Number(current.dataset.potionTab)+(e.key==='ArrowLeft'?-1:1)+count)%count);
  });
  function readHeld(){
    if(!down||busy||reader.open||sceneAdapter.active||!view?.combat||view.combat.selection)return;
    const prior=down,index=handIndex(prior.card),foe=prior.foe;
    if(index<0&&!foe)return;
    cancelCardPress();
    readerOpeningHold=true;
    // Looking at a different card is a preview. A short press still switches
    // from a targeted potion to the new card, as does the start of a drag.
    if(index>=0){
      if(prior.potion>=0&&view.potions[prior.potion])
        aimPotion(prior.potion,item('potions',view.potions[prior.potion]).name);
      cardsReader('招式',[view.combat.hand[index]]);
    }else enemyReader(foe.enemy.refIndex);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(down||e.button!==0&&e.pointerType!=='touch')return;
    G.audio.handleUserGesture();
    if(sceneAdapter.active||!view?.combat||view.combat.selection||busy||reader.open)return;
    clearCombatCursor();
    pointer=coords(e);
    const card=G.scenes.combat.getHandCardAtPoint(state,pointer);
    const foe=!card&&!G.render.statusIcons?.find?.(pointer)&&enemyAt(pointer);
    down={...pointer,pointerId:e.pointerId,selected,potion,card,foe,at:performance.now()};
    canvas.setPointerCapture(e.pointerId);
    if(card){
      cancelPotion();
      const index=handIndex(card);
      if(index>=0){
        selected=index;makeState();
        const b=card.box,c=state.combat.hand[index];
        G.render.animations.beginCardDrag('combat',{cardId:c.id,card:{...c,artRole:'combat'},originX:b.x,originY:b.y,width:b.width,height:b.height,pointerX:pointer.x,pointerY:pointer.y,offsetX:pointer.x-b.x,offsetY:pointer.y-b.y});
      }
    }
    if(card||foe)hoverTimer=setTimeout(readHeld,600);
  });
  canvas.addEventListener('pointermove',e=>{if(down&&e.pointerId!==down.pointerId)return;if(pointer.type==='keyboard')clearCombatCursor();pointer=coords(e);if(down){G.render.animations.updateCardDrag(pointer);if(Math.hypot(pointer.x-down.x,pointer.y-down.y)>12){if(down.card&&!down.lifted){down.lifted=true;G.audio.playUiCue('lift');}
      clearTimeout(hoverTimer);state.combat.inspectCardId=null;state.combat.inspectPresentation.targetVisible=false;}}});
  canvas.addEventListener('pointerleave',()=>{if(!down&&pointer.type!=='keyboard')pointer={x:-999,y:-999,type:'mouse',isDown:false};});
  function cancelCardPress(){
    const prior=down;down=null;pointer.isDown=false;clearTimeout(hoverTimer);G.render.animations.clearCardDrag('combat');
    if(prior?.card&&!busy&&view?.combat&&!sceneAdapter.active&&selected!==prior.selected){
      selected=prior.selected;makeState();
    }
  }
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
    if(e.pointerId===down?.pointerId)cancelCardPress();
  });
  window.addEventListener('blur',()=>{spaceHeld=false;clearCombatCursor();cancelCardPress();cancelPotion();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearCombatCursor();cancelCardPress();cancelPotion();}});
  canvas.addEventListener('pointerup',e=>{if(down?.pointerId!==e.pointerId||e.button!==0&&e.pointerType!=='touch')return;clearTimeout(hoverTimer);pointer=coords(e);if(busy){down=null;return;}
    const prior=down;down=null;
    const a=G.render.animations,dragged=a.getCardDrag('combat');
    if(sceneAdapter.active||!view?.combat||view.combat.selection||reader.open||!prior||G.render.statusIcons?.consume?.()){a.clearCardDrag('combat');return;}
    if(!dragged?.dragging||potion>=0)a.clearCardDrag('combat');
    const c=view.combat,L=G.scenes.combat.debugGetLayout();
    const enemyBoxes=G.scenes.combat.getEnemyLayoutBoxes(state);
    if(dragged?.dragging&&contains(L.endTurn,pointer)){
      a.clearCardDrag('combat');selected=prior.selected;makeState();return;
    }
    if(!prior.card&&contains(L.endTurn,prior)&&!contains(L.endTurn,pointer)){
      a.clearCardDrag('combat');return;
    }
    if(potion<0&&dragged?.dragging){
      const index=state.combat.hand.findIndex(card=>card.id===dragged.cardId),shown=state.combat.hand[index];
      const drop=G.render.combatInteraction.targetState(state,enemyBoxes,pointer,dragged.cardId)?.target;
      if(drop&&view.actions.includes(index)){act(index,drop.enemy?.refIndex??-1,a.cardDragPose(dragged));return;}
      a.clearCardDrag('combat');
      selected=prior.selected;makeState();
      if(shown)rejectCard(index);
      return;
    }
    // An exposed hand card wins over the enlarged band of an enemy behind it.
    // Lifting a card can shift the fan beneath a stationary finger.
    const releasedCard=prior.card&&Math.hypot(pointer.x-prior.x,pointer.y-prior.y)<20
      ?prior.card:G.scenes.combat.getHandCardAtPoint(state,pointer);
    const target=!releasedCard&&enemyBoxes.find(b=>b.enemy.hp>0&&contains(b,pointer));
    if(potion>=0){
      const slot=potion;cancelPotion();
      if(target&&contains(target,prior))act(c.hand.length+1+slot,target.enemy.refIndex);
      return;
    }
    if(selected>=0&&target&&c.hand[selected]?.target==='AnyEnemy'){play(selected,target.enemy.refIndex);return;}
    if(target&&!prior?.card){rememberReaderClick(e);enemyReader(target.enemy.refIndex);return;}
    // Never convert a card press, a drag cancellation or a release from outside into a turn.
    if(!prior.card&&!releasedCard&&contains(L.endTurn,prior)&&contains(L.endTurn,pointer)){
      act(c.hand.length);return;
    }
    if(prior.card&&!releasedCard){selected=prior.selected;makeState();return;}
    if(!prior.card&&contains(L.endTurn,prior))return;
    if(contains(L.drawPile,pointer)){rememberReaderClick(e);cardsReader('抽牌堆 · 未按抽取顺序排列',c.draw);return;}
    if(contains(L.discardPile,pointer)){rememberReaderClick(e);cardsReader('弃牌堆',c.discard);return;}
    // 战况 opens from the round plaque (旧物 from the belt's relics; the two plaques are retired).
    if(L.roundPlaque&&contains(L.roundPlaque,pointer)){rememberReaderClick(e);combatReader();return;}
    if(!prior.card&&!releasedCard&&selected>=0&&Math.hypot(pointer.x-prior.x,pointer.y-prior.y)<20){
      selected=-1;makeState();return;
    }
    const index=handIndex(releasedCard);
    if(index>=0){
      if(prior.selected===index&&c.hand[index].target!=='AnyEnemy'&&Math.hypot(pointer.x-prior.x,pointer.y-prior.y)<20)
        play(index,-1);
      else{
        selected=index;makeState();
        if(view.actions.includes(index))G.audio.playUiCue('lift');else rejectCard(index);
      }
    }
  });
  canvas.addEventListener('contextmenu',e=>{
    e.preventDefault();
    if(busy||reader.open||sceneAdapter.active||!view?.combat||view.combat.selection)return;
    if(down){if(!down.lifted)readHeld();return;}
    const point=coords(e),index=handIndex(G.scenes.combat.getHandCardAtPoint(state,point));
    if(index>=0){cardsReader('招式',[view.combat.hand[index]]);return;}
    const foe=enemyAt(point);
    if(foe)enemyReader(foe.enemy.refIndex);
    else if(selected>=0)cardsReader('招式',[view.combat.hand[selected]]);
  });
  function handleBack(){
    const era=document.querySelector('dialog.era-film[open],dialog.era-paper[open]');
    if(era){
      // The ending's cancel handler keeps the painting until the ledger opens.
      if(!era.inert&&era.dispatchEvent(new Event('cancel',{cancelable:true})))era.close();
      return true;
    }
    const exchange=document.querySelector('#last-exchange[open]');
    if(exchange){exchange.close();return true;}
    if(reportDialog.open){reportDialog.close();return true;}
    if(reader.open){closeReader();return true;}
    if(busy)return false;
    if(sceneAdapter.cancel()){G.audio.playUiCue('return');return true;}
    if(entryMode==='styles'){G.audio.playUiCue('return');mainMenu();return true;}
    if(!view)return false;
    if(view.combat&&onTarget()&&potion<0){
      if(selected>=0)chooseHand(selected);else clearCombatCursor();
      return true;
    }
    if(view.combat&&(selected>=0||potion>=0)){
      down=null;clearTimeout(hoverTimer);G.render.animations.clearCardDrag('combat');
      clearCombatCursor();selected=-1;cancelPotion();makeState();
    }else pauseMenu();
    return true;
  }
  KGameHost.onBack=handleBack;
  let spaceHeld=false;
  document.addEventListener('keyup',e=>{if(e.code==='Space')spaceHeld=false;},true);
  document.addEventListener('keydown',e=>{
    const space=e.code==='Space',repeated=space&&(spaceHeld||e.repeat);
    if(space)spaceHeld=true;
    if(e.defaultPrevented||reader.open||reportDialog.open||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Escape'&&e.repeat){e.preventDefault();return;}
    if(e.key==='Escape'&&handleBack()){e.preventDefault();return;}
    if(sceneAdapter.active||view?.phase!=='Combat'||!view.combat||view.combat.selection||busy||document.querySelector('dialog[open]'))return;
    if(e.target instanceof Element&&e.target.closest('button, input, select, textarea, a[href], [contenteditable]'))return;
    if(space){e.preventDefault();if(!repeated&&!down)act(view.combat.hand.length);return;}
    if(down)return;
    const key=e.key.toLowerCase(),hand=view.combat.hand;
    if(!/^[0-9]$/.test(key)&&!['arrowleft','arrowright','arrowup','arrowdown','enter','p','i','b'].includes(key))return;
    e.preventDefault();
    if(e.repeat&&!key.startsWith('arrow'))return;
    if(/^[0-9]$/.test(key)){chooseHand(key==='0'?9:Number(key)-1);return;}
    if(key==='arrowup'){chooseOpponent();return;}
    if(key==='arrowdown'){chooseHand(Math.max(0,selected));return;}
    if(key==='arrowleft'||key==='arrowright'){
      const step=key==='arrowleft'?-1:1;
      if(onTarget()||potion>=0)chooseOpponent(step);
      else if(hand.length)chooseHand(selected<0?(step<0?hand.length-1:0):(selected+step+hand.length)%hand.length);
      return;
    }
    if(key==='b'){combatReader();return;}
    if(key==='p'){showKeyboardPotion();return;}
    if(key==='i'){
      if(onTarget())enemyReader(pointer.enemyIndex);
      else if(potion>=0)combatReader();
      else if(hand.length)cardsReader('招式',[hand[Math.max(0,selected)]]);
      return;
    }
    if(potion>=0){
      if(!onTarget()){chooseOpponent();return;}
      act(hand.length+1+potion,pointer.enemyIndex);
      return;
    }
    if(selected>=0&&hand[selected].target==='AnyEnemy'){
      if(!view.actions.includes(selected)){rejectCard(selected);return;}
      if(!onTarget()){chooseOpponent();return;}
      play(selected,pointer.enemyIndex);
    }else if(onTarget())enemyReader(pointer.enemyIndex);
    else if(selected>=0)play(selected,-1);
    else chooseHand(0);
  });
  function rejectCard(index){
    const card=view.combat.hand[index],shown=state.combat.hand[index];
    const blocked=!view.actions.includes(index),energy=!card.x&&card.cost>view.combat.energy;
    G.audio.playUiCue('reject');
    G.render.combatInteraction.reject(state,shown,!blocked?'target':energy?'energy':'rule');
    if(blocked)notice(unavailableReason(card));
  }
  function play(i,target){
    if(!view.actions.includes(i)){rejectCard(i);return;}
    act(i,target);
  }
  async function finishCombatFeedback(){
    await new Promise(resolve=>{const frame=()=>{
      if(!G.scenes.combat.feedback.isBusy())resolve();
      else if(document.hidden){G.scenes.combat.feedback.clear();resolve();}
      else requestAnimationFrame(frame);
    };requestAnimationFrame(frame);});
  }
  async function leaveCombat(next,spoilsReady){
    // Keep the win mark up if the street or the reward slips still need time.
    // The request already ran alongside the last strike.
    const ready=spoilsReady?null:prepareScene(next);
    if(spoilsReady){
      let timer;
      try{
        // An unavailable file must not trap the player on the victory screen.
        await Promise.race([spoilsReady,new Promise(resolve=>{timer=setTimeout(resolve,3500);})]);
      }finally{clearTimeout(timer);}
    }
    const result=state?.combat?.result;
    const defeat=window.KGAME_PRODUCT_MODE&&result==='defeat';
    if((result==='victory'||defeat)&&!document.hidden&&!KGameSceneHandoff.reduced()){
      if(defeat)await G.render.victoryMark?.prepareDefeat();
      const duration=defeat?G.render.combatDeparture.defeatDuration:520;
      state.combat.presentation={pendingScene:defeat?'defeat':'reward',transitionMs:duration};
      await new Promise(resolve=>{const frame=()=>{
        if(!state?.combat?.presentation.transitionMs||document.hidden||KGameSceneHandoff.reduced())resolve();
        else requestAnimationFrame(frame);
      };requestAnimationFrame(frame);});
    }
    await ready;
  }
  function rememberShop(v){
    if(!['Shop','FakeMerchant'].includes(v.phase))return;
    const key=[v.seed,v.act,v.floor,v.phase].join(':'),stock=v.phase==='Shop'?v.shop:{cards:[],relics:v.fakeMerchant.stock,potions:[]};
    if(shopStock?.key!==key)shopStock={key,cards:[],relics:[],potions:[]};
    for(const group of ['cards','relics','potions'])shopStock[group]=(stock[group]||[]).map((entry,i)=>entry||shopStock[group][i]||null);
  }
  // Optional UI provenance. It never enters the rule engine or invents old history.
  function eventOption(v,definition,action){
    if(v.eventInfo?.key==='THE_FUTURE_OF_POTIONS'){
      const id=action<3?v.potions.filter(Boolean)[action]:null;
      return id?definition?.options?.find(o=>o.id==='POTION_'+String(potionDefs.get(id)?.rarity||'').toUpperCase()):null;
    }
    // 五方讲席 seats three of four schools; offer holds them as indices into the rules' pool order
    // (RunNonCombatEffects.ColorfulPhilosopherPoolOrder), so choice i is offer[i], not the i-th seat in the copy.
    // offerKeys names the school each seat really teaches (the empty one is filled); prefer it.
    // Action 3 is the plain exit (eventScreen names it 离开). The copy's fourth entry is a seat
    // (REGENT), not the exit, so the exit gets no text instead of a seat's line.
    if(v.eventInfo?.key==='COLORFUL_PHILOSOPHERS'){
      if(action>=3)return null;
      const id=v.eventInfo.offerKeys?.[action]||['NECROBINDER','REGENT','SILENT','DEFECT'][v.eventInfo.offer?.[action]],o=id&&definition?.options?.find(o=>o.id===id);
      if(o)return o;
    }
    return definition?.options?.filter(o=>!/(?:^|_)LOCKED$/.test(o.id||''))[action];
  }
  // Defeat writes the CURRENT act for the NEXT attempt. A ledger or an
  // unread chapter from this attempt must retain the earlier handoff.
  function storyView(v){
    if(v?.phase!=='Complete'||v.won||!v.continuity)return v;
    return {...v,continuity:{...v.continuity,
      retryAct:Math.min(3,C.carryField(initialContinuity,'retryact')||0),
      replay:!!C.carryField(initialContinuity,'caseclosed')}};
  }
  // One victory unlocks two consecutive chapters. While the first is on
  // screen, neither pause reader should describe the second as accomplished.
  function readerView(){
    const v=storyView(view),c=v.continuity;
    const current=c.milestones.findIndex(id=>!storyReads.includes(id));
    if(current<0)return v;
    return {...v,readingPassage:c.milestones[current],
      continuity:{...c,milestones:c.milestones.slice(0,current+1)}};
  }
  function storyKey(v=view){return hasContinuity(v)&&v.continuity.storyFloor===v.floor?v.continuity.activeStory:'';}
  function eventCopy(key,story=storyKey()){
    const entry=C.event(continuityCopy,copy.events?.[key],story,view?.continuity?.facts);
    const body=modern(view?.rules)?contentCopy.paragraphs?.[story||key]:null;
    return body?{...entry,body}:entry;
  }
  function eventChoiceArt(v){
    if(v.phase!=='TransformSelect'||v.choose.rest||!eventOrigin||v.act!==eventOrigin.act||v.floor!==eventOrigin.floor)return;
    const {key,story}=eventOrigin;
    return (modern(v.rules)&&contentArt.events?.[key]?.path)||
      (story?KGameStoryStage.eventArts[C.eventId(story)]:G.render.journeyStory.placeFor?.(key));
  }
  function rememberEvent(before,after,action){
    const key=before.eventInfo?.key,definition=action<1000&&before.phase==='Event'&&!isEventResult(before)&&eventCopy(key,storyKey(before));
    if(definition&&(!eventOrigin||eventOrigin.key!==key||eventOrigin.floor!==before.floor)){
      const option=eventOption(before,definition,action);
      eventOrigin={key,...(hasContinuity(before)?{story:storyKey(before)}:{}),act:before.act,floor:before.floor,option:action===3?null:option?.id,before:structuredClone(Object.fromEntries(['hp','maxHp','gold','deck','relics','potions'].map(k=>[k,before[k]])))};
    }
    if(eventOrigin&&(after.act!==eventOrigin.act||after.floor!==eventOrigin.floor||['Map','Complete'].includes(after.phase)))eventOrigin=null;
  }
  function burdenReceipt(before=eventOrigin?.before,after=view){
    if(!before||!KGameRules.atLeast(after.rules,14))return '';
    const seen=new Set(),lines=[];
    for(const c of after.deck){
      if(seen.has(c.id)||!(c.type==='Curse'||c.key==='SPORE_MIND'))continue;
      seen.add(c.id);
      const count=deck=>deck.filter(o=>o.id===c.id).length,n=count(after.deck)-count(before.deck);
      if(n>0)lines.push('已入组 · '+textCard(c).name+' × '+n);
    }
    return lines.join('　');
  }
  function eventGoods(){
    const before=eventOrigin?.before,goods=[];
    if(before){
      const previous=before.potions.filter(Boolean);for(const id of view.potions.filter(Boolean)){const at=previous.indexOf(id);if(at>=0)previous.splice(at,1);else goods.push(sceneAdapter.good('potions',id,-1));}
      const owned=before.relics.map(r=>r.defId);
      for(const r of view.relics){const at=owned.indexOf(r.defId);if(at>=0)owned.splice(at,1);else goods.push(sceneAdapter.good('relics',r.defId,-1));}
    }
    return goods;
  }
  const isEventResult=v=>v.phase==='Event'&&(v.eventInfo.id<0||v.actions.length===1&&v.actions[0]===3);
  function eventResult(){
    // Use the committed event delta, not an inventory comparison after the
    // player has used or discarded another bottle on the receipt screen.
    const settled=view.eventInfo.settlement;
    if(settled?.trade){
      // A later use/discard on this screen is not part of the bargain.
      const entry=eventCopy(settled.key,''),offer=eventOption({eventInfo:settled},entry,settled.action);
      const price=settled.paid,lines=[];
      const choice=price!=null?'实付 '+price+' 铜钱':
        '交出「'+(settled.relic?item('relics',settled.relic):item('potions',settled.potion)).name+'」';
      const goods=settled.received.map(id=>sceneAdapter.good('relics',id,-1));
      for(const id of settled.received)lines.push('获得旧物 '+item('relics',id).name);
      for(const [key,label] of [['hp','气血'],['maxHp','气血上限'],['gold','铜钱']]){
        const value=settled.gains[key];
        if(value)lines.push(label+' '+(value>0?'+':'')+value);
      }
      const body=settled.key==='RELIC_TRADER'?'老汉收下你的旧物，揭开黑布，把换来的东西交给你。':
        price===0?'你身无分文。老叟还是把脚边那件东西给了你。':entry.results?.[offer?.id]||'';
      sceneAdapter.result(view,{eventKey:settled.key,title:entry.name,choice,body,lines,goods,next:()=>act(3)});
      return;
    }
    if(settled&&!eventOrigin?.story){
      const entry=eventCopy(settled.key,''),option=entry.options.find(o=>o.id===settled.option);
      const lines=[];
      if(settled.option==='SHATTER'){
        const {copies,curses}=settled;
        lines.push('整副复制 · '+copies+' → '+(2*copies+curses)+' 张','另添「'+copy.cards.BAD_LUCK.name+'」× '+curses);
      }else lines.push('损失 '+item('potions',settled.potion).name+' · 第 '+(settled.slot+1)+' 格');
      const gains=[];
      for(const [key,label] of [['hp','气血'],['maxHp','气血上限'],['gold','铜钱']]){
        const delta=settled.gains[key];
        if(delta)gains.push(label+' '+(delta>0?'+':'')+delta);
      }
      if(gains.length)lines.push(gains.join('　'));
      sceneAdapter.result(view,{eventKey:settled.key,title:entry.name,choice:settled.option==='LIFT'?'负囊举石':option.name,
        body:entry.results?.[settled.option]||'',lines,goods:[],next:()=>act(3)});
      return;
    }
    const origin=eventOrigin,entry=origin&&eventCopy(origin.key,origin.story||''),before=origin?.before,goods=eventGoods();
    const cardLines=isWuxia()&&modern(view.rules)?C.eventCardLines(origin,view.deck):null;
    const lines=(before?receipt(before,view,cardLines):lastReceipt).split('\n').filter(Boolean);
    const rescues=view.eventInfo.rescues||[];
    if(rescues.length){
      const i=lines.findIndex(l=>/^气血 [+-]/.test(l));
      if(i>=0)lines.splice(i,1);
      lines.unshift(...rescues.map(r=>'受伤 −'+r.loss+' · 消耗'+(r.tail?item('relics',r.tail):item('potions',r.potion)).name+'，恢复至 '+r.remaining));
      if(rescues.at(-1).remaining!==view.hp)lines.push('现有气血 '+view.hp+' / '+view.maxHp);
    }
    const option=entry?.options?.find(o=>o.id===origin?.option);
    const skippedStory=origin?.story&&origin.option===null;
    let choice=option?.name||'',deed=origin&&!origin.story?option?.text||'':'';
    let body=skippedStory?continuityCopy.events[origin.story]?.skipResult:entry?.results?.[origin?.option]||'';
    if(origin?.story&&hasContinuity()){
      const rows=origin.story.startsWith('root:')?view.continuity.facts:view.continuity.echoes;
      const record=rows.find(x=>x.act===origin.act&&x.floor===origin.floor&&(x.key||'root:'+x.chain)===origin.story);
      const note=C.receiptText(record);
      if(record){
        choice=C.choiceName(record,choice);
        // Keep the full account for the journal. Here the player just heard it.
        if(record.receipt?.kind==='study'&&record.receipt.closed&&record.receipt.taken){
          if(!record.support&&record.choice===0)body='你照着封底的批注练了一遍。';
        }else body=C.agreement(record)||body;
      }
      if(note){
        const r=record.receipt;
        if(r.kind==='potion'){
          // Inventory differences include bottles drunk, dropped or replaced
          // after a pickup. The receipt gives the quantity, so describe each medicine once.
          for(let i=goods.length-1;i>0;i--){
            const g=goods[i];
            if(g.group==='potions'&&goods.findIndex(item=>item.id===g.id)<i)goods.splice(i,1);
          }
          for(let i=lines.length-1;i>=0;i--)if(lines[i].startsWith('获得 '))lines.splice(i,1);
        }else if(r.kind==='card'){
          const name=r.item&&item('cards',r.item).name;
          for(let i=lines.length-1;i>=0;i--)if(name&&lines[i].startsWith('获得 '+name))lines.splice(i,1);
        }
        lines.unshift(note);
      }
    }
    // eventOrigin is the first decision. For repeatable encounters the final move is
    // already in the replay, including after a reload. Never commit a second history.
    const last=actions.findLast(x=>x.action<1000)?.action;
    if(origin&&!origin.story&&isWuxia()){
      const current=KGameRules.atLeast(view.rules,14);
      if(current&&origin.key==='RELIC_TRADER'){
        // Settled trades returned above. A bare proceed on an empty stall
        // is not the first swap, even though both use action zero.
        choice=origin.option===null?'离开':'收手';
        body='你收好随身物件，出了鬼市。';deed='';
      }else if(current&&origin.key==='WAR_HISTORIAN_REPY'){
        // Origin records the FIRST door. A player may open both, or leave
        // every item in an opened chest. Only the actual goods belong below.
        const keys=deck=>deck.filter(c=>c.key==='LANTERN_KEY').length;
        const spent=keys(before.deck)-keys(view.deck);
        const first=origin.option;
        choice=spent===2?'打开铁笼与木箱':
          spent===1&&first==='UNLOCK_CAGE'?'打开铁笼':
          spent===1&&first==='UNLOCK_CHEST'?'打开木箱':
          spent===0&&first===null?'离开':'';
        body=spent===1&&first==='UNLOCK_CAGE'?entry.results.UNLOCK_CAGE:'';
        deed='';
      }else if(origin.key==='ROUND_TEA_PARTY'){
        if(last===3||origin.option===null){
          choice='离开';body=entry.results.LEAVE;deed='';
        }else if(origin.option==='PICK_FIGHT'){
          choice=copy.ui.eventPages['ROUND_TEA_PARTY:later'].options[0].name;
          // The price is paid before pickup. Its net effect can be smaller or
          // even positive. A max-HP increase is not necessarily the heal amount.
          const pickup=view.hp-(rescues.at(-1)?.remaining??(before.hp-11));
          const hpLine=lines.findIndex(s=>/^气血 [+-]/.test(s));
          if(!rescues.length)lines.splice(Math.max(0,hpLine),hpLine<0?0:1,'受伤 −11 气血'+(pickup?'　拾取后气血 '+(pickup>0?'+':'')+pickup:''));
        }
      }else if(origin.key==='ENDLESS_CONVEYOR'&&view.eventInfo.page>0){
        const count=view.eventInfo.page,cost=count*40;
        choice='起身离席';deed='';
        body=(['','一','两','三','四','五','六','七','八','九','十'][count]||count)+'碟菜，共花 '+cost+' 文。';
        const paid=lines.indexOf('铜钱 -'+cost);
        if(paid>=0)lines.splice(paid,1);
        const coins=lines.findIndex(s=>s.startsWith('铜钱 '));
        if(coins>=0)lines[coins]=lines[coins].replace('铜钱 ','铜钱净变动 ');
        if(before&&view.gold===before.gold)lines.push('铜钱收支持平');
        const life=lines.findIndex(s=>/^气血 [+-]/.test(s));
        if(before&&life>=0)lines[life]='气血　'+before.hp+' → '+view.hp;
      }else if(origin.key==='TABLET_OF_TRUTH'&&origin.option==='DECIPHER_1'){
        if(last===1||last===3)choice=view.eventInfo.page>=4?'收拳离开':'就此作罢';
        if(cardLines?.[0]==='牌组中的招式没有变化。')body='你收了拳，默默离开石碑。';
        else if(view.eventInfo.page>=4)body='你背对石碑，把这套拳从头到尾打了一遍。';
        else if(view.eventInfo.page>1)body='你背对石碑，把刚学的几式连起来打了一遍。';
        deed='';
        const cost=lines.findIndex(s=>s.startsWith('气血上限 -'));
        if(before&&cost>=0){
          lines.splice(cost,1);
          lines.push('气血上限　'+before.maxHp+' → '+view.maxHp);
        }
      }else if(origin.key==='SUNKEN_TREASURY'&&origin.option==='SECOND_CHEST'){
        deed='';
        const name=copy.cards.GREED.name,at=lines.indexOf('获得 '+name);
        if(at>=0)lines[at]='负担牌　'+name+' × 1';
      }else if((origin.option===null&&['TABLET_OF_TRUTH','AROMA_OF_CHAOS'].includes(origin.key))||
        (last===3&&['TRIAL','SLIPPERY_BRIDGE','COLOSSAL_FLOWER','ENDLESS_CONVEYOR','DOLL_ROOM'].includes(origin.key))){
        choice='离开';body=deed='';
      }else if(origin.key==='SLIPPERY_BRIDGE'&&last===0){
        choice=entry.options[0].name;body=entry.results.OVERCOME;
      }else if(['AROMA_OF_CHAOS','TABLET_OF_TRUTH','ENDLESS_CONVEYOR'].includes(origin.key)){
        if(origin.key==='ENDLESS_CONVEYOR'&&cardLines?.[0]==='牌组中的招式没有变化。')body='你站在灶旁，一直看到厨子收了刀。';
        deed='';
      }
      if(before){
        for(const [kind,old,now] of [['relics',before.relics.map(r=>r.defId),view.relics.map(r=>r.defId)],['potions',before.potions.filter(Boolean),view.potions.filter(Boolean)]]){
          // Making room in a full belt is not part of a meal or a key price.
          if(current&&kind==='potions'&&['ENDLESS_CONVEYOR','WAR_HISTORIAN_REPY'].includes(origin.key))continue;
          if(kind==='potions')for(const r of rescues){const i=old.indexOf(r.potion);if(i>=0)old.splice(i,1);}
          for(const id of old){const at=now.indexOf(id);if(at>=0)now.splice(at,1);else lines.push('交出 '+item(kind,id).name);}
        }
      }
    }
    if(!lines.length)lines.push('气血 '+view.hp+' / '+view.maxHp,'铜钱 '+view.gold+' · 招式 '+view.deck.length+' 张');
    sceneAdapter.result(view,{context:origin?.story,eventId:origin?.story?C.eventId(origin.story):null,eventKey:origin&&!origin.story?origin.key:null,title:entry?.name||'此事已了',choice,deed,body,lines,goods,next:()=>act(view.actions.includes(3)?3:view.actions[0])});
  }
  function persist(){
    if(PRACTICE){savePractice();return;}
    journal.save({schema:1,...(SAMPLE?{sample:SAMPLE}:{}),rules:view.rules||LEGACY,character:view.character,seed:view.seed,...(view.ascension?{ascension:view.ascension}:{}),actions,seenActs,routeVisits,nemesis,shopStock,eventOrigin,receipt:lastReceipt,...(hasContinuity()?{initialContinuity,storyReads}:{}),updatedAt:new Date().toISOString()},view);
    syncJournal();
  }
  // Even before the first successful write the latest confirmed engine state can
  // be exported. Pending state survives closing the menu and subsequent moves.
  function syncJournal(){
    saved=journal.current;
    savedEnded=journal.ended;
    let badge=document.querySelector('#save-warning');
    if(!journal.stage){badge?.remove();return;}
    if(!badge){
      badge=button('',()=>{if(!busy)saveReader(entryMode==='menu'?mainMenu:null);},document.querySelector('#game-shell'));
      badge.id='save-warning';
      badge.setAttribute('aria-live','polite');
    }
    const review=journal.stage==='review';
    badge.textContent=review?'旧卷待查':'尚未保存';
    badge.setAttribute('aria-label',review?'旧卷待查，重试或导出行程':'尚未保存，重试或导出行程');
  }
  function saveProblem(){
    const messages={
      changed:'本机行程已改变。请先导出当前进度，再重新打开游戏。',
      unlock:'结局已记下，缉令尚未保存。',
      carry:'结局已记下，下次行程的因果尚未保存。',
      review:'上回行程已存妥，暂时查不出卷宗是否送达。请重试，或先导出旧卷。',
      verify:'上次行程未能核对，无法确认结局和缉令。请重试，或先导出行程。'
    };
    if(messages[journal.stage])return messages[journal.stage];
    const prior=journal.confirmed;
    const last=prior&&prior.seed===saved.seed&&prior.character===saved.character&&prior.rules===saved.rules
      ?'上次保存至第 '+prior.actions.length+' 步。':'';
    return '当前第 '+saved.actions.length+' 步尚未保存。'+last+'关闭游戏前请重试或导出。';
  }
  const atJourneyLimit=()=>!PRACTICE&&actions.length>=KGameJourneyLimit.actions;
  const limitNote='本趟行程已达 '+KGameJourneyLimit.label+'上限。重新载入也无法再往前走。';
  function journeyLimitReader(){
    cancelCardPress();clearCombatCursor();cancelPotion();
    if(journal.stage){saveReader(null,'',true);return;}
    readerParent=null;
    showReader('行程已达上限',p=>{
      const note=el('p','这一步未执行。'+limitNote+'可先导出当前进度，再另开行程。','import-status');
      note.setAttribute('role','status');
      const row=el('div',null,'actions');p.append(note,row);
      button('导出当前进度',exportRun,row);
      button('留在此处',closeReader,row);
      button('返回主菜单',()=>{reader.close();if(SAMPLE)location.href='/rebuild/play.html';else mainMenu();},row);
    });
    reader.classList.add('run-import','replace-run');
  }
  function saveReader(next=null,leaveLabel='',blocked=false){
    readerParent=null;
    const review=journal.stage==='review';
    showReader(review?'上回旧卷待查':'行程尚未存妥',p=>{
      if(blocked)p.append(el('p','这一步未执行。'+limitNote));
      const status=el('p',saveProblem(),'import-status');
      status.setAttribute('role','status');p.append(status);
      if(leaveLabel)p.append(el('p',leaveLabel==='仍回主菜单'&&!atJourneyLimit()?'在本次游戏中仍可继续，关闭后可能丢失未保存的进度。':'离开后可能丢失未保存的进度。'));
      const row=el('div',null,'actions');p.append(row);
      button(review?'重试核对':'重试保存',async()=>{
        if(busy)return;
        setBusy(true);
        try{
          const previous=journal.stage;
          const ok=await journal.retry(replaySave);
          syncJournal();
          if(!reader.open||!status.isConnected)return;
          if(!ok){
            if(previous!==journal.stage)saveReader(next,leaveLabel,blocked);
            else status.textContent=review?'仍未查明。原卷未改，可再次核对或先导出。':'仍未存妥。'+saveProblem();
            return;
          }
          reader.close();
          notice(review?'上回旧卷已核对。':'行程已保存。');
        }finally{setBusy(false);}
        if(next)next();
      },row);
      button('导出当前进度',exportRun,row);
      button('留在此处',closeReader,row);
      if(review||journal.stage==='verify')button('暂不核对',()=>{
        if(busy||journal.stage!==(review?'review':'verify'))return;
        showReader(review?'放弃回看上回旧卷？':'暂不核对上次行程？',body=>{
          body.append(el('p',review?'原卷仍在。若新开或导入行程，上回送达的旧卷可能被覆盖，无法再从见闻录读完。建议先导出。':'原档仍在。若用新行程替换它，未记下的缉令与因果可能丢失。建议先导出。','replace-warning'));
          const actions=el('div',null,'actions');body.append(actions);
          button('返回核对',()=>saveReader(next,leaveLabel),actions);
          button('导出当前进度',exportRun,actions);
          button(review?'确认放弃回看':'确认暂不核对',()=>{
            if(busy)return;
            const ok=journal.leaveUnverified();
            syncJournal();
            if(!ok){saveReader(next,leaveLabel);return;}
            reader.close();
            if(next&&!leaveLabel)next();
          },actions);
        });
        reader.classList.add('run-import','replace-run');
      },row);
      if(leaveLabel)button(leaveLabel,()=>{if(!busy){reader.close();next();}},row);
    });
    reader.classList.add('run-import','replace-run');
  }
  // An OS close on Windows bypasses the pause menu. Electron cancels the
  // close silently, so offer the same recovery actions in the game as well.
  let exitConfirmed=false;
  function exitGame(){
    exitConfirmed=true;
    if(!KGameHost.exit())exitConfirmed=false;
  }
  function requestExit(){
    if(journal.stage&&journal.stage!=='review')saveReader(exitGame,'仍要退出');
    else exitGame();
  }
  window.addEventListener('beforeunload',event=>{
    if(!journal.stage||journal.stage==='review'||exitConfirmed)return;
    event.preventDefault();event.returnValue=true;
    if(window.KGameApp?.quit)setTimeout(()=>{
      if(!exitConfirmed&&journal.stage)saveReader(exitGame,'仍要退出');
    },0);
  });
  function receipt(before,after,cardLines=null){
    const lines=[];
    const found=after.phase==='Shop'?cacheGold(before,after):null;
    for(const [key,label] of [['hp','气血'],['maxHp','气血上限'],['gold','铜钱']]){
      const d=after[key]-before[key];
      if(key==='gold'&&found!=null)
        lines.push(found?'暗图得 '+found+' 铜钱'+(d!==found?'，本站共得 '+d:''):'暗图已尽，藏银却一文未得。');
      else if(d)lines.push(label+' '+(d>0?'+':'')+d);
    }
    if(cardLines)lines.push(...cardLines);
    else {
      const count=deck=>{
        const counts=new Map();
        for(const c of deck){
          const key=c.id+':'+c.upgraded;
          counts.set(key,(counts.get(key)||0)+1);
        }
        return counts;
      };
      const excess=(deck,other,label)=>{
        const total=count(deck),seen=count(other);
        for(const c of deck){
          const key=c.id+':'+c.upgraded;
          if(total.get(key)>(seen.get(key)||0)){
            lines.push(label+textCard(c).name);
            seen.set(key,(seen.get(key)||0)+1);
          }
        }
      };
      excess(after.deck,before.deck,'获得 ');
      excess(before.deck,after.deck,'移出 ');
    }
    for(const r of after.relics)if(!before.relics.some(x=>x.defId===r.defId))lines.push('获得旧物 '+item('relics',r.defId).name);
    const oldPotions=before.potions.filter(Boolean);
    for(const id of after.potions.filter(Boolean)){
      const match=oldPotions.indexOf(id);
      if(match>=0)oldPotions.splice(match,1);
      else lines.push('获得 '+item('potions',id).name);
    }
    return lines.join('\n');
  }
  function enemyPoisonFrame(before,after){
    const poison=e=>e.refBuffs.find(b=>b.id==='Poison')?.magnitude||0;
    const enemies=before.combat.enemies.map(actor=>{
      if(actor.hp<=0||!poison(actor))return actor;
      const next=after.combat.enemies.find(e=>e.id===actor.id);
      if(next?.hp>0&&next.hp<actor.hp&&poison(next)<poison(actor))return {...actor,hp:next.hp,refBuffs:next.refBuffs};
      // A lethal tick skips the actor's intent, so a later frame can omit it.
      if((!next||next.hp<=0)&&actor.hp<=poison(actor))return {...actor,hp:0};
      return actor;
    });
    if(enemies.some((e,i)=>e!==before.combat.enemies[i]))return {...before,combat:{...before.combat,enemies}};
    return null;
  }
  function referenceBeats(before,model,frames,playedId,wuxia){
    const steps=[];let prior=before,attack=null,playerStart=null,discarded=false;
    const exactPoison=frames.some(f=>f.kind==='enemy-poison');
    function finishEnemy(end){
      // The host may still advance piles and buffs after lethal discard damage.
      // Keep those snapshots without crediting a later attacker for the death.
      const postMortem=model.hp<=0&&attack.from.player.hp<=0&&end.player.hp<=0&&
        attack.contacts.every(hit=>hit.after.player.hp<=0);
      if(postMortem||attack.skipped||(attack.started&&!attack.contacts.length))steps.push({type:'settle',after:end});
      else steps.push({type:'enemy',enemy:attack.enemy,before:attack.from,after:end,
        contacts:attack.contacts.splice(0),continuation:attack.started});
      attack.started=true;
      attack.from=end;
    }
    for(const f of frames){
      if(f.kind==='start')continue;
      const frame=presentationState({...model,combat:f.combat,hp:f.combat.hp,maxHp:f.combat.maxHp,gold:f.combat.gold},prior,playedId);
      if(wuxia&&!exactPoison&&discarded&&!attack&&(f.kind==='enemy-before'||f.kind==='end')){
        const tick=enemyPoisonFrame(prior,frame);
        if(tick){steps.push({type:'enemy_status',before:prior,after:tick});prior=tick;}
      }
      if(f.kind==='discard'){steps.push({type:'discard',before:prior,after:frame});discarded=true;}
      else if(f.kind==='enemy-poison'||f.kind==='player-poison'){
        steps.push({type:f.kind==='enemy-poison'?'enemy_status':'player_status',before:prior,after:frame});
      }else if(f.kind==='enemy-before'){
        const enemy=frame.combat.enemies.find(e=>e.id==='ref-enemy-'+f.actor);
        if(enemy)attack={enemy,from:frame,contacts:[],started:false,skipped:false};
      }else if(f.kind==='enemy-contact'&&attack){
        attack.contacts.push({before:prior,after:frame});
      }else if(f.kind==='enemy-skipped'&&attack){
        attack.skipped=true;
      }
      else if(f.kind==='player-attack-before'||f.kind==='player-derived-before'){
        if(attack){
          if(attack.contacts.length||frame.player.hp!==attack.from.player.hp||frame.player.block!==attack.from.player.block)finishEnemy(frame);
          attack.from=frame;
        }
        playerStart={actor:'ref-enemy-'+f.actor,before:frame,derived:f.kind==='player-derived-before'};
      }else if(f.kind==='player-attack-after'||f.kind==='player-derived-after'){
        if(playerStart)steps.push({type:'player',...playerStart,after:frame});
        playerStart=null;
        if(attack)attack.from=frame;
      }else if(f.kind==='enemy-after'){
        if(attack)finishEnemy(frame);
        attack=null;
      }
      if(f.kind==='end')return {steps,final:frame,beforeEnd:prior};
      prior=frame;
    }
    return {steps,final:prior,beforeEnd:prior};
  }
  async function act(action,target=-1,releasedCard=null){
    if(busy||!(view.shop?.offerRecovery&&action===view.shop.offerRecovery)&&![...view.actions,...(view.potionActions||[])].includes(action))return;
    if(atJourneyLimit()){journeyLimitReader();return;}
    // Hold a valid drop while the host responds. Its pose belongs to the outgoing view only.
    if(!releasedCard)G.render.animations.clearCardDrag('combat');
    clearCombatCursor();cancelPotion();setBusy(true,'正在结算');
    const before=view,previousState=releasedCard?{...state,combat:{...state.combat,releasedCard}}:state;
    try{
      const next=await api('step',{id:view.id,revision:view.revision,action,target});
      // Touch and drag share the same latch. Cancelled and rejected moves never reach it.
      if(window.KGAME_PRODUCT_MODE && before.phase==='Combat' && !before.combat.selection &&
         target>=0 && before.combat.hand[action]?.target==='AnyEnemy') G.audio.playUiCue('target');
      if(releasedCard)G.render.animations.clearCardDrag('combat');
      busyStatus.textContent='';const n=document.querySelector('#notice');clearTimeout(n.timer);n.style.display='none';clearCacheNote();actions.push({action,target});if(before.phase==='Map'){const route=before.routes.find(r=>r.action===action&&r.x!=null);if(route)for(const p of [before.position,route]){const node={act:before.act,x:p.x,y:p.y};if(!routeVisits.some(v=>v.act===node.act&&v.x===node.x&&v.y===node.y))routeVisits.push(node);}}rememberEvent(before,next,action);
      lastReceipt=before.phase==='CardReward'&&action===3
        ?(isLanternOffer(before)?'留下暗门铜钥':'本次未收新招'):receipt(before,next);
      if(before.phase==='Combat'){if(action<before.combat.hand.length&&!before.combat.selection)log.push(textCard(before.combat.hand[action]).name);else if(!before.combat.selection&&action===before.combat.hand.length)log.push('第 '+(before.combat.turn+1)+' 回合结束');}if(before.combat?.isElite&&!next.combat){const entry=nemesis.encounters.find(e=>e.act===before.act&&e.floor===before.floor);if(entry)entry.result=next.hp>0?'胜':'败';}view=next;rememberShop(view);selected=-1;persist();onboarding.observe(view,before,action);
      const finalRead=next.defeatFight?collectExchange(next):null;
        if(window.KGAME_PRODUCT_MODE&&before.phase==='Combat'&&next.phase!=='Combat')G.audio.finishCombatMusic(journeyScore);
        // The host has already determined these rewards. Decode them while
        // combat feedback plays. No extra requests for unrelated encounters.
        const spoilsReady=before.phase==='Combat'&&next.phase==='RelicReward'
          ?prepareScene(next).catch(error=>console.warn('Reward art',error)):null;
        let unstagedDraw=null,throwCue=null;
        if(previousState&&before.combat&&next.trace?.length){
          const end=next.trace.findLast(f=>f.kind==='end');
          if(end){const finalModel={...next,combat:end.combat,hp:end.combat.hp,maxHp:end.combat.maxHp,gold:end.combat.gold,actions:next.actions};
            const played=!before.combat.selection&&action<before.combat.hand.length?previousState.combat.hand[action]:null;
            const isEndTurn=!before.combat.selection&&action===before.combat.hand.length;
            const wuxia=isWuxia(next);
            const ordered=wuxia||isEndTurn?referenceBeats(previousState,finalModel,next.trace,played?.id,wuxia):null;
            const staged=wuxia&&ordered.steps.some(s=>s.type==='player');
            const reduced=KGameSceneHandoff.reduced();
            G.scenes.combat.feedback.setOptions({reduced,speed:reduced?2:1});
            state=staged||isEndTurn?ordered.final:presentationState(finalModel,previousState,played?.id);
            if(next.phase!=='Combat')state.combat.result=next.hp<=0?'defeat':'victory';
            if(isEndTurn&&(state.combat.result!=='defeat'||ordered.beforeEnd.player.hp>0))
              ordered.steps.push({type:'turn_start',before:ordered.beforeEnd,after:state});
            if(staged){
              const cue=window.KGAME_PRODUCT_MODE&&committedPotionCue(before,next,action);
              if(cue==='splash'||cue==='stone')throwCue=cue;
              G.scenes.combat.feedback.presentReference(previousState,state,ordered.steps,played,isEndTurn,throwCue);
            }
            else if(!before.combat.selection&&action<before.combat.hand.length&&played){const paid=structuredClone(previousState);paid.player.energy=end.combat.energy;paid.combat.hand=paid.combat.hand.filter(c=>c.id!==played.id);G.scenes.combat.feedback.presentCard(previousState,paid,state,played,{enemy:previousState.combat.enemies.find(e=>e.refIndex===target)||{id:'player'}},previousState.combat.cardLibrary[played.name],[]);}
            else if(isEndTurn)G.scenes.combat.feedback.presentTurn(previousState,state,ordered.steps);
            else if(next.phase==='Combat')unstagedDraw=state;
            await finishCombatFeedback();
          }
        }
        if(isEventResult(next)&&!eventOrigin?.story)await G.render.referencePolish.prepareReceipt(eventGoods());
        const secondGate=window.KGameAscension?.secondGate(before,next);if(secondGate)await secondGate.cover();
        const leavingCombat=before.phase==='Combat'&&next.phase!=='Combat';
        G.scenes.combat.feedback.clear({continueCombat:before.phase==='Combat'&&next.phase==='Combat',preserveResultAudio:leavingCombat&&next.hp>0,preserveGunshotAudio:leavingCombat});
        // Confirm the actual pickup on the outgoing image. The next sheet
        // opens only after its artwork is ready and the handoff swaps scenes.
        const takingItem=before.phase==='Ancient'&&before.act===1&&!before.ancient.proceed&&modern(before.rules);
        const takingCard=G.render.journeyArt.openingFollowUp(before)&&next.deck.length>before.deck.length;
        const pickupAt=window.KGAME_PRODUCT_MODE&&(takingItem||takingCard)?performance.now():null;
        if(pickupAt!==null)journeyResult(before,next,action,true);
        if(window.KGAME_PRODUCT_MODE&&before.phase==='Map'&&next.phase!=='Map')G.audio.playUiCue('travel');
        if(before.phase==='Combat'&&next.phase!=='Combat')await leaveCombat(next,spoilsReady);
        if(finalRead)await Promise.race([finalRead,new Promise(done=>setTimeout(done,450))]);
        const canvasPhases=['Map','Combat','Shop','Rest','CardReward','RelicReward','Treasure','TransformSelect'];
        const passage=hasContinuity(next)&&C.passage(continuityCopy,storyView(next).continuity,storyReads);
        const atlas=next.phase==='Map'&&!passage;
        const placeDip=(before.phase==='Map'&&['Shop','Rest'].includes(next.phase))||(next.phase==='Map'&&['Shop','Rest'].includes(before.phase));
        const eventDip=!passage&&(before.phase==='Map'&&next.phase==='Event'||before.phase==='Event'&&atlas);
        const rewardReturn=atlas&&['CardReward','RelicReward','Treasure'].includes(before.phase)&&
          sceneAdapter.state?.scene==='reward'&&battleRewardRoom(before)?draw:null;
        const sceneMotion=!placeDip&&canvasPhases.includes(before.phase)&&canvasPhases.includes(next.phase)&&!sceneAdapter.state?.referenceDomScene&&!passage;
        const map=before.phase==='Map'&&next.phase==='Combat'?sceneAdapter.state?.map:null;
        const spoils=before.phase==='Combat'&&next.phase==='RelicReward'?{battle:state,art:G.render.journeyArt.rewardArt(next)}:null;
        const firstDeparture=before.act===1&&before.phase==='Ancient'&&before.ancient.proceed&&atlas;
        const firstReceipt=next.act===1&&next.phase==='Ancient'&&next.ancient.proceed&&
          (before.phase==='Ancient'&&!before.ancient.proceed||G.render.journeyArt.openingFollowUp(before));
        const narrativeKind=firstDeparture?'atlas':firstReceipt?'receipt':
          G.render.journeyArt.openingFollowUp(next)?'contact':
          next.phase==='Complete'?(next.won?'delivery':'defeat'):
          passage?.id===1?'chapterTwo':passage?.id===3?'chapterThree':null;
        const narrative=narrativeKind?{kind:narrativeKind,leavingContact:!!sceneAdapter.state?.reward?.referenceContact,
          leavingCombat:before.phase==='Combat',draw}:undefined;
        await KGameSceneHandoff.run(before.phase,next.phase,()=>leavingCombat?Promise.resolve():
          before.phase!==next.phase||narrative?prepareScene(next,{placeDip,atlas:atlas&&!!(eventDip||rewardReturn||firstDeparture)}):Promise.resolve(),()=>{
          render();if(before.phase!==next.phase&&sceneAdapter.active)draw();
          if(pickupAt===null&&!throwCue)journeyResult(before,next,action);
          revealChoices(before,next,pickupAt);
          if(before.phase==='RelicReward'&&next.phase==='RelicReward'&&next.gold>before.gold&&sceneAdapter.state?.reward?.referenceSpoilsOverview)
            journeyBar?.received(next,next.gold-before.gold);
          if(unstagedDraw)G.audio.playCombatBeat('draw',previousState,unstagedDraw);
        },{sceneMotion,placeDip,eventDip,rewardReturn,map,spoils,rewardDecline:before.phase==='CardReward'&&action===3&&next.phase==='RelicReward'&&(next.rewards.gold||next.rewards.potion||next.rewards.relic)?{draw,slots:sceneAdapter.state.reward.options.map((_,i)=>G.render.realisticJourney.cardBox(sceneAdapter.state.reward,i))}:null,narrative:window.KGAME_PRODUCT_MODE?narrative:undefined});
        if(secondGate)await secondGate.reveal();
        showCacheNote(before,next);
      }catch(e){if(window.KGAME_PRODUCT_MODE)G.audio.playUiCue('reject');const card=before.phase==='Combat'&&!before.combat?.selection&&action<(before.combat?.hand?.length??0);notice(plainError(e,card?'这一式没能使出，可先换一式，或结束回合。':'这一步没能完成，可换个做法再试。'));}finally{if(releasedCard)G.render.animations.clearCardDrag('combat');setBusy(false);}}
  function carryReader(issue,retry){
    readerParent=null;
    showReader('上回旧事未能接续',p=>{
      const damaged=issue.problem==='format';
      const note=el('p',damaged?'上回留下的因果记录有缺损。可重试读取，或另存原件，这一趟从头走起。':'暂时读不到上回的因果记录，请稍后重试。');
      note.setAttribute('role','status');
      const row=el('div',null,'actions');p.append(note,row);
      button('重试读取',()=>{reader.close();retry();},row);
      if(damaged)button('不带旧事入城',()=>{
        try{journal.isolateCarry(issue.text);}
        catch{note.textContent='未能安全另存，旧事仍按原样保留。请重试读取。';return;}
        reader.close();retry();
      },row);
    });
    reader.classList.add('run-import','replace-run');
  }
  async function start(character,seed,history=[],rules=RULES,resuming=false,ascension=0,restoredView=null){
    if(busy)return;
    const restoring=resuming&&saved?.rules===rules&&(SAMPLE?saved?.sample===SAMPLE:saved?.seed===seed);
    const carry=!restoring&&!SAMPLE&&KGameRules.atLeast(rules,6)?journal.readCarry():null;
    if(carry?.problem){carryReader(carry,()=>start(character,seed,history,rules,resuming,ascension,restoredView));return;}
    cancelPotion();cancelCardPress();
    const from=entryMode||view?.phase||'menu',pendingEntry=from==='styles'?window.KGameEntryMotion?.waitForGate():null;setBusy(true,'正在载入');
    try{
      const prior=restoring?structuredClone(saved):null;
      const difficulty=restoring?(prior.ascension??0):ascension;if(!restoring)ascensionRaise=null;
      if(!validAscension(difficulty))throw Error('进阶档必须是 0 至 10 的整数');
      initialContinuity=null;storyReads=['delivered','delivered-silent'].includes(SAMPLE)?[1,2,3,4]:[];
      if(KGameRules.atLeast(rules,6)){if(restoring){initialContinuity=prior.initialContinuity||null;storyReads=prior.storyReads||[];}else initialContinuity=carry?.value??null;}
      if(!restoring&&initialContinuity&&KGameRules.atLeast(rules,14)&&journal.ended&&journal.confirmed&&!KGameRules.atLeast(journal.confirmed.rules,14))
        initialContinuity=KGameCausality.withLegacyRoute(initialContinuity,journal.confirmed);
      view=restoredView??await (SAMPLE?api('sample',{name:SAMPLE,actions:history}):api('run',{character,seed,actions:history,rules,...(difficulty?{ascension:difficulty}:{}),...(KGameRules.atLeast(rules,6)?{continuity:engineCarry(initialContinuity)}:{})}));
      view.rules??=LEGACY;copy=copyForRules(view.rules);actions=history.slice();shopStock=restoring?(prior.shopStock||null):null;rememberShop(view);routeVisits=restoring?(prior.routeVisits||[]):[];seenActs=restoring?(prior.seenActs||[]):[];nemesis=restoring?(prior.nemesis||{id:null,encounters:[]}):{id:null,encounters:[]};log=[];eventOrigin=restoring&&prior.eventOrigin?.act===view.act&&prior.eventOrigin?.floor===view.floor?prior.eventOrigin:null;lastReceipt=restoring?(prior.receipt||''):'';selected=-1;
      if(!restoring&&!SAMPLE&&!PRACTICE)onboarding.begin();
      if(!restoredView)persist();
      if(view.defeatFight)await Promise.race([collectExchange(view),new Promise(done=>setTimeout(done,450))]);
      await KGameSceneHandoff.run(from,view.phase,async()=>{
        await prepareScene(view);
        // The opening art is ready. Read only the first map while the player
        // meets the contact. The map handoff still owns decoding and display.
        if(window.KGAME_PRODUCT_MODE&&!document.hidden&&view.act===1&&view.phase==='Ancient')
          G.render.assets.prefetchSceneImage(G.render.journeyAtlas.paths[0]);
        if(isEventResult(view)&&!eventOrigin?.story)await G.render.referencePolish.prepareReceipt(eventGoods());
        busyStatus.textContent='';
      },()=>{render();if(sceneAdapter.active)draw();});
    }catch(e){notice('无法开始行程：'+plainError(e,resuming?'这份存档没能续上。':'请稍后再试。'));}finally{window.KGameEntryMotion?.endGateWait(pendingEntry);setBusy(false);}
  }
  function clearSurface(title,lead){sceneAdapter.hide();KGameHeritage.surface(view);surface.hidden=false;surface.replaceChildren();if(title)surface.append(el('h2',title));if(lead)surface.append(el('p',lead,'lead'));if(lastReceipt)surface.append(el('div',lastReceipt,'receipt'));document.querySelector('#potionbar').replaceChildren();surface.scrollTop=0;}
  function practiceStatus(){try{return JSON.parse(localStorage.getItem(NORMAL_SAVE+'-practice-status')||'null');}catch{return null;}}
  function openPractice(course='basic',origin=null){
    if(journal.stage&&journal.stage!=='review'){saveReader(()=>openPractice(course,origin));return;}
    if(!['basic','regent','prepared','causality'].includes(course))course='basic';const query=new URLSearchParams({practice:course==='basic'?'1':course});if(origin&&styleCourses[origin.character]===course&&seedValid(origin.seed)){query.set('from','styles');query.set('seed',origin.seed);}location.assign(location.pathname+'?'+query);}
  function practiceMenu(){
    showReader('特色机制练习',p=>{
      p.append(el('p','固定情境，单独保存；可退出或重练。'));
      const list=el('div',null,'practice-course-list');p.append(list);
      for(const [course,label,goal]of [['regent','余势与主招','外家横练 · 蓄余势、支付、连续整招'],['prepared','招路与熟练','贴身短打 · 自动发动、激发、先入顺序'],['causality','人情与追缉','选择留下起因，接应影响调防']]){
        const row=el('section');button(label,()=>openPractice(course),row);row.append(el('p',goal));list.append(row);
      }
    });
  }
  function leavePractice(completed){
    if(COURSE&&COURSE!=='basic'){
      if(completed){try{localStorage.setItem(NORMAL_SAVE+'-practice-'+COURSE+'-status',JSON.stringify({schema:1,completed:true}));}catch(e){notice('练习完成状态暂未保存：'+plainError(e,'请稍后再试。'));return;}}
      location.assign(location.pathname+(practiceOrigin?'?'+new URLSearchParams({begin:'1',style:practiceOrigin.character,seed:practiceOrigin.seed}):completed?'?lessons=1':''));return;
    }
    if(completed){
      try{
        localStorage.setItem(NORMAL_SAVE+'-practice-status',JSON.stringify({schema:1,completed:true}));
        // Covered basics need not interrupt the next journey again. Class-specific
        // first-encounter prompts remain enabled and unread.
        const key=NORMAL_SAVE+'-onboarding';let prior={};try{prior=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
        localStorage.setItem(key,JSON.stringify({schema:1,enabled:prior.enabled!==false,seen:[...new Set([...(Array.isArray(prior.seen)?prior.seen:[]),'intent','cost','block','turn','shuffle','reward'])]}));
      }catch(e){notice('练习完成状态暂未保存：'+plainError(e,'请稍后再试。'));return;}
    }
    location.assign(location.pathname+(completed?'?begin=1':''));
  }
  function replaySave(s,path='run'){
    return api(path,{character:s.character,seed:s.seed,actions:s.actions,rules:s.rules,
      ascension:s.ascension??0,continuity:engineCarry(s.initialContinuity)});
  }
  async function inspectSavedJourney(){
    if(!saved||SAMPLE||PRACTICE)return;
    await journal.inspect(replaySave);
    if(journal.notice)saveNotice=journal.notice;
    syncJournal();
  }
  function newJourney(){
    if(journal.stage){saveReader(newJourney);return;}
    if(view?.phase==='Complete'){
      // A resumed run bypasses the school picker. Only carry its school into re-entry.
      if(currentCopy.ui.styles.some(style=>style.id===view.character))chosenStyle=view.character;
      cancelPotion();cancelCardPress();selected=-1;
    sceneAdapter.hide();onboarding.observe(null);view=null;copy=currentCopy;state=null;lastReceipt='';readerParent=null;
      document.querySelector('#potionbar').replaceChildren();combatBelt?.hide();journeyBar?.hide();surface.hidden=true;
      document.querySelector('#open-pause').hidden=true;document.querySelector('#run-ledger').hidden=true;
    }
    runSeed=randomSeed();return styleMenu();
  }
  function savePractice(){
    try{localStorage.setItem(SAVE,JSON.stringify({schema:1,...(COURSE!=='basic'?{course:COURSE}:{}),commands:view.practice.history}));}catch(e){notice('练习进度暂未保存：'+plainError(e,'请稍后再试。'));}
  }
  async function startPractice(restart=false){
    if(busy)return;setBusy(true,'正在准备操作练习');
    try{
      let commands=[];
      if(!restart){const stored=JSON.parse(localStorage.getItem(SAVE)||'null');if(stored){if(stored.schema!==1||!Array.isArray(stored.commands)||stored.commands.length>400||COURSE!=='basic'&&stored.course!==COURSE)throw Error('练习记录不完整');commands=stored.commands;}}
      view=await api('practice',{commands,course:COURSE});copy=currentCopy;actions=[];initialContinuity=null;storyReads=COURSE==='causality'?[1,2,3,4,5]:[];log=[];lastReceipt='';seenActs=[];nemesis={id:null,encounters:[]};routeVisits=[];shopStock=null;eventOrigin=null;state=null;
      savePractice();await prepareScene(view);render();
    }catch(e){
      showReader('操作练习未能载入',p=>{p.append(el('p',e.message+'。正式行程的存档不受影响。'));button('从头开始练习',()=>{reader.close();startPractice(true);},p);button(practiceOrigin?'返回流派选择':'返回主菜单',()=>leavePractice(false),p);});
    }finally{setBusy(false);}
  }
  async function practiceCommand(kind,value){
    if(busy)return;
    if(kind==='finish'){leavePractice(true);return;}
    if(kind==='restart'){await startPractice(true);return;}
    setBusy(true,'正在准备');
    try{
      const next=await api('practice-step',{id:view.id,revision:view.revision,kind,value:value??-1});
      if(['continue','retry'].includes(kind)){G.scenes.combat.feedback.clear();G.render.animations.clearCardDrag('combat');state=null;}
      view=next;lastReceipt='';selected=-1;cancelPotion();savePractice();await prepareScene(view);render();
    }catch(e){notice(plainError(e,'这一步没能完成，可换个做法再试。'));}finally{setBusy(false);}
  }
  const prepareEntry=mode=>mode==='styles'?Promise.all([G.render.stylePreparation.prepare(),KGameCardSeals.ready]):Promise.allSettled([G.render.assets.getImageEntry(G.render.journeyEntry.paths.menu).image.decode()]);
  async function presentPage(from,to,prepare,commit,options){
    if(busy)return;setBusy(true);
    try{await KGameSceneHandoff.run(from,to,prepare,()=>{commit();if(sceneAdapter.active)draw();},options);}
    catch(e){notice(plainError(e,'画面切换出了点问题，可继续操作。'));}finally{setBusy(false);}
  }
  function mainMenu(){
    if(PRACTICE){leavePractice(false);return;}
    const from=entryMode||(view?'run':'menu'),show=()=>{
    if(from==='styles')history.replaceState(null,'',location.pathname);
    if(reportDialog.open)reportDialog.close();
    cancelPotion();cancelCardPress();selected=-1;
    sceneAdapter.hide();onboarding.observe(null);view=null;copy=currentCopy;state=null;entryMode='menu';starterSheet=null;lastReceipt='';readerParent=null;clearCacheNote();
    document.querySelector('#potionbar').replaceChildren();combatBelt?.hide();journeyBar?.hide();surface.hidden=true;
    document.querySelector('#open-pause').hidden=true;document.querySelector('#run-ledger').hidden=true;
    syncEntrySound();KGameHeritage.menu({saved:savedEnded?null:saved,newRun:newJourney,practice:openPractice,special:practiceMenu,resume:()=>{if(journal.stage==='verify'){saveReader(mainMenu);return;}if(!knownRules(saved.rules)){notice('此存档规则版本不匹配');return;}start(saved.character,saved.seed,saved.actions,saved.rules,true);},settings:settingsReader,sights:window.KGameSights?.list&&window.KGameEra?.sightsTitle()?sightsReader:null,credits:showCredits,quit:window.KGAME_PRODUCT_MODE&&KGameHost.canExit?requestExit:null});
    };
    if(from==='menu'){KGameSceneHandoff.cancel();show();return;}
    return presentPage(from,'menu',()=>prepareEntry('menu'),show,{coverDialog:reportDialog});
  }
  function styleMenu(focus=false){
    const from=entryMode,show=()=>{
    entryMode='styles';
    if(from!=='styles'){
      syncEntrySound();
      if(window.KGAME_PRODUCT_MODE)G.audio.preloadCues(['style_blade','style_dirty','style_iron','style_combo','ui_fan','ui_fold']);
    }
    const opening=startingProfile();
    prepareStarter(opening);
    KGameHeritage.styles({options:copy.ui.styles.map(o=>o.id===chosenStyle?{...o,opening}:o),selected:chosenStyle,
      select:(id,keyboard)=>{
        if(window.KGAME_PRODUCT_MODE||id!==chosenStyle)G.audio.playStylePreview(schoolStyle[id]);
        if(id!==chosenStyle){chosenStyle=id;styleMenu(keyboard);}
      },back:mainMenu,start:enterCity,loadout:starterReader,seed:seedReader,ascension:warrantPicker()});
    if(focus==='less'||focus==='more')(document.querySelector('.entry-warrant-'+focus+':not(:disabled)')||document.querySelector('.entry-warrant-less:not(:disabled),.entry-warrant-more:not(:disabled)'))?.focus();
    else if(focus)document.querySelector('[data-style="'+chosenStyle+'"]').focus();
    };
    if(from==='styles'){show();return;}
    return presentPage(from,'styles',()=>prepareEntry('styles'),show);
  }
 
  function chosenWarrant(){if(!window.KGameAscension)return 0;const unlocked=getUnlockedAscension(chosenStyle);return Math.min(unlocked,chosenAscension[chosenStyle]??unlocked);}
  function warrantPicker(){
    if(!window.KGameAscension||!ascensionCharacters.some(c=>getUnlockedAscension(c)>0))return null;
    const unlocked=getUnlockedAscension(chosenStyle),level=chosenWarrant();
    const read=level?()=>{
      showReader(KGameAscension.label(level),body=>body.append(KGameAscension.warrantList(level,true)));
      reader.classList.add('subpage-reading');
    }:null;
    return {level,unlocked,words:KGameAscension.words(level,unlocked),brief:KGameAscension.brief(level),read,change:(step,keyboard)=>{
      const next=Math.max(0,Math.min(unlocked,level+step));if(next===level)return;
      chosenAscension[chosenStyle]=next;G.audio.playUiCue?.('toggle');styleMenu(keyboard?(step<0?'less':'more'):false);}};
  }
  function enterCity(){
    if(journal.stage){saveReader(enterCity);return;}
    if(busy)return;
    if(!window.KGAME_PRODUCT_MODE||!saved||savedEnded){start(chosenStyle,runSeed,[],RULES,false,chosenWarrant());return;}
    let cancel;
    showReader('替换行程记录？',p=>{
      p.append(el('p','当前　'+journeyIdentity(saved),'run-compare'),
        el('p','新局　'+journeyIdentity({character:chosenStyle,seed:runSeed,ascension:chosenWarrant()}),'run-compare'),
        el('p','入城将替换当前行程。要接着走原路，请取消并回主菜单选择「再续前路」。','replace-warning'));
      const row=el('div',null,'actions');p.append(row);
      cancel=button('取消',closeReader,row);
      button('替换并入城',()=>{reader.close();start(chosenStyle,runSeed,[],RULES,false,chosenWarrant());},row);
    });
    reader.classList.add('run-import','replace-run');cancel.focus();
  }
  function journeyIdentity(record){
    const style=currentCopy.ui.styles.find(s=>s.id===record.character)?.name||record.character;
    const warrant=record.ascension?' · '+KGameAscension.label(record.ascension):'';
    const progress=record.actions?' · '+record.actions.length+' 步':'';
    return style+warrant+progress+' · 种子 '+record.seed;
  }
  function seedReader(){
    let field;
    showReader('行程种子',p=>{
      const label=el('label',null,'seed'),input=el('input'),tip=el('p',null,'seed-tip');
      const guide='最多 20 位字母或数字，留空则随机生成。';
      field=input;input.id='seed';input.setAttribute('aria-label','行程种子');
      input.value=runSeed;input.maxLength=20;input.autocomplete='off';input.spellcheck=false;
      tip.id='seed-tip';tip.textContent=guide;tip.setAttribute('aria-live','polite');
      input.setAttribute('aria-describedby',tip.id);label.append(input);p.append(label,tip);
      const commit=()=>{
        const value=input.value.trim();
        if(value&&!seedValid(value)){
          input.setAttribute('aria-invalid','true');
          tip.textContent='行程种子只能使用字母和数字，最多 20 位。';
          input.focus();return;
        }
        runSeed=value||randomSeed();reader.close();
      };
      input.oninput=()=>{input.removeAttribute('aria-invalid');tip.textContent=guide;};
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();commit();}};
      button('确定',commit,p);
    });
    reader.classList.add('seed-reading');field.focus();field.select();
  }
  let starterSheet=null;
  function startingProfile(){
    const school=catalog.professions.find(o=>o.id===chosenStyle),level=chosenWarrant();
    const kit=school?.openingByAscension?.[level];
    if(!kit||kit.level!==level)throw Error('未能核对入城时的气血和招式');
    const brand=kit.starter.some(id=>cardDefs.get(id)?.entry==='ASCENDERS_BANE');
    const stats=['气血 '+kit.hp+'/'+kit.maxHp,'起手 '+kit.starter.length+' 张','药位 '+kit.potionSlots];
    if(brand)stats.push('含烙印');
    return {...kit,brand,stats,relic:school.relic};
  }
  function starterContent(profile){
    const counts=new Map();
    for(const id of profile.starter)counts.set(id,(counts.get(id)||0)+1);
    const rows=[...counts].map(([id,count])=>{
      const d=cardDefs.get(id);
      if(!d)throw Error('起手招式未找到');
      return {count,card:{...d,key:d.entry,damage:d.baseDamage,block:d.baseBlock,x:d.hasEnergyCostX,
        printedStarCost:d.starCost,starX:d.hasStarCostX,upgraded:false}};
    });
    return {id:chosenStyle,profile,rows,relic:sceneAdapter.good('relics',profile.relic,-1)};
  }
  const preparedStarter=profile=>starterSheet?.id===chosenStyle&&starterSheet.profile.level===profile.level;
  function prepareStarter(profile){
    if(!window.KGAME_PRODUCT_MODE||document.hidden||preparedStarter(profile))return;
    const sheet=starterSheet=starterContent(profile);
    // One school only. A quick change drops the previous work before it starts.
    setTimeout(async()=>{
      if(sheet!==starterSheet||entryMode!=='styles'||document.hidden||sheet.grid)return;
      const paths=['assets/journey/north-20261215/roll.webp','assets/journey/north-20261215/kit.webp',
        G.render.assets.getCombatTexturePath('cardStamp'),sheet.relic.artPath||G.render.assets.getRelicPath(sheet.relic.id),
        ...sheet.rows.map(({card})=>sceneAdapter.describeCard(card).artPath)];
      await Promise.allSettled([...new Set(paths.filter(Boolean))].map(path=>G.render.assets.decodeImage(path)));
      // Render at most one detached tile per frame. Opening early finishes
      // the remaining tiles synchronously, with no additional input delay.
      const next=()=>{
        if(sheet!==starterSheet||entryMode!=='styles'||document.hidden||sheet.grid?.isConnected)return;
        const grid=starterGrid(sheet,1);
        if(grid.childElementCount<sheet.rows.length)requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    },80);
  }
  function starterGrid(sheet,limit=sheet.rows.length){
    const grid=sheet.grid??=el('div',null,'cards');
    for(const {count,card} of sheet.rows.slice(grid.childElementCount,grid.childElementCount+limit)){
      const tile=cardTile(card,grid,()=>{cardsReader('招式',[card]);readerParent=starterReader;},false,sheet);
      tile.append(el('small','× '+count));
    }
    return grid;
  }
  function starterReader(){
    const opening=startingProfile();
    const sheet=preparedStarter(opening)?starterSheet:(starterSheet=starterContent(opening));
    const {profile,rows,relic}=sheet;
    showReader('起手招式',p=>{
      p.style.setProperty('--starter-columns',rows.length);
      const style=copy.ui.styles.find(o=>o.id===chosenStyle);
      const bio=el('section',null,'starter-school'),picture=el('img');
      picture.alt='';picture.src=relic.artPath||G.render.assets.getRelicPath(relic.id);
      const stats=el('p',null,'starter-stats');
      for(const word of profile.stats)stats.append(el('span',word));
      bio.append(el('h3',style.name),stats,
        el('p',style.description.match(/^[^。]*。/)?.[0]||style.description,'starter-intro'));
      const keepsake=el('div',null,'starter-keepsake');
      keepsake.append(picture,el('strong',relic.name),el('p',relic.description));bio.append(keepsake);p.append(bio);
      p.append(starterGrid(sheet));
      if(!window.KGAME_PRODUCT_MODE&&chosenStyle==='defect'){const row=el('div',null,'actions');for(const [sample,label]of [['defect-queue','招路小样'],['defect-cycle','回收小样'],['defect-status','负担小样']])button(label,()=>location.href=location.pathname+'?sample='+sample,row);p.append(row);}if(!window.KGAME_PRODUCT_MODE&&chosenStyle==='regent'){const row=el('div',null,'actions');for(const [sample,label]of [['regent-stars','余势小样'],['regent-forge','主招小样'],['regent-generate','生成小样']])button(label,()=>location.href=location.pathname+'?sample='+sample,row);p.append(row);}});
  }
  function importRunReader(){
    if(journal.stage){saveReader(importRunReader);return;}
    showReader('导入行程记录',p=>{
      p.append(el('p','请选择游戏导出的 JSON 文件。导入后将替换本机当前行程，沿用记录中的规则。','import-guide'));
      if(saved&&!savedEnded)p.append(el('p','当前　'+journeyIdentity(saved),'run-compare'));
      const input=el('input');input.type='file';input.accept='.json,application/json';input.setAttribute('aria-label','选择行程记录');p.append(input);
      const status=el('p','请选择文件。','import-status');status.setAttribute('aria-live','polite');p.append(status);
      const go=button('导入并继续',()=>{},p,true,'import-confirm');
      input.onchange=async()=>{go.disabled=true;status.textContent='请选择文件。';const file=input.files?.[0];if(!file)return;
        try{if(file.size>8*1024*1024)throw Error('文件过大，请选择游戏导出的行程记录。');const candidate=JSON.parse(await file.text());if(input.files[0]!==file)return;
          if(KGameJourneyLimit.exceeded(candidate))throw Error('此记录超过 '+KGameJourneyLimit.label+'上限，无法导入。本机行程未改。');
          if(!compatibleSave(candidate))throw Error('行程记录不完整或不适用于当前版本，请选择游戏导出的 JSON 文件。');
          status.textContent='导入　'+journeyIdentity(candidate);go.disabled=false;
          go.onclick=async()=>{if(busy)return;go.disabled=true;setBusy(true);
            input.disabled=true;let verified;
            try{
              // Replay once, with the saved difficulty. Only a successful restore may replace the local run.
              verified=await replaySave(candidate);
              if(!reader.open||!input.isConnected||input.files[0]!==file)return;
              const oldRaise=ascensionRaise;ascensionRaise=null;
              try{journal.save(candidate,verified,true);}catch(error){ascensionRaise=oldRaise;throw error;}
            }catch(e){status.textContent='未能导入。'+plainError(e,'原行程已保留。');go.disabled=false;return;}
            finally{input.disabled=false;setBusy(false);}
            syncJournal();
            readerParent=null;reader.close();
            await start(saved.character,saved.seed,saved.actions,saved.rules,true,0,verified);
          };
        }catch(e){if(input.files[0]!==file)return;status.textContent=e instanceof SyntaxError?'文件无法读取，请选择游戏导出的 JSON 行程记录。':e.message;}
      };
    });reader.classList.add('run-import');
  }
  function settingsReader(){
    showReader('设置',p=>{
      const channels=[['volume','主音量'],['musicVolume','背景音乐'],['sfxVolume','音效']];
      if(window.KGAME_PRODUCT_MODE)channels.push(['ambienceVolume','环境音']);
      for(const [key,name]of channels){
        const row=el('label',null,'sound-setting'),nameNode=el('span',name),input=el('input'),value=el('output');
        // Migrated room levels can be smaller than one slider step. Home must still reach true silence.
        const percent=soundSettings[key]*100,tiny=percent>0&&percent<1;
        input.type='range';input.min='0';input.max='100';input.step='1';input.value=String(tiny?1:Math.round(percent));
        input.setAttribute('aria-label',name);value.value=tiny?'<1%':input.value+'%';
        input.setAttribute('aria-valuetext',tiny?'不足 1%':value.value);
        input.oninput=()=>{G.audio.handleUserGesture();soundSettings[key]=Number(input.value)/100;value.value=input.value+'%';input.setAttribute('aria-valuetext',value.value);try{localStorage.setItem(SAVE+'-sound',JSON.stringify({...soundSettings,mixVersion:2}));}catch{}applySound();if(state)Object.assign(state.settings,soundSettings);};
        row.append(nameNode,input,value);p.append(row);
      }
      if(window.KGAME_PRODUCT_MODE)button('导入行程记录',()=>{const parent=readerParent;importRunReader();readerParent=()=>{settingsReader();readerParent=parent;};},p,false,'settings-import');
    });reader.classList.add('settings-reading');
  }
  const randomSeed=()=>crypto.getRandomValues(new Uint32Array(2)).join('').slice(0,12);
  function updateHeader(){document.querySelector('#open-pause').hidden=!view;document.querySelector('#run-ledger').hidden=true;document.querySelector('#game-shell').dataset.continuity=hasContinuity()?'1':'';}
  async function continuePassage(id){
    if(busy)return;
    if(!storyReads.includes(id)){storyReads.push(id);persist();}
    if(id===5&&view.phase==='Complete'){
      // Hide the old reading underneath the film before its modal can leave the top layer.
      const shell=document.getElementById('game-shell');
      if(shell.classList.contains('sealed-passage')||shell.hasAttribute('data-ending-pending'))return;
      shell.dataset.endingPending='';
      let release, timer;
      const passage=document.querySelector('#reference-story-stage.passage:not([hidden])');
      if(passage)passage.inert=true;
      try{
        // Stay on the readable last paragraph while the paintings finish
        // decoding. A missing image must never prevent reaching the ledger.
        await Promise.race([window.KGameEra?.prepareEnding?.(),new Promise(resolve=>{timer=setTimeout(resolve,650);})]);
        shell.classList.add('sealed-passage');
        release=await window.KGameEra?.epilogue(view,continuityCopy);
        await openRunReport();
      }finally{
        clearTimeout(timer);release?.();
        if(passage)passage.inert=false;
        delete shell.dataset.endingPending;
        shell.classList.remove('sealed-passage');
      }
      return;
    }
    const next=view.phase;
    const changeChapter=next==='Map'&&(id===2||id===4)&&!C.passage(continuityCopy,storyView(view).continuity,storyReads);
    const nextReading=id===1?'chapterTwo':id===3?'chapterThree':null;
    const options=changeChapter?{chapter:{id,draw}}:nextReading&&window.KGAME_PRODUCT_MODE?
      {narrative:{kind:nextReading,draw}}:undefined;
    await presentPage('passage:'+id,next,()=>prepareScene(view),render,options);
  }
  function render(){
    onboarding.observe(view);
    const previousPresentation=sceneAdapter.state||state||{scene:'title',title:{mode:entryMode||'menu'}};
    entryMode=null;starterSheet=null;
    const keepEvent=isEventResult(view);
    sceneAdapter.hide(previousPresentation,keepEvent);
    KGameHeritage.surface(view,true);
    if(!hasContinuity()&&view.combat?.isElite&&!nemesis.encounters.some(e=>e.act===view.act&&e.floor===view.floor)){
      if(!nemesis.id)nemesis.id=enemyTemplate(view.combat.enemies[0],0,view).id;
      nemesis.encounters.push({act:view.act,floor:view.floor,actor:view.combat.enemies[0].actor,result:'交锋中'});
      persist();
    }
    const passage=hasContinuity()?C.passage(continuityCopy,storyView(view).continuity,storyReads):null;
    updateHeader();applySound();syncRunSound(view,passage);
    surface.hidden=true;
    document.querySelector('#potionbar').replaceChildren();
    if(view.phase!=='Combat'||passage)combatBelt?.hide();
    if(view.phase==='Combat'||passage||view.phase==='Complete')journeyBar?.hide();else journeyBar?.render(view);
    if(!passage&&(view.combat||journeyBar)&&view.phase!=='Complete')prepareBag();
    if(passage){state=null;sceneAdapter.passage(view,{...passage,next:()=>continuePassage(passage.id),...(window.KGameEra?.passage(storyView(view),passage.id,continuityCopy,initialContinuity)||{})});return;}
    if(view.phase==='Combat'){makeState();if(previousPresentation.scene!=='combat')G.render.journeyMotion.change(previousPresentation,state);draw();if(combatBelt)combatBelt.render(view);else renderPotions();if(view.combat.selection)selectionScreen();return;}
    state=null;
    if(view.shop?.offerRecovery){
      const pool=view.choose.offer;
      const resume=view.phase==='Shop'?'选毕回黑市':'撤招已付。选毕再撤招';
      sceneAdapter.choices({...view,phase:'TransformSelect',actions:pool.map((_,i)=>i)},{
        title:'磨水琉璃',lead:'旧局尚余 '+pool.length+' 张，可任选。'+resume+'。',
        cards:pool,pick:o=>act(view.shop.offerRecovery,o.action),confirm:'收入牌组',
        skip:()=>act(view.shop.offerRecovery,-1),skipLabel:'就此收手'
      });
      return;
    }
    if(sceneAdapter.show(view,lastReceipt))return;
    if(view.phase==='Map')return mapScreen();if(view.phase==='Ancient')return ancientScreen();if(view.phase==='CardReward')return cardReward();if(view.phase==='RelicReward')return rewardScreen();if(view.phase==='Treasure')return sceneAdapter.receipt(view,lastReceipt.split('\n').filter(Boolean));if(view.phase==='Shop')return shopScreen();if(view.phase==='FakeMerchant')return fakeMerchantScreen();if(view.phase==='Rest')return restScreen();if(view.phase==='TransformSelect')return chooseScreen();if(view.phase==='Event')return eventScreen();if(view.phase==='BundleSelect')return bundleScreen();if(view.phase==='CrystalSphere')return sphereScreen();if(view.phase==='Complete')return completeScreen();clearSurface('途中');const row=el('div',null,'actions');view.actions.forEach(a=>button(a===3?'继续前行':'领取',()=>act(a),row));surface.append(row);
  }
  function mapScreen(){sceneAdapter.map(view,atlasContext());}
  function atlasReader(){
    showReader('本程舆图',body=>G.render.referenceAtlas.read(body,view,atlasContext()));
    reader.classList.add('subpage-reading');
  }
  function atlasContext(){
    // Name only the committed opening guardians. Use the same templates as
    // the first portrait in combat. A later replacement has no preview.
    const entryName=id=>{
      const row=wuxiaArt.enemies?.[id],visual=row?.variants?.[0]||row;
      return visual?.template?G.enemies.definitions[visual.template]?.name:null;
    };
    const parties=(view.routePlan?.guardians||[]).map(party=>party.map(entryName));
    const guardians=parties.length&&parties.every(p=>p.length&&p.every(Boolean))
      ?'守关　'+parties.map(p=>p.join('、')).join('，再战'):'';
    const opening=hasContinuity()&&view.act===1&&view.position.y===0?continuityCopy.onboarding:null;
    const motive=opening?(view.continuity.replay?opening.replayFight:view.continuity.retryAct?opening.retryFight:opening.firstFight):null;
    // The goal stays on the map for the whole leg instead of turning into the generic lead after
    // the first stop. 第一程 keeps its opening line (replay / retry their own) until the 原件 is in hand; after
    // that, and in later legs, the leg's task line from 千里送卷 says why the road goes on.
    const first=continuityCopy.onboarding,goal=!hasContinuity()?copy.ui.mapLead:view.act===1&&!view.continuity.milestones?.includes(1)?(view.continuity.replay?continuityCopy.contacts.replay.goal:view.continuity.retryAct?continuityCopy.contacts.retry.goal:first.openingGoal):continuityCopy.onboarding?.legGoals?.[view.act]||continuityCopy.ui.task?.[view.act-1]||copy.ui.mapLead;
    return {guardians,currency:contentCopy.ui.currencyLabel,lead:goal,firstFight:motive,visited:routeVisits.filter(p=>p.act===view.act).map(p=>p.x+':'+p.y),pursuit:hasContinuity()&&window.KGamePursuit?KGamePursuit.mapLine(view,continuityCopy):null,order:hasContinuity()&&window.KGamePursuit?KGamePursuit.mapOrder(view,continuityCopy,G.render.journeyArt.places['act'+(view.act===3?5:view.act)+'-street']?.name.split(' · ')[0],pursuitSourceLabel()):null};
  }
  function chapterIntro(v){
    const c=v.continuity;
    const opening=v.act===1&&!c.replay&&!c.retryAct?continuityCopy.onboarding:null;
    if(opening)return opening.openingBody+'\n\n'+opening.openingGoal;
    const body=v.act===1&&c.replay?continuityCopy.replayIntro:v.act===1&&c.retryAct?continuityCopy.retryIntro:
      continuityCopy.actIntros[v.act-1].replace('{report}',window.KGameEra?.hasReport(c)?continuityCopy.reportNote:'');
    return body.replace('{memory}',c.history?.length?continuityCopy.oldReports:'').replace(/([。！？])(?=.)/g,'$1\n');
  }
  function ancientScreen(){
 

    if(!seenActs.includes(view.act)||view.ancient.proceed)journeyBar?.hide();else journeyBar?.render(view);
    if(!seenActs.includes(view.act)){
      const contact=window.KGAME_PRODUCT_MODE&&modern(currentRules())&&view.act===1&&!view.ancient.proceed;
      const prepareContact=()=>contact?Promise.allSettled([G.render.journeyArt.rewardArt(view),
        ...view.actions.map(a=>sceneAdapter.good('relics',view.ancient.options[a],a)).map(o=>o.artPath||G.render.assets.getRelicPath(o.id))]
        .map(path=>G.render.assets.getImageEntry(path).image.decode())):Promise.resolve();
      const next=()=>presentPage('act-intro','ancient-choices',prepareContact,()=>{
        seenActs.push(view.act);persist();ancientScreen();if(contact)G.audio.playUiCue('clasp');
      },contact?{narrative:{kind:'contact',draw}}:undefined);
      const body=hasContinuity()?chapterIntro(view):(copy.ui.branches.find(b=>b.id===view.character)?.acts[view.act-1]||'').replace(/([。！？])(?=.)/g,'$1\n');
      sceneAdapter.passage(view,{title:'第 '+view.act+' 程',body,next,...(window.KGameEra?.intro(view)||{})});
      return;
    }
    const stop=hasContinuity()&&(view.act===1?
      (view.continuity.replay?continuityCopy.contacts.replay:view.continuity.retryAct?continuityCopy.contacts.retry:continuityCopy.onboarding):
      (modern(currentRules())?continuityCopy.contacts?.[view.act]:null));
    if(view.ancient.proceed){sceneAdapter.passage(view,{title:copy.ui.ancientTitle,art:view.act===2?G.render.journeyArt.rewardArt(view):undefined,body:(stop?.contactDone??copy.ui.ancientDone)+(lastReceipt?'\n\n'+lastReceipt:''),button:'启程',next:()=>act(view.actions[0])});return;}
    const contact=modern(currentRules())&&view.act===1;
    sceneAdapter.choices(view,{title:copy.ui.ancientTitle,lead:stop?.contactLead??copy.ui.ancientIntro,ancient:contact||view.act===3,contact,goods:view.actions.map(a=>({...sceneAdapter.good('relics',view.ancient.options[a],a),enabled:true})),pick:o=>act(o.action),confirm:'收下旧物'});
  }
  // Cards offered by an encounter on this floor (五方讲席 and the like) are not 临阵所得.
  function contactReceipt(){
    return lastReceipt.replace(/^获得旧物 /gm,'已收下 · ');
  }
  function isLanternOffer(model){
    const r=model.rewards;
    return KGameRules.atLeast(model.rules,14)&&r?.cards?.[0]?.key==='LANTERN_KEY'&&
      !r.cards.slice(1).some(Boolean)&&!r.fourth;
  }
  function roomEventOffer(){
    return !battleRewardRoom(view)&&eventOrigin?.act===view.act&&eventOrigin?.floor===view.floor;
  }
  function cardReward(){const shop=view.rewards.shopSource,contact=G.render.journeyArt.openingFollowUp(view),cards=view.rewards.cards.slice(0,3).flatMap((c,i)=>c?[{...c,referenceAction:i}]:[]);if(view.actions.includes(5)&&view.rewards.fourth)cards.push({...view.rewards.fourth,referenceAction:5});const keyOffer=isLanternOffer(view);const offered=!contact&&roomEventOffer();sceneAdapter.choices(view,{title:keyOffer?'暗门铜钥':shop?'铜铸浑仪 · 第 '+(6-view.rewards.left)+' 选':contact?'暗桩招谱':offered&&copy.ui.eventRewardTitle||copy.ui.cardRewardTitle,lead:keyOffer?'收下带往下一程，或将钥匙留下。':shop?'五次选招，可取一式，也可放弃本次。':contact?contactReceipt():[offered?burdenReceipt():'',onboarding.rewardLead(view.actions.includes(3))].filter(Boolean).join('\n'),choiceLabel:keyOffer?'点选钥匙':contact?'选择一式收入牌组':undefined,cards,contact,direct:!contact&&!window.KGAME_MOBILE,battleDraft:!contact&&battleRewardRoom(view),confirm:keyOffer?'收下钥匙':undefined,skipLabel:keyOffer?'留下钥匙':copy.ui.cardRewardSkipLabel,pick:o=>act(o.action),skip:view.actions.includes(3)?()=>act(3):null,extra:view.actions.filter(a=>a>=4&&a!==5).map(a=>({label:({4:'舍牌换取进展',6:'重抽本次候选'})[a]||'继续',run:()=>act(a)}))});}
  function rewardScreen(){
    const contact=G.render.journeyArt.openingFollowUp(view),goods=[],r=view.rewards;
    const queue=view.eventInfo?.searchQueue;
    const pending=queue&&[
      queue.noGold&&queue.gold?'封脉膏在身，收不得铜钱。':queue.gold>1?'铜钱待领 '+queue.gold+' 笔':'',
      queue.medicine>1?'药待领 '+queue.medicine+' 瓶':'',
      queue.cards>1?'还能选招 '+queue.cards+' 次':''
    ].filter(Boolean).join('\n');
    const skipGoods=()=>queue?confirmRisk('放弃余货','尚未领取的货物都会留在货栈。','放弃余货',()=>act(3),'接着领'):act(3);
    let action=0;for(const [present,group,id,name,text]of [[r.gold,'relics',0,'铜钱 × '+r.gold,'收进行囊'],[r.potion,'potions',r.potion],[r.relic,'relics',r.relic],[r.card,'relics',0,'招式',copy.ui.rewardEntryDescription]])if(present){const a=action++,o=sceneAdapter.good(group,id,a,0,!id?(name==='招式'?'secret_manual':'heavy_money_bag'):undefined);if(name)Object.assign(o,{name,description:text,confirmLabel:name==='招式'?copy.ui.rewardEntryConfirm:undefined});
      if(name==='招式'&&isLanternOffer(view)){
        const key=copy.cards.LANTERN_KEY;
        Object.assign(o,{name:key.name,description:key.text,text:key.text,confirmLabel:'查看钥匙'});
      }
      if(!id&&group==='relics'&&name!=='招式')o.coins=r.gold;o.enabled=a<3&&view.actions.includes(a);if(!r.shopSource&&group==='potions'&&r.potion&&!o.enabled){
      const sealed=view.relics.find(r=>item('relics',r.defId).key==='SOZU');
      if(sealed)o.description='身带'+item('relics',sealed.defId).name+'，收不得药。'+o.description;
      else if(view.potions.every(Boolean))o.description='药囊已满，先腾出一格再领取。'+o.description;
    }goods.push(o);}
    for(const a of view.actions.filter(a=>a<3&&a>=action))goods.push({...sceneAdapter.good('relics',0,a),name:'招式',description:copy.ui.rewardEntryDescription,confirmLabel:copy.ui.rewardEntryConfirm,enabled:true});
    if(!goods.length&&view.actions.includes(3))return sceneAdapter.receipt(view,lastReceipt.split('\n').filter(Boolean));
    // A full belt can still be emptied here. A sealed one cannot accept a reward.
    const canSwap=r.potion&&view.potionActions?.some(a=>a>=1000&&a<1100)&&!view.relics.some(r=>item('relics',r.defId).key==='SOZU');
    const skipLabel=r.shopSource?'舍弃此份':queue?'放弃余货':(goods.some(o=>o.enabled)||canSwap)?'放弃余下奖励':'继续上路';
    sceneAdapter.choices(view,{title:r.shopSource?'熬药铁釜 · 第 '+(6-r.left)+' 份':contact?copy.ui.ancientTitle:roomEventOffer()&&view.eventInfo?.key&&view.eventInfo.key!=='RESULT'&&copy.ui.eventRewardTitle||copy.ui.rewardTitle,lead:pending|| (r.shopSource?(view.potions.every(Boolean)?'药囊已满。先取舍囊中旧药，再领这一份。':'取用或舍弃此份，五份处理完再回黑市。'):journeyBar?lastReceipt.split('\n').filter(s=>!/^铜钱 \+\d+$/.test(s)).join('\n'):lastReceipt),overview:!r.shopSource,direct:true,goods,contact,pick:o=>act(o.action),confirm:'领取',skip:view.actions.includes(3)?skipGoods:null,skipLabel,extra:view.actions.filter(a=>a>=4&&a<=6).map(a=>({label:'丢弃第 '+(a-3)+' 瓶药',run:()=>act(a)}))});}
  function shopScreen(){sceneAdapter.show(view,lastReceipt);}
  function restScreen(){sceneAdapter.show(view,lastReceipt);}
  function removalOverview(cards){
    const groups=new Map(),sameName=new Map();
    for(const [at,c] of cards.entries()){
      // Group views only. Every choice and the confirmation continue to use
      // the original absolute index, including two copies with the same art.
      const key=JSON.stringify(c);
      let group=groups.get(key);
      if(!group){
        const marks=[],enchant=enchantment(c.enchantment),v=c.variation;
        if(enchant)marks.push(enchant.name+(c.enchantAmount>1?' '+c.enchantAmount:''));
        if(v?.bonusDamage)marks.push('伤害 +'+v.bonusDamage);
        if(v?.bonusBlock)marks.push('架势 +'+v.bonusBlock);
        if(c.replay)marks.push('复出 '+c.replay);
        const label=[textCard(c).name,...marks].join(' · ');
        group={label,at:[],available:[]};
        groups.set(key,group);
        sameName.set(label,(sameName.get(label)||0)+1);
      }
      group.at.push(at);
      if(view.actions.includes(at))group.available.push(at);
    }
    for(const g of groups.values())if(sameName.get(g.label)>1)g.label+=' · 第 '+(g.at[0]+1)+' 张';
    return {total:cards.length,groups:[...groups.values()]};
  }
  function rescueName(quote){
    return quote?.tail?item('relics',quote.tail).name:
      quote?.potionSlot>=0?item('potions',view.potions[quote.potionSlot]).name:'';
  }
  function pendingInjury(quote){
    if(!quote)return '';
    const rescue=rescueName(quote);
    const gain=quote.beforeGain?'入组先回 '+quote.beforeGain+' 气血，再失去 ':'选定后失去 ';
    return gain+quote.loss+' 气血，'+(rescue?'消耗「'+rescue+'」，恢复至 '+quote.remaining+'。':
      quote.remaining?'余 '+quote.remaining+'。':'此行到此为止。');
  }
  const bookStudies=['SHARP','NIMBLE','SWIFT'];
  function chooseScreen(){
    const pool=view.choose.offer.length?view.choose.offer:view.deck;
    // A book can otherwise open on a full spread of unselectable cards.
    // Preserve original deck indices even across duplicate cards and pages.
    const studying=KGameRules.atLeast(view.rules,14)&&view.choose.kind==='Enchant'&&
      view.eventInfo?.key==='SELF_HELP_BOOK'&&!view.choose.offer.length;
    const study=studying&&copy.enchantments[bookStudies[actions.findLast(m=>m.action<1000)?.action]];
    const transforming=['TransformToRandom','TransformToRandomUpgraded'].includes(view.choose.kind);
    const cards=studying?pool.flatMap((c,i)=>view.actions.includes(i)?[{...c,referenceAction:i}]:[]):
      transforming?pool.map(c=>c.type==='Curse'?{...c,selectionNote:'只会换成另一张诅咒'}:c):pool;
    const title=view.choose.optional&&view.choose.offer.length?'磨水琉璃':({Remove:'选择删去的招式',Upgrade:'选择精进的招式',Duplicate:'选择复制的招式',Enchant:'选择附加效果的招式',TransformToRandom:'选择替换的招式'})[view.choose.kind]||'选择招式';
    const contact=G.render.journeyArt.openingFollowUp(view);
    const offer=view.choose.offer.length>0;
    const removal=!offer&&['Remove','RemoveTaggedBasic'].includes(view.choose.kind)&&
      KGameRules.atLeast(view.rules,14)?removalOverview(pool):null;
    // Multi-pick offers (e.g. two cards in a row) state the real remaining count.
    const picksLeft=Math.max(1,Number(view.choose.picks)||1);
    const done=view.choose.done;
    const mayStop=Number.isInteger(done)&&view.actions.includes(done);
    // Adding offered cards takes one press with a mouse; removal, upgrade and other deck edits keep their confirmation.
    const direct=offer&&!contact&&!window.KGAME_MOBILE;
    const offerHint=mayStop?'至多再选 '+view.choose.remaining+' 张，随时可收手。':view.choose.optional&&offer?'余 '+pool.length+' 张，可任选，也可就此收手。':offer?(picksLeft>1?'还可选 '+picksLeft+' 张收入牌组。':onboarding.rewardLead(view.choose.optional&&view.actions.includes(pool.length))):'';
    const {healthByPick,pendingHealth}=view.eventInfo||{};
    const injury=healthByPick?'失去 '+pendingHealth.loss+' 气血。先点一式，查看受伤后还剩多少气血。':pendingInjury(pendingHealth);
    const backdrop=eventChoiceArt(view),incense=backdrop&&eventOrigin.key==='AROMA_OF_CHAOS';
    const focus=incense&&view.choose.kind==='Upgrade';
    sceneAdapter.choices(view,{backdrop,title:incense?'文昌阁 · '+(focus?'抱元守一':'任其散乱'):contact?'暗桩招谱':study?'选择招式 · '+study.name:title,lead:[injury,study&&study.text.replaceAll('{amount}',2),contact?contactReceipt():burdenReceipt(),offerHint].filter(Boolean).join('\n\n'),direct,
      pickNotes:healthByPick?.map(pendingInjury),
      choiceLabel:incense?(focus?'选一招精进':'选一招换成随机新招'):contact?(offer?'选择一式收入牌组':title):undefined,
      cards,compareUpgrade:view.choose.kind==='Upgrade',contact,removal,pick:o=>act(o.action),confirm:removal?'确认撤去':contact&&offer?'收入牌组':'确认选择',
      skip:mayStop?()=>act(done):view.choose.optional&&view.actions.includes(pool.length)?()=>act(pool.length):null,skipLabel:offer||mayStop?'就此收手':'跳过'});
  }
  function selectionScreen(){combatChoice.show(view,copy.ui.selections);}
  // Display-only prices from the event handlers. For training the two-point
  // increase precedes the hit, so only the net loss tests the lethal threshold.
  function eventLoss(info,action){
    if(!isWuxia())return 0;
    if(info.key==='SLIPPERY_BRIDGE'&&action===1)return 3+info.page;
    if(info.key==='ABYSSAL_BATHS'&&action===0)return 1+info.page;
    if(info.key==='COLOSSAL_FLOWER'&&action===1)return 5+info.page;
    if(info.key==='ROUND_TEA_PARTY'&&info.page===1&&action===0)return 11;
    if(info.page)return 0;
    const prices={
      THIS_OR_THAT:[6],JUNGLE_MAZE_ADVENTURE:[18],BRAIN_LEECH:[0,5],
      DOLL_ROOM:[0,5,15],HUNGRY_FOR_MUSHROOMS:[0,15],DENSE_VEGETATION:[8],
      STONE_OF_ALL_TIME:[0,6],ROOM_FULL_OF_CHEESE:[0,14],TRASH_HEAP:[8],
      SUNKEN_STATUE:[0,7],SPIRIT_GRAFTER:[0,10],THE_LEGENDS_WERE_TRUE:[0,8],WHISPERING_HOLLOW:[0,9]
    };
    return prices[info.key]?.[action]||0;
  }
  // The offered card comes from the same rule as acquisition, including the
  // relic which adds a second copy. The prose only describes the other terms.
  function burdenTerms(info,a,b){
    const d=textCard(b.card);
    const terms={
      UNREST_SITE:'恢复全部气血。',
      FIELD_OF_MAN_SIZED_HOLES:b.remove?'自选撤去 '+b.remove+' 张招式。':'没有能撤去的招式。',
      LUMINOUS_CHOIR:'自选撤去 '+b.remove+' 张招式。',
      WELLSPRING:'自选撤去 1 张招式。',
      GRAVE_OF_THE_FORGOTTEN:'选一张可修习的消耗牌，令其不再消耗。',
      LOST_WISP:'取走「'+copy.relics.LOST_WISP.name+'」。',
      SUNKEN_TREASURY:b.gold?'取走官银，得 '+b.gold+' 文。':'受封脉膏所限，得不到铜钱。',
      THIS_OR_THAT:storyKey()==='root:family'?'救出小满，葛木匠脱身。得一件旧物。':'撬开雕花匣，得一件旧物。',
      PUNCH_OFF:'可领一件旧物。',
      CRYSTAL_SPHERE:info.search?`可用 ${info.search.credit} 工。掀油布用 ${info.search.lift} 工，拨碎木用 ${info.search.pick} 工。`:'搜检 6 次。',
      TRIAL:info.page===1?(a?(b.upgrades?'自选精进 '+b.upgrades+' 张牌。':'没有可精进的牌。'):'获得两件旧物。'):
          info.page===2?(b.gold?'获得 '+b.gold+' 铜钱。':'受封脉膏所限，得不到铜钱。'):a?'自选 2 张牌换成随机招式。':'连续选取两次招式奖励。'
    };
    const prefix=terms[info.key]||'';
    const summary={
      NORMALITY:'留在手中时，每回合最多出 3 张牌。',
      GREED:'这张牌不能打出，也不能在黑市撤去。',INJURY:'不可打出。',CLUMSY:'不可打出，虚无。',
      GUILTY:'不可打出，5 场交锋后移除。',POOR_SLEEP:'保留，不可打出。',
      REGRET:'回合末在手，每张手牌失 1 气血。',SHAME:'回合末在手，获 1 层脆弱。',
      DOUBT:'回合末在手，获 1 层虚弱。',DECAY:'回合末在手，受 2 点伤害。',
      DEBT:'回合末在手失10铜钱。',SPORE_MIND:(b.card.cost>=0?b.card.cost+' 体力，':'')+'消耗。'
    }[b.card.key]||d.text;
    const prompt=info.key==='SUNKEN_TREASURY'?prefix+'牌组添 '+b.count+' 张「'+d.name+'」。':prefix+'加入「'+d.name+'」× '+b.count+'。';
    return {prompt,detail:prompt+summary};
  }
  function eventScreen(){
    const info=view.eventInfo,e=eventCopy(info.key),result=isEventResult(view);
    if(result)return eventResult();
    if(!storyKey()&&!info.page)window.KGameEra?.eventSeen?.(info.key);
    const r14=KGameRules.atLeast(view.rules,14);
    const page=info.page>0?(copy.ui.eventPages?.[info.key+':'+info.page]||copy.ui.eventPages?.[info.key+':later']):null;
    let body=page?.body||e?.body||copy.ui.eventFallback,warning=!page?e?.risk:'';
    if(r14&&info.key==='RELIC_TRADER'){
      body='鬼市上只剩一个蒙面老汉。他把旧物全盖在黑布下，换完才肯揭布。';
      warning=info.trade?.relics?.length?'选一件随身旧物交给他，换来的东西得过了手才知道。':'他没看中你身上的物件。';
    }
    if(r14&&info.key==='SYMBIOTE'&&!view.actions.includes(0))
      warning=e.options.find(o=>o.id==='APPROACH_LOCKED')?.text;
    if(r14&&info.key==='TRIAL'&&!page)warning='接令后须裁断一桩案子，可能有负担牌入组。';
    const meal=info.key==='ENDLESS_CONVEYOR',tablet=info.key==='TABLET_OF_TRUTH';
    const noUpgrade=(meal||tablet)&&!view.deck.some(c=>c.upgrade);
    if(tablet&&info.page>1){
      body=({2:'第二段刻在碑侧。你照着走了一趟，回到碑前，额上的汗已滴到了石头上。',
        3:'碑背还有一行小字。你蹲下去看，起身时眼前一黑，忙扶住了碑角。',
        4:'碑文到此为止。你慢慢松开扶碑的手，掌心里尽是石屑。'})[info.page]||body;
    }
    if(tablet&&info.page&&eventOrigin?.key===info.key){
      const learned=C.eventCardLines(eventOrigin,view.deck);
      if(learned?.length){
        const names=learned.filter(l=>l.startsWith('精进　')).map(l=>l.split(' → ')[1]);
        body+='\n'+(names.length?'已精进　'+names.join('、'):learned[0]);
      }
    }
    if(meal){
      const bottle=info.value0===5;
      if(!info.page)body+=bottle?'伙计在碟边搁下一只小瓶。\n“菜在这儿吃，这瓶留着路上用。一共四十文。”':'\n伙计揭了笼屉。“一碟四十文。您尝过了，我再端下一碟。”';
      else {
        const bought=eventOrigin?.key===info.key&&eventGoods().find(g=>g.group==='potions'&&lastReceipt.split('\n').includes('获得 '+g.name));
        if(bought)body=(bought.name===copy.potions.FIRE_POTION.name?'伙计把油灯挪远了些。“这是猛火油，收好了，别洒出来。”':'伙计递过一只小瓶。“塞子给您摁紧了。”')+'\n'+bought.name+'已收入药囊。';
        else if(info.page%2)body='伙计撤了空碟，抹了抹桌上的油星。“再来一碟？”';
      }
      if(!view.actions.includes(0)&&!bottle&&view.gold<40)warning='再点一碟还差 '+(40-view.gold)+' 文。';
    }
    const payout=(amount,verb='收下')=>amount?verb+' '+amount+' 铜钱。':'受封脉膏所限，得不到铜钱。';
    const historian=r14&&info.key==='WAR_HISTORIAN_REPY';
    if(historian){
      if(info.page===2)body='你开了樟木箱，老先生还关在铁笼里。剩下的钥匙可以救他出来。';
      else if(info.page===1)body='老先生已经出来了。你还有一把暗门铜钥，可以打开樟木箱。';
      const keys=view.deck.filter(c=>c.key==='LANTERN_KEY').length;
      warning=keys>1?'手里有 '+keys+' 把暗门铜钥，开一把锁用去一把。':'开锁会用去一把暗门铜钥。';
    }
    const format=s=>String(s||'').replaceAll('{cost}',storyKey()&&info.key==='CRYSTAL_SPHERE'?info.value0:info.cost);
    const options=[];
    // A full belt must not remove the explanation or charge for a reroll.
    if(r14&&info.key==='ENDLESS_CONVEYOR'&&info.value0===5&&!view.actions.includes(0)){
      const sealed=view.relics.find(r=>item('relics',r.defId).key==='SOZU');
      if(sealed)warning='这一碟附一瓶药。身带'+item('relics',sealed.defId).name+'，无法收药。';
      else if(view.gold<40)warning='这一碟附一瓶药，还差 '+(40-view.gold)+' 文。';
      else if(view.potions.every(Boolean))options.push({action:'bag',label:'整理药囊',detail:'药囊已满。腾出一格再点菜，尚未扣钱。',run:()=>potionReader()});
    }
    for(const a of view.actions){
      // Once training or dining has started, both exits do the same thing.
      // Keep action 3 valid for existing replays, but only show the named exit.
      if((tablet||meal)&&info.page>0&&a===3&&view.actions.includes(1))continue;
      // Locked copy variants describe disabled versions of an option; they are not
      // additional rule actions and must not shift later paid choices or the exit.
      let o=page?.offers?.[info.offer?.[a]]||page?.options?.[a]||eventOption(view,e,a),name=a===3?'离开':result?'继续':o?.name||'继续',text=result?'':format(o?.text),risk=!page?o?.risk:null;
      if(risk==='无')risk=null;
      if(!page&&info.key==='THE_LEGENDS_WERE_TRUE'&&a===0&&KGameRules.atLeast(view.rules,10)&&view.act<3)text='带走「赃银暗图」。下一程可按舆图上的标记找银子。';
      let trade=null;
      if(info.trade&&a<3){
        risk=null;
        const elder=info.key==='RANWID_THE_ELDER',t=info.trade;
        if(elder&&a===1){
          name='付 '+t.price+' 铜钱';
          text=t.price===0?'身无分文，老叟也肯给一件旧物。':
            (t.price<100?'不足百文，交出身上全部铜钱。':'')+'换一件未知旧物。余 '+(view.gold-t.price)+' 铜钱。';
        }else{
          const potion=elder&&a===0,id=potion?view.potions[t.slot]:elder?t.relic:t.relics[a];
          if(id){
            const count=elder&&!potion?'两':'一';
            trade=item(potion?'potions':'relics',id);
            name='交出「'+trade.name+'」';
            text=(potion?'药囊第 '+(t.slot+1)+' 格。':'')+'换回'+count+'件未知旧物。　原物效用　'+trade.text;
          }else{
            name='收手';text='没有可换的旧物，空手离开。';
          }
        }
      }
      if(info.key==='TRIAL'&&!info.page&&a===1&&r14){
        text='一经推辞便不能直接离开。改口可接令裁断，抗拒到底则本局判负，保命物无效。';risk=null;
      }
      if(info.key==='TRIAL'&&info.page===4&&a===1)
        text='执意抗命，立即判负。保命物无效。';
      // Use the same resolved name and cleaned effect as the inventory.
      const relic=o?.relic||(info.key==='TEA_MASTER'&&a<3?o?.id:null);
      if(relic&&isWuxia()){
        const def=catalog.relics.find(r=>r.entry===relic);
        if(def){
          const d=item('relics',def.id);
          if(info.key==='TEA_MASTER'&&!storyKey())text=continuityCopy.mechanics.TEA_MASTER[relic];
          text=text.replaceAll('{relic}',d.name)+d.text;risk=null;
        }
      }
      // In r11 the second doll page accepts skip but leaves the same offer open.
      // The first page still has its ordinary exit. Never send a substitute move.
      if(info.key==='DOLL_ROOM'&&info.page>0&&a===3&&info.dolls.length&&view.rules===KGameRules.id(11))continue;
      if(info.key==='DOLL_ROOM'&&info.page>0&&info.dolls[a]){const d=item('relics',info.dolls[a]);name=d.name;text=d.text;}
      if(!storyKey()&&info.key==='REFLECTIONS'&&a===1&&info.shatter){
        const {copies,curses}=info.shatter;
        name+=' · '+copies+' → '+(copies*2+curses)+' 张';
        text='整副复制，含祸患、精进与附着。另添'+curses+'张「'+copy.cards.BAD_LUCK.name+'」，回合结束时留在手中，每张失13气血。';
        risk=null;
      }
      if(!storyKey()&&info.key==='SPIRIT_GRAFTER'&&a===1&&info.graftHasTarget!=null){
        text=info.graftHasTarget?'自选一招精进，选定后震断银针。':'没有可精进的招式。震断银针仍会受伤。';
      }
      if(!storyKey()&&info.key==='SAPPHIRE_SEED'&&info.seedHasTarget!=null){
        if(a===0){
          const restore=Math.min(9,view.maxHp-view.hp);
          text=(restore?'恢复 '+restore+' 气血。':'气血已满。')+(info.seedHasTarget?'自选一招精进。':'没有可精进的招式。');
        }
        if(a===1)text='自选一招附加蓄锐。每场交锋首次打出时，获得 1 体力。';
      }
      if(!storyKey()&&info.key==='STONE_OF_ALL_TIME'&&a===0){
        const bottles=view.potions.filter(Boolean).map(id=>item('potions',id).name),n=bottles.length;
        name='负囊举石';
        text='气血上限 +10。';
        if(info.stoneRandom&&n>1){
          const names=bottles.join('、');
          text+='随机损失1瓶，每瓶几率 1/'+n+'。'+(names.length<=19?names+'。':'囊中'+n+'瓶均在内。');
        }else text+='损失「'+bottles[0]+'」。';
        risk=null;
      }
      if(info.key==='SLIPPERY_BRIDGE'&&a===0){text='失去 '+textCard(view.deck[info.value0]||{}).name+'。';risk=null;}
      if(info.key==='SLIPPERY_BRIDGE'&&a===1){text='暂时护住这页。随机重抽，仍可能抽到同一张牌。';risk=null;}
      if(info.key==='ABYSSAL_BATHS'&&a===0){text='气血上限与当前气血各增加2，随后受伤，失去'+(3+info.page)+'点气血。';risk=null;}
      if(info.key==='COLOSSAL_FLOWER'&&a===0){
        if(info.page)name=info.goldGain===0?'离开':'收钱离开';
        text=info.goldGain==null?'取走'+[35,75,135][info.page]+'铜钱。':payout(info.goldGain,'取走');
      }
      if(info.key==='COLOSSAL_FLOWER'&&a===1){
        if(info.page===2)text='取走'+copy.relics.POLLINOUS_CORE.name+'。';
        else text=info.deeperGoldGain==null?'继续往里探，可取的铜钱增至'+[75,135][info.page]+'。':
          '继续往里探，'+payout(info.deeperGoldGain,'下回可取');
      }
      if(info.key==='AROMA_OF_CHAOS'&&a<2)text=a?'自选 1 张牌精进。':'自选 1 张牌，换成随机新牌。';
      if(tablet&&a===1&&info.page>=4&&!view.actions.includes(0)){name='收拳离开';text='';}
      if(tablet&&a===0){
        const cap=view.maxHp-info.cost,clamp=cap<view.hp?'，当前气血 '+view.hp+' → '+cap:'';
        const increase=noUpgrade?'没有可精进的牌。':info.page===4?'精进全部可精进的牌。':'随机'+(info.page?'再':'')+'精进 1 张牌。';
        text=cap<=0?'这一段要耗 '+info.cost+' 点气血上限。上限将降至 1，气血归零，此行到此为止。':
          '气血上限 '+view.maxHp+' → '+cap+clamp+'，'+increase+(info.page?'':'往后每段代价更高，读过这段就不能在此养伤。');
        risk=null;
      }
      if(meal&&a===1&&!info.page&&noUpgrade)text='不花钱。没有可精进的牌，看完便离开。';
      if(meal&&a===0){
        name=info.page?'再来一碟':'点这碟菜';
        text='花 40 文'+({1:'，气血上限与当前气血各加 4 点。',2:noUpgrade?'。没有可精进的牌，仍要付钱。':'，随机精进 1 张牌。',3:'，自选 1 张牌换成随机新牌。',4:'，得 1 张杂学牌。',5:r14?'。随菜得 1 瓶药，收入药囊。':'。随菜附 1 瓶药。',6:'，恢复 10 点气血。',7:info.goldGain==null?'，得 75 文。':'。'+payout(info.goldGain,'获得'),8:'，得一式特殊招式。'})[info.value0];
        risk=null;
      }
      if(r14&&info.key==='THE_LANTERN_KEY'){
        if(!info.page&&a===0)text='交还钥匙，'+payout(info.goldGain??100);
        if((!info.page&&a===1)||(info.page===1&&a===0))
          text='迎战。胜后可收下「'+copy.cards.LANTERN_KEY.name+'」替代普通招式奖励，留到下一程可开锁。';
      }
      if(historian&&a<2){
        name=a===0?'打开铁笼':'打开木箱';
        text='用去一把暗门铜钥。'+(a===0?'放出老儒，获「'+copy.relics.HISTORY_COURSE.name+'」。':'可领两件旧物、两瓶药。');
        risk=null;
      }
      if(info.key==='LUMINOUS_CHOIR'&&a===1)text+=' 支付 '+info.value0+' 铜钱。';
      if(info.key==='CRYSTAL_SPHERE'&&a===0){
        if(info.search)text=`付 ${info.value0} 文工钱，可用 ${info.search.cash} 工。掀油布用 ${info.search.lift} 工，拨碎木用 ${info.search.pick} 工。`;
        else if(storyKey())text=text.replaceAll('{cost}',info.value0);
        else text+=' 支付 '+info.value0+' 铜钱。';
      }
      if(info.key==='WHISPERING_HOLLOW'&&a===0)text='支付 '+info.value0+' 铜钱，获得2瓶药。';
      // Clarify an interception already offered by this option. Nothing
      // about an undiscovered reunion or a different route is previewed.
      let offersCover=!!o?.interception;
      if(info.key==='THE_FUTURE_OF_POTIONS'){
        const id=a<3?view.potions.filter(Boolean)[a]:null;
        if(id){
          text='交出 '+item('potions',id).name+'，选择1张已精进的招式。';
          if(a===0&&storyKey()==='echo:school:divided'&&view.continuity.facts.some(f=>f.chain==='school'&&f.helped)){
            text+='老教习还肯替你截一回报。';offersCover=true;
          }
        }
        else{name='离开';text='';risk=null;}
      }
      if(r14&&info.key==='SELF_HELP_BOOK'&&a<3){
        // Since r14, the middle option checks actual block gain, not the Skill tag.
        const skill=copy.enchantments[bookStudies[a]].name;
        text=['选1张攻击牌，伤害加2点。','选1张能获得架势的牌，架势加2点。',
          '选1张心法牌，首次打出抽2张。'][a];
        if(storyKey())text='「'+skill+'」'+text;
        else name+=' · '+skill;
      }else if(storyKey()&&info.key==='SELF_HELP_BOOK'&&a<3){
        const e=copy.enchantments[bookStudies[a]];
        text=text.replaceAll('{enchant}',e.name)+' '+e.text.replaceAll('{amount}',2);
      }
      // A voluntary departure says nothing about cards in the deck.
      if(info.key==='SELF_HELP_BOOK'&&a===3&&(storyKey()||r14&&view.actions.some(id=>id<3)))text='';
      if(storyKey()){
        if(r14&&info.key==='POTION_COURIER'&&a<2){
          const sealed=view.relics.find(r=>item('relics',r.defId).key==='SOZU');
          const offer=a===0?'「'+copy.potions.FOUL_POTION.name+'」3 瓶':'随机罕见药物 1 瓶';
          text=offer+'。'+(sealed?'身带'+item('relics',sealed.defId).name+'，收不得药。':'有空药位才可收。');
          if(!sealed&&a===0)text+=contentCopy.ui.smokeEffect;
        }
        if(r14&&(info.key==='THIS_OR_THAT'&&a===0||info.key==='JUNGLE_MAZE_ADVENTURE'&&a<2)&&
            view.relics.some(r=>item('relics',r.defId).key==='ECTOPLASM'))text=payout(0);
      }
      // Immediate costs only. Leave future relationships undisclosed.
      // The quote is made by the same rules that charge the hit, even when a
      // mandatory card choice lies between here and payment. Old journeys use
      // their original prices and never assume a rescue outside battle.
      const quote=info.healthCosts?.[a],loss=quote?.loss??eventLoss(info,a);
      const remaining=quote?.remaining??Math.max(0,view.hp-loss);
      const rescue=rescueName(quote);
      const canGainLater=!!quote&&['ROUND_TEA_PARTY','TRASH_HEAP'].includes(info.key);
      if(loss){
        if(info.key==='WHISPERING_HOLLOW')text='自选一张牌换成随机招式，选定后受伤。';
        const explicit=['HUNGRY_FOR_MUSHROOMS','THE_LEGENDS_WERE_TRUE','ABYSSAL_BATHS'].includes(info.key);
        const after=quote?.afterGain||0;
        const outcome=rescue?'将消耗「'+rescue+'」，恢复至 '+(remaining-after)+' 气血。':
          remaining?after?'':'余 '+remaining+'。':canGainLater?'气血降至零。若取到的旧物不能救回，此行到此为止。':'此行到此为止。';
        const before=quote?.beforeGain?(info.key==='WHISPERING_HOLLOW'?'入组':'得钱')+'先回 '+quote.beforeGain+' 气血，再':'';
        risk=before+(explicit?'':'失去 '+loss+' 气血，')+outcome+
          (after?'得钱再回 '+after+' 气血，余 '+remaining+'。':'');
        if(info.healthByPick)risk='失去 '+loss+' 气血。'+(!remaining?'选错招式，此行到此为止。':rescue?'有些招式会消耗「'+rescue+'」。':'')+'选招时可逐张查看。';
      }
      const burden=info.burdens?.[a],terms=burden&&burdenTerms(info,a,burden);
      if(terms){text=terms.detail;risk=null;}
      if(r14&&offersCover&&!result){
        const c=view.continuity,ui=contentCopy.ui;
        const conditions=c.blockPreparation?ui.supportAlready:c.memory?'':ui.supportWithoutReport;
        text+=conditions?conditions+ui.supportReminder:ui.supportPreview;
      }
      const lethal=(loss>0&&!remaining)||(info.key==='TRIAL'&&info.page===4&&a===1)||
        (info.key==='TABLET_OF_TRUTH'&&a===0&&info.cost>=view.maxHp);
      const run=()=>{
        if(burden)return cardReader(burden.card,{name,prompt:terms.prompt,commit:()=>act(a)});
        if(trade)return confirmRisk(name,text,'确认交换',()=>act(a));
        if(!lethal&&!rescue)return act(a);
        const title=info.healthByPick?'选招关乎性命':rescue?'将消耗「'+rescue+'」':canGainLater?'此举可能致命':'本局将结束';
        confirmRisk(title,loss?'现有 '+view.hp+' 气血。'+text+' '+risk:text,
          loss?'仍要冒险':'确认选择',()=>act(a));
      };
      options.push({action:a,label:name,detail:[text,risk].filter(Boolean).join(' '),run,hasConfirmation:!!burden||!!trade||!!rescue||lethal,previewCard:!!burden});
    }
    sceneAdapter.event(view,{context:storyKey(),eventId:storyKey()?C.eventId(storyKey()):null,title:result?'此事已了':e?.name||'途中相逢',art:modern(view.rules)?contentArt.events?.[info.key]?.path:null,body:result?lastReceipt:[body,warning!=='无'?warning:''].filter(Boolean).join('\n'),options});
  }
  // The safe way back stays on the left, including when replacing the open medicine sheet.
  function confirmRisk(title,text,accept,commit,cancel='返回',back=()=>reader.close()){
    let safe;
    showReader(title,p=>{
      p.append(el('p',text,'replace-warning'));
      const row=el('div',null,'actions');p.append(row);
      safe=button(cancel,back,row);
      button(accept,()=>{reader.close();commit();},row);
    });
    reader.classList.add('run-import','replace-run');
    safe.focus({preventScroll:true});
  }
  function bundleScreen(){const contact=G.render.journeyArt.openingFollowUp(view),selected=Math.max(0,view.bundle.selected);sceneAdapter.choices(view,{title:contact?'暗桩招谱':'选取一组招式',contact,lead:(contact&&contactReceipt()?contactReceipt()+'\n\n':'')+'第 '+(selected+1)+' 组'+(view.bundle.selected<0?' · 尚未选定':''),cards:view.bundle.cards.slice(selected*3,selected*3+3),group:true,pick:()=>act(2),confirm:'收下整组',extra:[0,1].map(i=>({label:(i===view.bundle.selected?'✓ ':'')+'第 '+(i+1)+' 组',run:()=>act(i)}))});}
  function fakeMerchantScreen(){sceneAdapter.show(view,lastReceipt);}
  let sphereTool=0;
  function sphereScreen(){
    if(view.sphere.total){
      clearSurface();
      surface.replaceChildren();
      return KGameDepot.show({view,surface,el,button,act,title:eventCopy('CRYSTAL_SPHERE')?.name||'货栈搜检',
        receipt:lastReceipt||burdenReceipt()});
    }
    clearSurface(eventCopy('CRYSTAL_SPHERE')?.name||'探查藏物',[lastReceipt?'':burdenReceipt(),'还可探查 '+view.sphere.remaining+' 次'].filter(Boolean).join('　'));const row=el('div',null,'actions');button((sphereTool===0?'✓ ':'')+'大范围',()=>{sphereTool=0;sphereScreen();},row);button((sphereTool===121?'✓ ':'')+'小范围',()=>{sphereTool=121;sphereScreen();},row);surface.append(row);const grid=el('div',null,'sphere');for(let y=0;y<11;y++)for(let x=0;x<11;x++){const a=x*11+y,type=view.sphere.cells[a];button(({hidden:'·',empty:' ',Gold:'钱',CardReward:'牌',Potion:'药',Relic:'物',Curse:'负'})[type]||'·',()=>act(a+sphereTool),grid,!view.actions.includes(a+sphereTool));}surface.append(grid);}
  function aftermaths(){return hasContinuity()?C.aftermaths(continuityCopy,view.continuity,copy,id=>potionDefs.get(id)?.rarity||''):[];}
  // A final roster is not proof of a killing blow. The exchange is an
  // unregistered read of this exact journal; never store it in a save.
  const exchanges=new WeakMap();
  async function collectExchange(v){
    if(!v.defeatFight||v.won||PRACTICE||SAMPLE||actions.length!==v.revision)return;
    try{
      const {exchange:x}=await replaySave({character:v.character,seed:v.seed,rules:v.rules,ascension:v.ascension,initialContinuity,actions},'read-last-exchange');
      if(x&&v===view&&x.turn===v.defeatFight.turn&&x.hp===v.hp&&x.revision===v.revision&&x.combatHp===0){
        const model={...v,combat:v.defeatFight.opening};
        exchanges.set(v,{x,...C.finishLine(x,foe=>enemyTemplate(foe,foe.slot,model).name,id=>item('cards',id).name)});
      }
    }catch{/* The ending is still readable. The detailed reader can retry. */}
  }
  function lastFight(){
    const f=view.defeatFight;
    if(!f||view.won||view.phase!=='Complete')return '';
    return exchanges.get(view)?.detail||'第 '+f.turn+' 回合　开战气血 '+f.opening.hp+'，最后行动前 '+f.hpBefore+'。';
  }
  function digRecord(){
    const d=view.defeatEvent;
    if(!d?.dug||view.won)return '';
    return '抄家废冢　徒手深刨\n气血 '+d.hpBefore+' → '+view.hp+(d.found?'　所得旧物　'+item('relics',d.found).name:'');
  }
  function outcomeText(){
    if(!hasContinuity())return view.hp>0&&view.won?copy.ui.victory:copy.ui.defeat;
    const c=storyView(view).continuity,again=!!c.retryAct&&!c.replay;
    const words=continuityCopy.outcomes;
    const summary=C.outcome(continuityCopy,c,again);
    if(view.won||view.phase!=='Complete')return summary;
    const info=view.defeatEvent||(!view.defeatFight&&view.eventInfo);
    let text=summary;
    if(info?.verdict||(info?.key==='TRIAL'&&info.page===4)){
      text=words.verdict;
    }else if(info?.key&&copy.events?.[info.key]){
      const place=eventCopy(info.key,info.story||'')?.name;
      const injury=({'root:family':words.family,'root:school':words.school,'root:transport':words.transport})[info.story];
      const progress=c.milestones.includes(4)?words.verified:c.milestones.includes(1)?words.carrying:again?words.outside:words.before;
      if(info.dug)return (info.found?'你徒手刨开碎瓷和断刀，摸到了底下那件旧物。':'你徒手往碎瓷和断刀底下刨去。')+'你伤得太重，没能走出废冢。\n'+progress+(c.replay?'\n'+words.retold:'');
      text=(injury||words.event.replace('{事}',place))+progress;
    }else if(c.milestones.includes(4)&&!(view.act===3&&view.defeatFight?.opening.isBoss)){
      text=words.road;
    }
    return c.replay?text+'\n'+words.retold:text;
  }
  function pursuitSource(){
    return C.reportSource(view.continuity);
  }
  function pursuitSourceLabel(){
    const source=pursuitSource();
    if(!source)return '';
    const archive=!runHistory().includes(source),digits='〇一二三四五六七八九十',station=stationAt(source.act,source.floor,source,archive);
    const act=(archive?'旧卷':'此行')+'第'+digits[source.act]+'程';
    if(station===null)return act;
    const num=station<=10?digits[station]:station<20?'十'+digits[station-10]:String(station);
    return act+'第'+num+'站';
  }
  function runHistory(){
    // Inherit() takes at most 32 battles. New battles are appended and are never trimmed mid-run.
    return C.currentHistory(view.continuity,initialContinuity);
  }
  function pursuitOpponents(e){
    const index=view.continuity.history.indexOf(e);
    const record=view.pursuitOpenings?.find(r=>r.index===index&&r.act===e.act&&r.floor===e.floor&&
      r.encounter===e.encounter&&r.generation===e.generation);
    if(!record?.opening?.foes?.length)return '';
    const model={...view,act:e.act,combat:record.opening};
    const names=record.opening.foes.map((foe,i)=>enemyTemplate(foe,i,model).name);
    return '开场对手　'+names.join('、')+'。';
  }
  function pursuitRecord(e){
    const head=C.name(continuityCopy,e.generation);
    return head+(e.disrupted?'当值。':'签令。')+pursuitOpponents(e);
  }
  function pursuitLines(){return runHistory().map(e=>pursuitRecord(e)+' '+journeyPlace(e)+' · '+(e.won?'胜':'败')+' · '+e.turns+' 回合 · 气血 '+e.hp+(e.lastCard?' · '+item('cards',e.lastCard).name:'')+(C.observedStyle(e)?' · '+contentCopy.types[e.memory]:'')+(e.disrupted?' · '+continuityCopy.ui.supportUsed:''));}
  function causalReader(story){
    const ui=contentCopy.ui,c=view.continuity;
    showReader(ui.causeTitle,p=>{
      for(const line of KGameCausality.recollection(story,c,continuityCopy,copy,ui))p.append(el('p',line));
      const prior=el('details',null,'recollection-prior');prior.append(el('summary',ui.recollection.prior));
      for(const line of KGameCausality.priorChoices(story,c,continuityCopy,copy,ui))prior.append(el('p',line));
      const e=[...c.echoes].reverse().find(e=>e.key===story&&e.act===view.act&&e.floor===view.floor);
      if(e){
        const note=C.receiptText(e);
        if(note)prior.append(el('p',note));
        prior.append(el('p',e.support?ui.supportEarned:ui.supportNotEarned));
      }
      prior.append(el('h3',ui.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,ui,runHistory()))prior.append(el('p',line));
      p.append(prior);
    });reader.classList.add('causal-reading','subpage-reading','recollection-reading');
  }
  function missionReader(){showReader(continuityCopy.ui.missionTitle,p=>{
    const c=readerView().continuity,ui=contentCopy.ui;
    const complete=view.phase==='Complete',stages=contentCopy.stages;
    const current=complete?-1:stages.findIndex((_,i)=>!c.milestones.includes(i+1));
    const pending=i=>stages[i].pending.replace(/^待办[：:]\s*/,'');
    const tasks=continuityCopy.ui.task;
    const first=c.retryAct&&!c.replay?continuityCopy.ui.retryTask:tasks[0];
    const objective=[first,pending(1),tasks[1],pending(3),tasks[2]][current];
    const lead=el('div',null,'mission-lead');
    lead.append(el('strong',complete?'此行结局':'此行所向'),el('p',c.outcome==='victory'?ui.missionDone:complete?ui.missionFailed:objective));
    const list=el('ol',null,'mission-stages');
    stages.forEach((stage,i)=>{
      const done=c.milestones.includes(i+1),now=i===current;
      const row=el('li',null,done?'done':now?'current':'later');
      if(now)row.setAttribute('aria-current','step');
      row.append(el('span',done?'已成':now?'当前':complete?'未成':'后续'),el('strong',done?stage.done.replace(/^已成[：:]\s*/,''):pending(i)));
      list.append(row);
    });
    p.append(lead,list);
    // 沿途人情 dropped 12-06: the 人情簿 tells the same people in story words; the support lines stay (nowhere else).
    p.append(el('h3',ui.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,ui,runHistory()))p.append(el('p',line));
  });reader.classList.add('causal-reading','mission-reading','subpage-reading');}
  // This reader owns no run. Only the original opening and accepted inputs go to the host.
  async function readLastExchange(){
    if(!reportDialog.open||document.getElementById('last-exchange'))return;
    const original=view,box=el('dialog'),head=el('div',null,'exchange-heading'),body=el('div',null,'exchange-body');
    box.id='last-exchange';box.ariaLabel='末回交手';body.tabIndex=0;
    head.append(el('h2','末回交手'),el('span','第 '+view.defeatFight.turn+' 回合'));
    button('回到账簿',()=>box.close(),head);
    body.append(el('p','正在翻查这一回合……'));box.append(head,body);document.body.append(box);
    const dismiss=()=>box.close();
    reportDialog.addEventListener('close',dismiss);
    box.onclose=()=>{reportDialog.removeEventListener('close',dismiss);box.remove();};
    box.showModal();
    try{
      const x=exchanges.get(view)?.x||(await replaySave({character:view.character,seed:view.seed,rules:view.rules,ascension:view.ascension,initialContinuity,actions},'read-last-exchange')).exchange;
      if(!box.open||!reportDialog.open||view!==original)return;
      if(!x||x.turn!==view.defeatFight.turn||x.revision!==view.revision||x.hp!==view.hp)throw Error('unavailable');
      const model={...view,combat:view.defeatFight.opening},o=x.opening;
      const foe=e=>(e.side==='left'?'左侧 · ':e.side==='right'?'右侧 · ':'')+enemyTemplate(e,e.slot,model).name;
      const facing=n=>n===2?'面朝左侧':n===1?'面朝右侧':'';
      const card=c=>item('cards',c.id).name+(c.upgraded?'⁺':'');
      const target=s=>s.target?'　对'+foe(s.target):'';
      const paper=document.createDocumentFragment();
      const start=view.defeatFight.opening;
      paper.append(el('p','开场对手　'+start.foes.map((e,i)=>enemyTemplate(e,i,model).name).join('、')+'　开战气血 '+start.hp+'　最后行动前 '+view.defeatFight.hpBefore,'exchange-opening'));
      paper.append(el('p',['起手','气血 '+o.hp,'架势 '+o.block,'体力 '+o.energy,facing(o.facing)].filter(Boolean).join('　'),'exchange-opening'),
        el('p',o.hand.length?o.hand.map(card).join('、'):'手中无牌','exchange-hand'));
      for(const {kind,subject:s,changes} of x.steps){
        const row=el('section',null,'exchange-step'),lines=[];
        let title='';
        switch(kind){
          case 'card': title=card(s.card)+target(s);break;
          case 'potion': title='用了'+item('potions',s.id).name+target(s);break;
          case 'discardPotion': title='丢弃'+item('potions',s).name;break;
          case 'choose': title=s?'选中'+card(s):'收手';break;
          case 'endTurn':
            title='收招';
            for(const m of s||[])lines.push('所见来招　'+foe(m.foe)+'　'+(m.hits>1&&m.perHit*m.hits===m.damage?m.perHit+' × '+m.hits:m.damage));
            break;
          case 'passive': case 'evoke':title=defectCopy.ui.orbs[s].name+(kind==='evoke'?'激发':'发动');break;
          case 'enemy-poison':case 'player-poison':title='毒发';break;
          case 'enemy-contact':title=foe(s)+'出手';break;
          case 'enemy-after':title=foe(s)+'收招';break;
          case 'enemyGuard':title='敌方架势';break;
          default:title='招后';
        }
        for(const {foe:e,before:b,after:a,loss,tail,potion,facing:dir} of changes){
          const parts=[];
          if(b.block!==a.block)parts.push('架势 '+b.block+' → '+a.block);
          if(b.hp!==a.hp||tail||potion)parts.push('气血 '+b.hp+' → '+a.hp);
          if(loss>0&&(tail||potion||loss===b.hp-a.hp))parts.push('实失 '+loss);
          if(e&&b.hp>a.hp)parts.push('失血 '+(b.hp-a.hp));
          if(tail||potion)parts.push('靠「'+(tail?item('relics',tail):item('potions',potion)).name+'」保命');
          if(dir)parts.push(facing(dir));
          if(parts.length)lines.push((e?foe(e):'我')+'　'+parts.join('　'));
        }
        row.append(el('h3',title));
        if(lines.length)row.append(el('p',lines.join('\n')));
        paper.append(row);
      }
      if(x.hp>x.combatHp)paper.append(el('p','战后回复 '+(x.hp-x.combatHp)+' 点气血。'));
      body.replaceChildren(paper);
      const cue=el('span','下文 ↓','exchange-more');
      head.insertBefore(cue,head.lastElementChild);
      const update=()=>{cue.hidden=body.scrollHeight-body.clientHeight-body.scrollTop<2;};
      const resize=new ResizeObserver(update);
      resize.observe(body);body.addEventListener('scroll',update,{passive:true});
      box.addEventListener('close',()=>resize.disconnect(),{once:true});update();
    }catch{if(box.open)body.replaceChildren(el('p','这一回合没能查全。合上这页，仍可翻阅账簿。'));}
  }
  function renderReport(reading){
    const victory=view.hp>0&&view.won,title=victory?copy.ui.resultTitle:copy.ui.defeatTitle;
    const s=reading?{referenceView:true,deckEntries:view.deck.map((c,i)=>sceneAdapter.describeCard(c,i)),
      player:{relics:view.relics.map(r=>sceneAdapter.good('relics',r.defId,-1).id)}}:structuredClone(sceneAdapter.state);
    s.runReport={active:true,outcome:victory?'victory':'defeat',title,verdict:title,styleName:copy.ui.styles.find(x=>x.id===view.character)?.name,prompt:outcomeText(),
      summaryRows:[{label:'止步',value:journeyPlace(view)},{label:'牌组',value:view.deck.length+' 张'},{label:'随身旧物',value:view.relics.length+' 件'},{label:'铜钱',value:view.gold},{label:'气血',value:view.hp+' / '+view.maxHp}],
      ...(hasContinuity()?{sections:KGameCausality.reportSections({...view,continuity:{...view.continuity,history:runHistory()}},continuityCopy,copy,contentCopy.ui,id=>potionDefs.get(id)?.rarity||'',pursuitOpponents,id=>item('cards',id).name,contentCopy.types),detailTitle:contentCopy.ui.ledger.details}:{}),
      detailLines:hasContinuity()?[...view.continuity.milestones.map(m=>continuityCopy.ui.progress[m-1]),...aftermaths(),...pursuitLines()]:nemesis.encounters.map(e=>journeyPlace(e,false,true)+' · '+e.result)};
    // Keep the first line tied to this run, even when history includes a predecessor.
    const finalFight=lastFight();
    if(finalFight){
      s.runReport.highlight=finalFight;
      s.runReport.prompt='';
    }else if(digRecord()){
      s.runReport.highlight=digRecord();
      s.runReport.prompt='';
    }else if(victory&&hasContinuity()&&view.continuity.milestones.includes(5)){
      s.runReport.prompt='南边的内应接到口信，陆续撤走了。';
      s.runReport.highlight='渡口　'+C.chief(continuityCopy,view.continuity.generation)+'赶到跳板时，快船已经离岸。';
    }
    const relics=new Map(view.relics.map(r=>{const d=sceneAdapter.good('relics',r.defId,-1);return [d.id,d];}));
    const content=document.querySelector('#dialog-content');content.replaceChildren();reportDialog.dataset.panel='runReport';reportDialog.classList.add('reference-ledger');reportDialog.querySelector('.ledger-footer')?.remove();document.querySelector('#dialog-title').textContent='此行账簿';document.querySelector('#back-dialog').hidden=true;
    G.render.journeyBook.renderReport(content,s,{inheritance:false,relic:id=>relics.get(id),relicPath:id=>G.render.assets.getRelicPath(id)});
    const art=victory?(hasContinuity()?KGameStoryStage.endingArt(view.character):G.render.journeyStory.paths.victory):G.render.journeyStory.paths.defeat;
    G.render.referencePolish.report(content,art);
    if(finalFight&&!reading&&!SAMPLE&&!PRACTICE&&actions.length===view.revision){
      const link=button('末回交手',readLastExchange,null,false,'exchange-link');
      link.ariaLabel='末回交手';
      content.querySelector('.ledger-highlight')?.after(link);
    }
    window.KGameAscension?.ledger(content,{level:view.ascension??0,won:victory,raised:!reading&&ascensionRaise?.character===view.character&&ascensionRaise.seed===view.seed?ascensionRaise.level:0});
    const controls=el('div',null,'ledger-footer');
    if(reading)button('合上旧卷',()=>reportDialog.close(),controls);
    else button('再入江湖',()=>{reportDialog.close();newJourney();},controls);
    reportDialog.append(controls);
    return {art,content};
  }
  function archivedReport(review){
    // The existing card and relic formatters read these three inputs. Bind
    // them just for the synchronous projection, before any animation or UI
    // event can run. No scene activation, actions, journal or run session.
    const prior={view,copy,initialContinuity};
    try{
      view=review.view;copy=copyForRules(view.rules);initialContinuity=review.initialContinuity;
      return renderReport(true);
    }finally{({view,copy,initialContinuity}=prior);}
  }
  async function openRunReport(review=null){
    if(busy||reportDialog.open)return;
    const {art,content}=review?archivedReport(review):renderReport(false);
    if(review)reportDialog.addEventListener('close',()=>{if(entryMode==='menu')sightsReader();},{once:true});
    if(window.KGameClosingMotion){
      setBusy(true);
      try{await KGameClosingMotion.openLedger(reportDialog,art);}
      catch(e){notice(plainError(e,'画面没能完全载入，可继续操作。'));}
      finally{setBusy(false);}
      return;
    }
    reportDialog.showModal();
    content.scrollTop=0;
    content.querySelector('[role=tab]').focus({preventScroll:true});
    reportReveal?.cancel();
    if(!KGameSceneHandoff.reduced()){
      const animation=reportReveal=reportDialog.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:160,easing:'ease-out'});
      const done=()=>{if(reportReveal===animation)reportReveal=null;};
      animation.finished.then(done,done);
    }
  }
  function completeScreen(){
    const victory=view.hp>0&&view.won;
    const note=exchanges.get(view)?.summary||(view.defeatFight?journeyPlace(view)+' · 第 '+view.defeatFight.turn+' 回合':journeyPlace(view)+(view.defeatEvent?' · '+eventCopy(view.defeatEvent.key,view.defeatEvent.story||'')?.name:''));
    const story=outcomeText();
    sceneAdapter.passage(view,{title:victory?copy.ui.resultTitle:copy.ui.defeatTitle,body:view.defeatFight?note+'\n\n'+story:story+'\n\n'+note,
      art:victory?G.render.journeyStory.paths.victory:G.render.journeyStory.paths.defeat,button:'查看本局结算',next:()=>openRunReport()});
  }
  function renderPotions(){const filled=view.potions.filter(Boolean).length;if(filled)button('药囊 · '+filled,potionReader,document.querySelector('#potionbar'));}
  function reserveDetails(parent){if(!isWuxia()||!view.combat)return;const fold=el('details',null,'reserve-fold'),summary=el('summary'),label=el('span',copy.ui.reserveLabel),count=el('strong',String(view.combat.potionReserve),'reserve-count');summary.append(label,document.createTextNode(' '),count);fold.append(summary);const prose=el('div',null,'reserve-prose');copy.ui.reserveDetails.split(/(?<=。)/).filter(Boolean).forEach(t=>prose.append(el('p',t)));fold.append(prose);parent.append(fold);}
  const inventoryPicture=(slot,path)=>G.render.referencePolish.itemPicture(slot,path)?.img;
  const potionArt=id=>id?(isWuxia()?referenceArt('potions',id)?.path:null)||G.render.assets.getRelicPath(sceneAdapter.good('potions',id,-1).id):null;
  function prepareBag(){
    // Only the currently held objects. Do not fetch the item catalogue at launch.
    (view.relics||[]).forEach((r,i)=>inventoryPicture('relic-'+i,paintedIcon('relics',r.defId)));
    view.potions.forEach((id,i)=>{
      const path=potionArt(id);
      if(path){inventoryPicture('tab-'+i,path);inventoryPicture('portrait-'+i,path);}
    });
  }
  function potionReader(selectedSlot){
    const slot=Number.isInteger(selectedSlot)?selectedSlot:Math.max(0,view.potions.findIndex(Boolean));
    const beltTitle=view.potions.length>3?'药囊 · '+view.potions.filter(Boolean).length+' / '+view.potions.length:'药囊';
    showReader(beltTitle,p=>{
      if(view.combat?.selection)p.append(el('p','请先完成当前选牌，再使用药品。'));
      reserveDetails(p);const spread=el('div',null,'potion-spread'),pictures=el('div',null,'potion-portrait'),pages=el('div',null,'potion-pages'),belt=el('div',null,'potion-belt');
      view.potions.forEach((id,i)=>{
        const d=id?item('potions',id):null,art=potionArt(id);
        const tab=button('',()=>{
          if(i===slot)return;
          potionReader(i);
          readerBody.querySelector('[data-potion-tab="'+i+'"]')?.focus({preventScroll:true});
        },belt,false,'potion-slot');tab.dataset.potionTab=i;tab.setAttribute('aria-label',(i+1)+' · '+(d?.name||'空位'));tab.setAttribute('aria-pressed',String(i===slot));
        if(art){
          const thumb=inventoryPicture('tab-'+i,art),fallback=()=>tab.prepend(el('span',d.name.slice(0,1),'potion-empty-slot'));
          if(thumb.complete&&!thumb.naturalWidth)fallback();
          else{thumb.onerror=()=>{thumb.remove();fallback();};tab.append(thumb);}
        }else tab.append(el('span','空位','potion-empty-slot'));
        tab.append(el('small',String(i+1),'potion-slot-number'));
        const box=el('section',null,'potion-entry');box.dataset.potionSlot=i;box.hidden=i!==slot;
        if(!id){box.append(el('h3','空位'));pages.append(box);return;}
        let useText=d.text;
        if(d.key==='FIRE_POTION'&&view.phase==='Combat'){
          for(const enemy of view.combat.enemies){
            if(enemy.hp<=0)continue;
            const shell=enemy.buffs?.find(b=>b.id==='HardenedShell');
            if(!shell)continue;
            const left=Math.max(0,shell.magnitude);
            const target=state?.combat?.enemies.find(e=>e.refIndex===view.combat.enemies.indexOf(enemy));
            useText+='\n'+(target?.name||'对手')+'的护心重甲也挡猛火油。'+(left?'本回合至多再扣 '+left+' 点气血。':'本回合已到上限，猛火油伤不了他。');
          }
        }
        if(KGameRules.atLeast(view.rules,14)&&d.key==='FOUL_POTION'){
          if(view.phase==='FakeMerchant'&&view.actions.includes(6))
            useText='在假贩摊前掷出就要交手。打赢后可取摊布和摊上未售的旧物。';
          if(view.phase==='Shop'&&Number.isInteger(view.shop.foulPotionGold))
            useText=view.shop.foulPotionGold?'在掌柜处掷出，耗去这瓶毒烟，得 '+view.shop.foulPotionGold+' 文。':
              '受封脉膏所限，用掉这瓶毒烟也得不到铜钱。';
        }
        box.append(el('h3',d.name),el('p',useText,'potion-effect'));const row=el('div',null,'potion-actions');const use=view.combat?view.combat.hand.length+1+i:2000+i;
        button('使用',()=>{if(view.combat?.selection)return;reader.close();if(view.combat&&potionDefs.get(id)?.target==='AnyEnemy'){aimPotion(i,d.name);}else act(use);},row,!!view.combat?.selection||![...view.actions,...view.potionActions].includes(use),'potion-use');
        const discard=()=>{reader.close();act(1000+i);};
        button('丢弃',()=>{
          const pending=view.eventInfo?.pendingHealth;
          if(pending?.potionSlot!==i||view.potions.some((p,j)=>j!==i&&p===id))return discard();
          confirmRisk('只剩这一瓶能救命','现有 '+view.hp+' 气血。丢弃「'+d.name+'」后，若不先疗伤，选定招式时将失去 '+pending.loss+' 气血，'+
            (view.eventInfo.healthByPick?'此行可能到此为止。':'此行到此为止。'),'仍要丢弃',()=>act(1000+i),'留着',()=>potionReader(i));
        },row,!view.potionActions.includes(1000+i),'potion-discard');box.append(row);pages.append(box);
        if(i===slot&&art){
          const picture=inventoryPicture('portrait-'+i,art);
          if(!picture.complete||picture.naturalWidth){picture.alt=d.name;picture.onerror=()=>picture.remove();pictures.append(picture);}
        }
      });
      spread.classList.toggle('potion-empty',!view.potions[slot]);spread.append(pictures,pages);p.append(spread,belt);
    });reader.classList.add('potion-reading');
    // This column scrolls independently on short screens. Never move the
    // reader or the battlefield just to reveal the selected medicine.
    const belt=readerBody.querySelector('.potion-belt'),chosen=belt?.querySelector('[aria-pressed="true"]');
    if(chosen){
      const a=chosen.getBoundingClientRect(),b=belt.getBoundingClientRect();
      if(a.bottom>b.bottom)belt.scrollTop+=a.bottom-b.bottom+3;
      else if(a.top<b.top)belt.scrollTop-=b.top-a.top+3;
    }
  }
  function nemesisReader(){
    if(!hasContinuity()){showReader('宿敌',p=>{if(!nemesis.id){p.append(el('p','尚无交锋记录。'));return;}p.append(el('h3',G.enemies.definitions[nemesis.id].name),el('p',copy.ui.nemesisLead));for(const e of nemesis.encounters)p.append(el('p',journeyPlace(e,false,true)+' · '+e.result));});return;}
    showReader(continuityCopy.ui.pursuitTitle,p=>{
      const c=view.continuity,ui=continuityCopy.ui;
      const folio=el('div',null,'pursuit-folio'),identity=el('aside',null,'pursuit-identity'),body=el('div',null,'pursuit-content');
      const head=C.chief(continuityCopy,c.generation),origin=window.KGameEra?.origin(head);
      identity.append(el('span','现任追缉头目','pursuit-eyebrow'),el('h3',head),...(origin?[el('p',origin,'pursuit-origin')]:[]),el('p','第 '+(c.generation+1)+' 任'),el('p','任内追兵败退 '+c.defeats+' / 3 次','pursuit-count'));
      const rule=el('details',null,'pursuit-rule');rule.append(el('summary','什么时候换头目'),el('p',ui.retirement));
      window.KGameAscension?.pursuit(identity,view.ascension??0);
      body.tabIndex=0;body.setAttribute('aria-label','报录正文');
      const active=KGameCausality.atPost(view),blocked=c.blockPreparation||c.activeDisruption&&active;
      const intel=el('section',null,'pursuit-intel');intel.append(el('h3','此番布防'));
      const newUi=contentCopy.ui;
      // nextEliteSize describes a slot in the encounter sequence. The slot
      // can outlive every marked post on the road, including at a handoff.
      const finished=view.phase==='Complete';
      const clear=view.phase==='Map'&&view.map?.length&&!G.render.referenceAtlas.nextPosts(view).size;
      const source=pursuitSource();
      if(c.memory&&source){
        const when=pursuitSourceLabel();
        const writer=C.chief(continuityCopy,source.generation);
        if(source.generation<c.generation)intel.append(el('p',head+'沿用'+writer+'的旧报。'));
        intel.append(el('p',when+'　'+(source.generation<c.generation?'所记招路':writer+'记下的招路')+'　'+contentCopy.types[c.memory]));
      }
      if(blocked){const support=el('div',null,'pursuit-support');support.append(el('strong',newUi.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,newUi,runHistory()))support.append(el('p',line));intel.append(support);}
      if(active)intel.append(el('p',newUi.actualEnemiesTitle+'：'+state.combat.enemies.filter(e=>e.hp>0).map(e=>e.name).join('、')));
      else if(clear)intel.append(el('p',newUi.noAhead));
      else if(!finished){
        if(!blocked&&!(c.memory&&source))intel.append(el('p',c.memory?contentCopy.memoryPending[c.memory]:newUi.noUsableMemory));
        if(view.phase==='Map'&&view.nextEliteSize)intel.append(el('p',view.nextEliteSize===1?'这一路若碰上强敌，开场只有一个对手。':'这一路若碰上强敌，开场得对付'+(['','一','两','三','四'][view.nextEliteSize]||view.nextEliteSize)+'个人。'));
        else if(!source&&!view.combat&&!blocked)intel.append(el('p',newUi.pendingDeployment));
      }
      const explanation=el('details',null,'pursuit-rule');explanation.append(el('summary',c.memory?'旧报怎么记':'调防依据'));
      if(active&&c.activePreparation)explanation.append(el('p',KGameCausality.fmt(newUi.historyPrior,{type:contentCopy.types[c.activePreparation]})));
      explanation.append(el('p',newUi.automaticActions));
      if(source&&source.generation<c.generation)explanation.append(el('p',ui.inherited));
      explanation.append(el('p',ui.pursuitLead));
      const notes=el('div',null,'pursuit-notes');
      notes.append(explanation,rule);intel.append(notes);body.append(intel);
      const history=el('section',null,'pursuit-history');history.append(el('h3','历次交锋'));
      if(!c.history.length)history.append(el('p','尚无交锋记录。','pursuit-empty'));
      const here=runHistory();
      for(const e of [...c.history].reverse()){
        const entry=el('article',null,'pursuit-entry'),head=el('header');head.append(el('strong',C.name(continuityCopy,e.generation)+(e.disrupted?'当值':'签令')),el('span',e.won?'追兵败退':'此战失利','pursuit-result'));entry.append(head);
        entry.append(el('p',(here.includes(e)?'此行':'旧卷')+' · '+journeyPlace(e,!here.includes(e))+'　'+e.turns+' 回合　战后气血 '+e.hp,'pursuit-place'));
        const foes=pursuitOpponents(e);if(foes)entry.append(el('p',foes));
        if(e.lastCard)entry.append(el('p','末招　'+item('cards',e.lastCard).name));
        for(const line of KGameCausality.history(e,contentCopy,source===e&&e===c.history.at(-1)?c.memory:''))entry.append(el('p',line,'pursuit-record-note'));
        history.append(entry);
      }
      // Each leaf keeps a whole encounter together. Long explanations can
      // scroll within the open leaf without moving the binding or pager.
      const entries=[...history.querySelectorAll('.pursuit-entry')];
      const pages=[el('div',null,'case-page')],pager=el('nav',null,'case-pages');
      pages[0].append(intel,history);
      if(entries.length>1){
        for(let i=1;i<entries.length;i+=2){
          const page=el('div',null,'case-page');
          page.append(el('h3','历次交锋'),...entries.slice(i,i+2));pages.push(page);
        }
      }
      const turn=n=>{
        const direction=Math.sign(n-current);
        current=Math.max(0,Math.min(n,pages.length-1));
        pages.forEach((page,i)=>{page.hidden=i!==current;});
        // A disabled page button drops keyboard focus onto the document.
        // Hand it to the opposite button so Escape still reaches the folio.
        const activeButton=document.activeElement;
        prev.disabled=!current;next.disabled=current===pages.length-1;
        if(activeButton===prev&&prev.disabled)next.focus({preventScroll:true});
        if(activeButton===next&&next.disabled)prev.focus({preventScroll:true});
        counter.textContent='第 '+(current+1)+' 页　共 '+pages.length+' 页';
        body.scrollTop=0;
        const leaf=pages[current];
        if(direction&&!KGameSceneHandoff.reduced()){
          leaf.getAnimations().forEach(a=>a.cancel());
          leaf.animate([{opacity:.32,transform:'translateX('+(direction*14)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:180,easing:'ease-out'});
        }
      };
      let current=0;
      const prev=button('前页',()=>turn(current-1),pager,false,'case-prev');
      const counter=el('span');counter.setAttribute('aria-live','polite');pager.append(counter);
      const next=button('后页',()=>turn(current+1),pager,false,'case-next');
      pager.ariaLabel='报录翻页';
      if(pages.length===1){prev.hidden=true;next.hidden=true;}
      body.append(...pages);folio.append(identity,body,pager);p.append(folio);turn(0);
    });reader.classList.add('pursuit-reading');
  }
  // 人情簿 and 见闻录 are film pages laid over the game frame (era.js); closing one returns to the pause menu or main menu beneath.
  function ledgerReader(){window.KGameEra?.ledger(readerView());}
  function sightsReader(){
    let record,reading=false;
    try{record=journal.delivery();}catch{notice('上回旧卷暂时读不到。');}
    const open=async(button,label)=>{
      if(reading||busy||entryMode!=='menu')return;
      reading=true;button.disabled=true;label.textContent='正在翻阅…';
      try{
        const result=await replaySave(record,'read-delivery');
        if(!book.dialog.open||!button.isConnected||entryMode!=='menu')return;
        if(!result.delivered||!result.pages?.some(p=>p.passage===5)){
          label.textContent='旧卷不全';return;
        }
        const start=result.pages.find(p=>p.passage&&!record.storyReads?.includes(p.passage))?.passage||5;
        const done=KGameEra.epilogue(result.view,continuityCopy,{pages:result.pages,start,intro:chapterIntro,initialContinuity:record.initialContinuity,
          markRead:id=>{try{journal.markRead(record,id);}catch{notice('阅读进度暂未记下。');}}});
        book.dialog.close();
        const release=await done;
        if(!release){if(entryMode==='menu')sightsReader();return;}
        try{await openRunReport({view:result.view,initialContinuity:record.initialContinuity||null});}
        finally{release();}
      }catch{
        if(book.dialog.open){label.textContent='重试读取';button.disabled=false;}
        else if(entryMode==='menu'){notice('上回旧卷暂时读不到。');syncEntrySound();}
      }finally{reading=false;}
    };
    const book=window.KGameEra?.sights(window.KGameSights?.list?.()||[],record?{
      style:currentCopy.ui.styles.find(s=>s.id===record.character)?.name||'',open}:null);
    if(!window.KGAME_PRODUCT_MODE||!book||entryMode!=='menu')return;
    syncEntrySound(true);
    book.done.then(()=>{if(!reading&&entryMode==='menu'&&!document.querySelector('#era-sights[open]'))syncEntrySound();});
  }
  function combatReader(){
    showReader('战况',p=>{
      reader.classList.add('subpage-reading','battle-reading');
      const group=el('div',null,'battle-sides'),self=el('section'),others=el('section');
      self.append(el('h3','自身状态'));
      if(isWuxia()){
        reserveDetails(self);
        if(view.combat.infernoReserve?.length)self.append(el('p',copy.ui.infernoPendingLabel+' '+view.combat.infernoReserve.length+' · '+view.combat.infernoReserve.join(' + ')));
      }
      appendStatuses(self,view.combat.buffs,'player');
      for(const e of state.combat.enemies){
        others.append(el('h3',e.name));
        const current=view.combat.enemies[e.refIndex];
        if(current?.hp>0){
          const line=moveSummary(current,e,e.refIndex);
          others.append(el('p','下次行动　'+[line.next,line.secondary].filter(Boolean).join('，')));
        }
        appendStatuses(others,e.refBuffs,'enemy');
      }
      group.append(self,others);
      p.append(group);
      if(log.length)p.append(el('p',log.slice(-20).join('\n'),'battle-log'));
      button('查看消耗牌',()=>{cardsReader('消耗牌',view.combat.exhaust);readerParent=combatReader;},p);
    },true);
    onboarding.inspected();
  }
  function relicReader(){showReader('旧物',renderRelics);reader.classList.add('subpage-reading');}
 


  function renderRelics(p){
    const relics=view.relics||[];reader.classList.add('relic-reading');
    if(!relics.length){p.append(el('p','行囊里还没有旧物。','relic-empty'));return;}
    const grid=el('div',null,'relic-grid');
    for(const [i,r] of relics.entries()){
      const d=item('relics',r.defId),def=relicDefs.get(r.defId),rarity=def?.rarity,tone=({Starter:'starter',Common:'common',Uncommon:'uncommon',Rare:'rare',Shop:'shop',Event:'event',Ancient:'ancient'})[rarity]||'common';
      const x=el('article',null,'relic-entry tone-'+tone),figure=el('span',null,'relic-icon'),icon=paintedIcon('relics',r.defId);
      figure.setAttribute('aria-hidden','true');
      const img=inventoryPicture('relic-'+i,icon),fallback=()=>{figure.textContent=combatBelt?.glyph(d.name,'relic')||'物';};
      if(img&&(!img.complete||img.naturalWidth)){img.onerror=fallback;figure.append(img);}
      else fallback();
      const text=el('div',null,'relic-text'),head=el('h3',d.name.replace(/？{3}$/,'')),word=({Starter:'随身',Common:'凡品',Uncommon:'精品',Rare:'稀有',Shop:'商货',Event:'奇遇所得',Ancient:'古物'})[rarity];
      if(/？{3}$/.test(d.name))head.append(el('small','存疑','doubt-seal'));
      if(word)head.append(el('small',word));
      text.append(head,el('p',d.text));if(r.counter)text.append(el('small','当前计数 '+r.counter,'relic-count'));
      x.append(figure,text);grid.append(x);
    }
    p.append(grid);
  }
  function onboardingReader(){
    showReader('行路手册',p=>{
      const row=el('div',null,'onboarding-handbook-actions');
      row.append(el('p','出招由你安排。自动提示跟着实际操作出现，「收起」只收起眼前这一条。'));
      button(onboarding.debug().enabled?'关闭自动提示':'开启自动提示',()=>{if(onboarding.debug().enabled)onboarding.disable();else onboarding.enable();onboardingReader();},row);
      p.append(row);
      // The part that belongs to where the book is opened comes first: the fight's lessons in a fight,
      // 收下新招 on a reward page, 「路上」 on the map and at every stop.
      const list=el('div',null,'onboarding-handbook'),phase=view?.phase,unit=modern(view?.rules)?contentCopy.ui.currencyLabel:'大洋';
      const road=el('section',null,'handbook-road'),lines=el('div',null,'handbook-road-lines');
      for(const [name,text] of [['路标','先点一下亮起的路标，看过说明再走。'],['岔路','走上一条岔路，就不能折返。'],['交锋','胜后得'+unit+'与招式；强敌更凶，另有旧物。'],['黑市','用'+unit+'买招式与旧物，也可付钱撤去旧招。'],['破庙','裹伤恢复气血，或精进一张招式。'],['奇遇','看清每个选择的代价，再作决定。']]){const line=el('p');line.append(el('strong',name),text);lines.append(line);}
      road.append(el('h3','路上'),lines);
      if(matchMedia('(any-pointer:fine)').matches){
        const keys=el('p');
        keys.append(el('strong','交锋键位'),'1 至 9 和 0 选前十张手牌。左右换牌或换对手，上看对手，下回手牌。I 细看，B 看战况，P 开药囊。回车确认，Esc 退一步，空格结束回合。');
        lines.append(keys);
      }
      const lessons=onboarding.lessons().filter(l=>!l.character||l.character===(view?.character||chosenStyle)).map(lesson=>{const section=el('section');section.append(el('h3',lesson.title),onboarding.figure(lesson.id),el('p',lesson.text));return [lesson,section];});
      const fight=lessons.filter(([l])=>l.id!=='reward').map(([,s])=>s),reward=lessons.filter(([l])=>l.id==='reward').map(([,s])=>s);
      list.append(...(phase==='Combat'?[...fight,...reward,road]:['CardReward','RelicReward','TransformSelect','BundleSelect'].includes(phase)?[...reward,road,...fight]:[road,...reward,...fight]));
      p.append(list);
    });reader.classList.add('onboarding-reading','subpage-reading');
  }
  // Android can suspend the WebView in the middle of a turn. Finish the
  // whole action and its save before opening one menu on the resulting page.
  let pausePending=false;
  function flushPause(){
    if(busy)return;
    pausePending=false;
    if(!view||entryMode||view.phase==='Complete'||document.querySelector('dialog[open]'))return;
    cancelCardPress();
    pauseMenu();
  }
  KGameHost.onPause=()=>{
    if(reader.open||reportDialog.open||view?.phase==='Complete')return;
    pausePending=true;
    flushPause();
  };
  function pauseMenu(){
    if(!view||busy)return;readerParent=null;
    if(PRACTICE){showReader(COURSE==='basic'?'基础练习':'特色机制练习',p=>{button('继续练习',()=>reader.close(),p);button('从头再练',()=>{reader.close();startPractice(true);},p);button(practiceOrigin?'返回流派选择':'退出练习',()=>leavePractice(false),p);});return;}
 
    prepareBag();
    // Warm the first visible row only. The remaining deck stays on demand.
    for(const card of view.deck.slice(0,6))G.render.assets.getImageEntry(sceneAdapter.describeCard(card).artPath);
    showReader('行程',p=>{p.append(el('p',journeyPlace(view,false,true)+(view.ascension&&window.KGameAscension?' · '+KGameAscension.label(view.ascension):''),'pause-summary'));
      if(journal.stage)button('尚未保存 · 重试或导出',()=>saveReader(),p,false,'pause-save');
      const row=el('div',null,'pause-actions');p.append(row);
      if(view.phase!=='Complete')button('继续行程',()=>reader.close(),row,false,'pause-resume');
      let belongings=row,records=row,utilities=row;
      if(window.KGAME_PRODUCT_MODE){
        const group=(cls,label)=>{const nav=el('nav',null,cls);nav.setAttribute('aria-label',label);row.append(nav);return nav;};
        belongings=group('pause-belongings','随身物品');records=group('pause-records','行程记录');utilities=group('pause-utilities','其他操作');
      }
      const tool=(name,fn,parent=row)=>button(name,()=>{
        fn();
        readerParent=()=>{
          pauseMenu();
          // The menu is rebuilt on return, so put keyboard focus on its new copy.
          if(window.KGAME_PRODUCT_MODE)queueMicrotask(()=>{
            const source=Array.from(readerBody.querySelectorAll('.pause-actions button')).find(b=>b.firstChild?.textContent===name);
            source?.focus({preventScroll:true});
            source?.scrollIntoView({block:'nearest'});
          });
        };
      },parent);
      tool('牌组',()=>cardsReader('牌组',view.deck),belongings);
 
      const relicEntry=tool('旧物',relicReader,belongings),relicCount=(view.relics||[]).length;
      if(relicCount){relicEntry.append(el('small',relicCount+' 件','pause-count'));relicEntry.setAttribute('aria-label','旧物 '+relicCount+' 件');}
      tool('药囊',potionReader,belongings);
      if(view.routePlan&&view.map?.length&&G.render.referenceAtlas)
        tool('查看舆图',atlasReader,records).classList.add('pause-atlas');
      tool(hasContinuity()?continuityCopy.ui.pursuitTitle:'宿敌',nemesisReader,records);if(hasContinuity())tool(continuityCopy.ui.missionTitle,missionReader,records);if(hasContinuity()&&window.KGameEra?.ledgerTitle())button(KGameEra.ledgerTitle(),ledgerReader,records);tool('设置',settingsReader,utilities);tool('行路手册',onboardingReader,utilities);
      button('返回主菜单',()=>{
        if(journal.stage&&!SAMPLE){saveReader(mainMenu,'仍回主菜单');return;}
        reader.close();if(SAMPLE)location.href='/rebuild/play.html';else mainMenu();
      },utilities,false,'pause-main');
      button('导出本局存档',exportRun,utilities,!saved);
      tool('制作与鸣谢',showCredits,utilities);
      if(window.KGAME_PRODUCT_MODE){
        // Keep the exit away from both the resume action and everyday tools.
        utilities.append(utilities.querySelector('.pause-main'));
      }
    });reader.classList.add('pause-root');
  }
  function exportRun(){
    if(!saved)return;
    if(KGameHost.exportSave(JSON.stringify(saved)))return;
    const blob=new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}),link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=SAMPLE?'江湖残卷-场景试玩-'+SAMPLE+'.json':'江湖残卷-新行程.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  document.querySelector('#open-pause').onclick=pauseMenu;
  function bundledNotice(title,path,back){
    let body;showReader(title,p=>{body=el('div','正在载入…','license-document');p.append(body);});reader.classList.add('credits-reading');readerParent=back;
    fetch(path).then(r=>{if(!r.ok)throw Error('许可文件无法读取');return r.text();}).then(text=>{
      if(!body.isConnected)return;body.replaceChildren();
      if(!/\.html$/i.test(path)){body.append(el('pre',text));return;}
      const doc=new DOMParser().parseFromString(text,'text/html'),origin=new URL(path,location.href);
      const allowed=new Set(['MAIN','SECTION','ARTICLE','P','H1','H2','H3','H4','PRE','CODE','UL','OL','LI','STRONG','EM','SMALL','BR','TABLE','THEAD','TBODY','TR','TD','TH','DIV','SPAN']);
      const append=(source,target)=>{for(const child of source.childNodes){
        if(child.nodeType===Node.TEXT_NODE){target.append(document.createTextNode(child.textContent));continue;}
        if(child.nodeType!==Node.ELEMENT_NODE)continue;
        if(child.tagName==='A'){
          const url=new URL(child.getAttribute('href')||'',origin),name=child.textContent.trim();
          if(url.origin===origin.origin&&/^\/assets\//.test(url.pathname)&&/\.(?:html|txt)$/i.test(url.pathname))button(name,()=>bundledNotice(name,url.pathname,()=>bundledNotice(title,path,back)),target,false,'notice-link');
          else if(url.protocol==='https:'){const source=el('span',name+'：'+url.href,'notice-source');target.append(source);}
          continue;
        }
        if(!allowed.has(child.tagName))continue;
        const node=el(child.tagName.toLowerCase());target.append(node);append(child,node);
      }};
      append(doc.querySelector('main')||doc.body,body);
    }).catch(e=>{if(body.isConnected)body.textContent=e.message;});
  }
  function showCredits(){
    if(window.KGAME_PRODUCT_MODE&&entryMode==='menu')syncEntrySound(true);
    showReader('制作与鸣谢',p=>{
      const spread=el('div',null,'credit-spread'),cover=el('section',null,'credit-cover');
      cover.append(el('h3','江湖残卷'),el('p','晚清背景策略卡牌游戏'),el('small','第 '+PRODUCT_VERSION+' 版'));
      const sources=el('section',null,'credit-sources'),links=el('div',null,'credit-links');
      spread.append(cover,sources);p.append(spread);
      sources.append(el('h3','程序与规则'),el('p','战斗与行程规则使用 evangambit/sts2，遵循 MIT 许可。'));
      button('MIT 许可全文',()=>{const parent=readerParent;showReader('MIT 许可',body=>body.append(el('pre',copy.license||'')));reader.classList.add('credits-reading');readerParent=()=>{showCredits();readerParent=parent;};},sources,false,'notice-link');
      sources.append(el('h3','美术、音频与字体'),links);
      for(const [name,path]of [['人物来源与许可','art/revision-20261008/credits.html'],['补充美术来源与许可','art/correction-20261008/credits.html'],['音频来源与许可','audio/credits.html'],['宋体许可','fonts/song-OFL.txt'],['墨体许可','fonts/ink-OFL.txt'],['黑体许可','fonts/sans-OFL.txt']]){
        const b=button(name,()=>{const parent=readerParent;bundledNotice(name,'/assets/'+path,()=>{showCredits();readerParent=parent;});},links,false,'notice-link');b.dataset.notice=path;
      }
    });reader.classList.add('credits-reading');
  }

  function sampleNavigation(){
    const nav=el('details',null,'scene-sample-nav'),summary=el('summary','场景试玩');nav.append(summary);
    const names={fire:'火巷父子',handoff:'城根交卷',pursuit:'隔墙递匣',delivered:'残卷送达',dossier:'追缉报录','regent-stars':'余势小样','regent-forge':'主招小样','regent-generate':'生成小样','defect-queue':'招路小样','defect-cycle':'回收小样','defect-status':'负担小样'};
    for(const [key,name]of Object.entries(names)){const a=el('a',name);a.href='/rebuild/play.html?sample='+key;if(key===SAMPLE)a.setAttribute('aria-current','page');nav.append(a);}
    button('重试此景',()=>{reader.close();nav.open=false;try{localStorage.removeItem(SAVE+'-scene-reading');}catch{}start(SAMPLE_CHARACTER,'SCENESAMPLE',[],SAMPLE_RULES,false).then(()=>{if(SAMPLE==='dossier'&&view)nemesisReader();});},nav);
    button('查看本局追缉报录',()=>{nav.open=false;readerParent=null;nemesisReader();},nav);
    const normal=el('a','返回正常试玩');normal.href='/rebuild/play.html';nav.append(normal);nav.append(el('small','样本进度单独保存'));if(SAMPLE?.startsWith('regent-'))nav.append(el('small','受控构筑小样：固定6张牌、3体力、3余势、敌人500气血；非自然行程。'));if(SAMPLE?.startsWith('defect-'))nav.append(el('small','受控构筑小样：固定6张手牌、独立抽牌堆、5或6体力、75气血、3招路位和1路快手；敌人500气血。队列样本配3种药饮；非自然行程。'));document.querySelector('#game-shell').append(nav);
  }
  window.KGameReference={version:PRODUCT_VERSION,presentationRevision:'heritage-wuxia-100',productMode:!!window.KGAME_PRODUCT_MODE,getView:()=>structuredClone(view),getState:()=>structuredClone(sceneAdapter.state||state),getSceneControls:()=>sceneAdapter.controls,getActions:()=>actions.slice(),start,act,render,getCopy:()=>copy,saveKey:SAVE,onboarding,practice,getAscension:()=>view?.ascension??0,getUnlockedAscension,setUnlockedAscension,maxAscension:10,startAtAscension:(character,seed,level=0)=>start(character,seed,[],RULES,false,level)};
  Promise.all([api('catalog'),...['copy.json','wuxia-copy.json','wuxia-art.json','continuity-copy.json','regent-copy.json','defect-copy.json','s6-art.json','s6-copy.json','reading-copy.json'].map(file=>fetch('/rebuild/ui/'+file).then(r=>{if(!r.ok)throw Error('文案尚未就绪');return r.json();}))]).then(async ([cat,words,adapted,art,continuity,regent,defect,media,content,clarity])=>{readingCopy=clarity;KGameReadingClarity.configure(clarity);continuityCopy=continuity;contentArt=media;contentCopy=content;catalog=cat;legacyCopy=words;wuxiaCopy=adapted;regentCopy=regent;defectCopy=defect;revision7Copy={...adapted,cards:{...adapted.cards,...regent.cards},relics:{...adapted.relics,...regent.relics},potions:{...adapted.potions,...regent.potions},powers:{...adapted.powers,...regent.powers,...Object.fromEntries(['STRENGTH','WEAK','VULNERABLE','VIGOR','PLATING'].filter(k=>adapted.powers[k]).map(k=>[k,adapted.powers[k]]))},ui:{...adapted.ui,styles:[...adapted.ui.styles,regent.ui.style]}};currentCopy={...revision7Copy,cards:{...revision7Copy.cards,...defect.cards},relics:{...revision7Copy.relics,...defect.relics,...content.relics},events:{...revision7Copy.events,...content.events},potions:{...revision7Copy.potions,...defect.potions},powers:{...revision7Copy.powers,...defect.powers,...content.powers},ui:{...revision7Copy.ui,styles:[...revision7Copy.ui.styles,defect.ui.style]}};for(const [key,word] of Object.entries(clarity.cards)){if(!currentCopy.cards[key])throw Error("未知的说明牌目 "+key);currentCopy.cards[key]={...currentCopy.cards[key],...word};}wuxiaArt=art;copy=currentCopy;cat.cards.forEach(c=>cardDefs.set(c.id,c));cat.relics.forEach(c=>relicDefs.set(c.id,c));cat.potions.forEach(c=>potionDefs.set(c.id,c));if(!SAMPLE&&!PRACTICE){
      // The title illustration and typeface can arrive after the buttons. The
      // save check still decides whether the resume action belongs on this menu.
      const art=Promise.allSettled([prepareEntry('menu'),G.fonts.ready]);
      await Promise.all([inspectSavedJourney(),Promise.race([art,new Promise(done=>setTimeout(done,650))])]);
    }
    document.querySelector('#journey-loading')?.remove();if(SAMPLE){surface.hidden=true;sampleNavigation();const resume=saved?.sample===SAMPLE;start(SAMPLE_CHARACTER,'SCENESAMPLE',resume?saved.actions:[],SAMPLE_RULES,!!resume).then(()=>{if(SAMPLE==='dossier'&&view)nemesisReader();});}else if(PRACTICE){await startPractice();}else{mainMenu();if(new URLSearchParams(location.search).get('begin')==='1'){chosenStyle=['ironclad','silent','regent','defect'].includes(entryParams.get('style'))?entryParams.get('style'):'ironclad';runSeed=seedValid(entryParams.get('seed'))?entryParams.get('seed'):randomSeed();await styleMenu();}if(new URLSearchParams(location.search).get('lessons')==='1')practiceMenu();if(saveNotice)notice(saveNotice);}}).catch(e=>{document.querySelector('#journey-loading')?.remove();clearSurface('正在准备新行程');notice(plainError(e,'载入出了问题，请重新打开游戏。'));});
})();
