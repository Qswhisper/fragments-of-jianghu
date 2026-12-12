/* Independent reference run. Only presentation helpers are shared with the shipped game. */
(() => {
  'use strict';
  const PRODUCT_VERSION='1.8.0';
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
    if(validAscension(level)&&getUnlockedAscension(v.character)<Math.min(10,level+1)){setUnlockedAscension(v.character,Math.min(10,level+1));ascensionRaise={character:v.character,seed:v.seed,level:Math.min(10,level+1)};delete chosenAscension[v.character];}
  }
  const saveArray=(v,test)=>Array.isArray(v)&&v.every(test);
  const saveOptional=(v,key,test)=>v[key]==null||test(v[key]);
  const saveAct=v=>Number.isInteger(v)&&v>=1&&v<=3;
  const saveCard=v=>saveObject(v)&&saveInt(v.id)&&typeof v.key==='string';
  const saveBattle=v=>saveObject(v)&&['generation','floor','encounter','lastCard','turns'].every(k=>saveInt(v[k]))&&saveAct(v.act)&&Number.isInteger(v.hp)&&['preparation','memory'].every(k=>typeof v[k]==='string')&&['won','disrupted'].every(k=>typeof v[k]==='boolean');
  function saveCarry(v){
    return saveObject(v)&&['attempt','retryAct','generation','defeats','lastCard'].every(k=>v[k]===undefined||saveInt(v[k]))&&
      (v.caseClosed===undefined||typeof v.caseClosed==='boolean')&&(v.memory===undefined||typeof v.memory==='string')&&saveOptional(v,'history',h=>saveArray(h,saveBattle));
  }
  function compatibleSave(s){
    if(!saveObject(s)||s.schema!==1||!knownRules(s.rules)||!['ironclad','silent','regent','defect'].includes(s.character)||typeof s.seed!=='string'||!/^[A-Za-z0-9]{1,20}$/.test(s.seed)||s.sample)return false;
    if(s.character==='regent'&&!KGameRules.atLeast(s.rules,7)||s.character==='defect'&&!modern(s.rules))return false;
    if(s.ascension!==undefined&&!validAscension(s.ascension))return false;
    if(!saveArray(s.actions,m=>saveObject(m)&&saveInt(m.action)&&(m.target===undefined||Number.isInteger(m.target)&&m.target>=-1&&m.target<=2147483647))||s.actions.length>12000)return false;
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
  let savedEnded=false;
  // Whether the stored journey has ended is kept beside it, under its own key, so a cold start
  // need not replay the whole journey first (U6). The save itself is unchanged; a mark that does not match is ignored.
  const ENDED_KEY=SAVE+'-ended';
  function journeyMark(s){const text=JSON.stringify(s?.actions||[]);let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return [s?.rules,s?.character,s?.seed,s?.ascension??0,(s?.actions||[]).length,h>>>0].join('|');}
  function markEnded(s,ended){try{localStorage.setItem(ENDED_KEY,JSON.stringify({schema:1,journey:journeyMark(s),ended:!!ended}));}catch{}}
  let saved=null,saveNotice=window.KGAME_STORAGE_NOTICE||'';try{saved=JSON.parse(localStorage.getItem(SAVE)||'null');}catch{saveNotice='行程记录无法读取，可以开始新行程。';}
  if(window.KGAME_PRODUCT_MODE&&!PRACTICE&&saved&&!compatibleSave(saved)){saved=null;saveNotice='此行程记录不适用于当前版本，可以开始新行程。';}
  let log=[],actions=[],lastReceipt='',eventOrigin=null,lastEvent=null,cardSerial=0,shopStock=null,seenActs=[],routeVisits=[],nemesis={id:null,encounters:[]};
  let entryMode='menu',chosenStyle='ironclad',runSeed='',readerParent=null,readerOpeningHold=false,readerOpeningClick=null;
  let soundSettings={volume:.65,musicVolume:1,sfxVolume:1};
  try{const stored=JSON.parse(localStorage.getItem(SAVE+'-sound')||'null');if(stored){for(const key of Object.keys(soundSettings))if(Number.isFinite(stored[key]))soundSettings[key]=Math.max(0,Math.min(1,stored[key]));}else if(localStorage.getItem(SAVE+'-audio')==='off')soundSettings.volume=0;}catch{}
  const applySound=()=>G.audio.applySettings(soundSettings);
  const journeyScore={alternateTrack:'journey-2'};
  const nemesisScores=['nemesis','nemesis-3','nemesis-2'];
  const ordinaryScoreKey='kgame-combat-music-v1:'+location.pathname;
  let ordinaryScore=null;
  try{
    const savedScore=JSON.parse(localStorage.getItem(ordinaryScoreKey)||'null');
    if(typeof savedScore?.entry==='string'&&['combat','combat-2'].includes(savedScore.track))ordinaryScore=savedScore;
  }catch{}
  function syncEntrySound(){
    applySound();
    G.audio.syncState(null,{scene:'title'},{rebase:true,score:window.KGAME_PRODUCT_MODE?journeyScore:null});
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
    G.audio.syncState(null,{scene,combat:{nodeType}},{rebase:true,score});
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
  const showCacheNote=(before,next)=>{
    const maps=v=>v.deck.filter(c=>c.key==='SPOILS_MAP').length;
    if(before.phase!=='Map'||!['Combat','Rest','Event'].includes(next.phase)||maps(next)>=maps(before))return;
    clearCacheNote();
    // 封脉膏 lets no coin in: the map is spent all the same.
    const note=cacheNote=el('p',next.gold>before.gold?'暗图所指不虚，起出六百铜钱。':'暗图已尽，藏银却一文未得。','cache-note'+(window.KGAME_MOBILE?' phone':'')+(next.phase==='Event'?' below-title':''));
    note.setAttribute('role','status');document.querySelector('#game-shell').append(note);
    note.timer=setTimeout(()=>{note.classList.add('gone');note.timer=setTimeout(()=>{if(cacheNote===note)clearCacheNote();},500);},5000);
  };
  // Station within the act, as the map counts it; the run-wide floor is only a fallback.
  const station=v=>Number.isInteger(v?.position?.y)&&v.position.y>=0?v.position.y:v?.floor;
  // A recorded act and run-wide floor, read the same way: exact within the current act, and seventeen map rows
  // (0 to the boss on row 16, RunConstants.MapBossRow) for every act before it, one floor per row stepped.
  const stationAt=(act,floor)=>Math.max(0,act===view?.act&&Number.isInteger(view?.position?.y)&&view.position.y>=0?floor-(view.floor-view.position.y):floor-1-17*(act-1));
  // The ledger body, 旧事 and support lines (causal-context.js) count stations the same way.
  window.KGameCausality?.useStation?.(stationAt);
  // Engine and host errors stay in the console; the player reads a plain line instead.
  const plainError=(e,fallback)=>{const m=String(e?.message??e??'');console.warn('[KGame] 操作未完成：',m);if(/[㐀-鿿]/.test(m)&&!/[A-Za-z]{3,}/.test(m))return m;if(/Session expired|Stale action/i.test(m))return '这一步没有接上。回主菜单点「再续前路」，可从上一步接着走。';if(/Failed to fetch|NetworkError|Load failed/i.test(m))return '暂时连不上后台，请稍后再试。';return fallback;};
  function setBusy(value,label=''){
    busy=value;
    busyStatus.textContent=value?label:'';
    busyStatus.hidden=!value;
    document.querySelectorAll('.scene-sample-nav button').forEach(b=>b.disabled=value);
  }
  const api=(path,data)=>KGameHost.api(PRACTICE&&path==='step'?'practice-step':path,PRACTICE&&path==='step'?{...data,kind:'move'}:data);
  function regentCost(o){return '体力 '+o.cost+(o.referenceStarCost!=null?' · '+regentCopy.ui.starLabel+' '+(o.referenceStarX?'X（当前'+o.referenceStarCost+'）':o.referenceStarCost):'');}
  function symbols(text){return String(text).replace(/\[energy:(\d+)\]/g,(token,n,at,all)=>(/(?:[0-9点]|\{amount\})\s*$/.test(all.slice(0,at))?'':n)+'体力');}
  function item(kind,id){const def=(kind==='cards'?cardDefs:kind==='relics'?relicDefs:potionDefs).get(id)||{}, key=(isWuxia()?wuxiaArt[kind]?.[id]?.key:null)||def.entry||String(def.name||'').replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase(),item={...def,...(copy[kind]?.[key]||{}),key};for(const field of ['text','upgradeText'])if(item[field])item[field]=item[field].replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,'');if(isWuxia())for(const field of ['text','upgradeText'])if(item[field])item[field]=symbols(item[field]);return item;}
  function copyForRules(rules){return isWuxia({rules})?(modern(rules)?currentCopy:rules===R7?revision7Copy:wuxiaCopy):legacyCopy;}
  const plain=s=>symbols(String(s||'').replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,''));
  function cardBody(c,d){
    let body=(c.upgraded?d.upgradeText:d.text)||d.text||'规则说明缺失';if(c.key==='SOVEREIGN_BLADE')body=body.replaceAll('{damage}',c.damage);if(c.printedStarCost>=0||c.starX)body=body.replace(/^耗费\d+点余势[。；，]\s*/, '');if(modern(view?.rules)&&c.key==='CLAW')body=body.replace(/造成\d+点伤害/, '造成'+c.damage+'点伤害');if(modern(view?.rules)&&c.key==='GENETIC_ALGORITHM')body=body.replace(/获得\d+点架势/, '获得'+c.block+'点架势');const selection=view?.combat?.selection;
    return c.key==='DISINTEGRATION'&&selection?.kind==='CurseOfKnowledge'&&Number.isFinite(selection.amount)
      ?body.replace(/\d+(?=点伤害)/,String(selection.amount)):body;
  }
  function taggedCardText(c,d,body,face=false){const tags=[];if(!face&&isWuxia()&&(c.strikeTag||d.strikeTag))tags.push(modern(view?.rules)?'类别：打击类':copy.ui.strikeTag);if(!face&&isWuxia()&&(c.defendTag||d.defendTag))tags.push(modern(view?.rules)?'类别：防御类':copy.ui.defendTag);for(const [active,tag] of [[c.exhaust,'消耗'],[c.ethereal,'虚无'],[c.retain,'保留'],[c.innate,'固有'],[c.sly,'巧变']])if(active&&!new RegExp('(?:^|[。；;\\n])\\s*'+tag+'\\s*(?=[。；;\\n]|$)').test(body))tags.push(tag);if(c.replay)tags.push('额外打出 '+c.replay+' 次');const enchant=copy.enchantments?.[String(c.enchantment||'').replace(/([a-z0-9])([A-Z])/g,'$1_$2').toUpperCase()];const extra=enchant?'\n'+enchant.name+'：'+enchant.text.replaceAll('{amount}',c.enchantAmount||1)+(c.enchantSpent?'（本场已触发）':''):'';return body+extra+(tags.length?'\n'+tags.join(' · '):'');}
  function textCard(c){const d=item('cards',c.id),text=taggedCardText(c,d,cardBody(c,d));return {...c,name:(d.name||c.key)+(c.upgraded?'⁺':''),text,...(modern(currentRules())?{referenceFaceText:taggedCardText(c,d,cardBody(c,{...d,text:d.shortText||d.text,upgradeText:d.upgradeShortText||d.upgradeText}),true),referenceSynergyTags:[...(c.strikeTag||d.strikeTag?['打击类']:[]),...(c.defendTag||d.defendTag?['防御类']:[])]}:{})};}
  function showReader(title,render){const opening=!reader.open;reader.classList.remove('pause-root','relic-reading','item-reading','help-panel','potion-reading','pursuit-reading','prepared-reading','causal-reading','clarity-reading','run-import','settings-reading','seed-reading','credits-reading','starter-reading','onboarding-reading','subpage-reading','enemy-note');readerBody.classList.remove('r8-reading');reader.style.removeProperty('left');reader.style.removeProperty('top');reader.style.removeProperty('width');G.render.animations.clearCardDrag('combat');document.querySelector('#reader-title').textContent=title;queueMicrotask(()=>{const close=document.querySelector('#reader-close');close.textContent=readerParent?'返回':'关闭';close.setAttribute('aria-label',readerParent?'返回上级':'关闭');});readerBody.replaceChildren();if(title==='起手招式')reader.classList.add('starter-reading');render(readerBody);if(!reader.open)reader.showModal();if(opening&&!document.hidden)G.audio.playUiCue('open');if(modern(currentRules())){const top=()=>{readerBody.scrollTop=0;readerBody.scrollLeft=0;reader.scrollTop=0;};top();queueMicrotask(top);}}
  // Callers add their reading class after showReader returns, and only then does #reader-body
  // scroll (subpage-reading); the microtask above resets it once that class is on, so 行路手册 opens at its top.
  document.querySelector('#reader-close').onclick=closeReader;
  reader.addEventListener('close',()=>{readerParent=null;});
  function closeReader(){G.audio.playUiCue('return');if(readerParent){const parent=readerParent;readerParent=null;parent();}else reader.close();}
  reader.addEventListener('cancel',e=>{e.preventDefault();closeReader();});
  reader.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeReader();}});
  reader.addEventListener('click',e=>{const r=reader.getBoundingClientRect();if(e.target===reader&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeReader();});
  function cardTile(c,parent,onClick,disabled=false){const d=sceneAdapter.describeCard(c),b=el(onClick?'button':'article',null,'item reference-card-tile'),picture=el('canvas');b.disabled=disabled;picture.width=420;picture.height=640;picture.ariaLabel=d.name+'。'+d.text;picture.role='img';b.append(picture);if(onClick)b.onclick=onClick;parent.append(b);const draw=()=>{if(!picture.isConnected)return;const art=G.render.assets.getImageEntry(d.artPath);if(!art.loaded&&!art.failed){art.image.decode().catch(()=>{}).then(draw);return;}const brush=picture.getContext('2d');brush.setTransform(2,0,0,2,0,0);brush.clearRect(0,0,210,320);G.render.journeyBook.card(brush,d,{x:0,y:0,width:210,height:320});picture.dataset.artReady=String(art.loaded&&!art.failed);};draw();document.fonts.ready.then(draw);return b;}
  // A touch release which opened a reading note belongs to that hold, even when
  // the note is beside the finger and the browser retargets its click to the backdrop.
  function rememberReaderClick(e){readerOpeningClick={x:e.clientX,y:e.clientY,until:performance.now()+500};}
  document.addEventListener('pointerup',e=>{if(readerOpeningHold){readerOpeningHold=false;rememberReaderClick(e);e.preventDefault();}},true);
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
  function cardsReader(title,cards){showReader(title,p=>{if(modern(currentRules())&&cards.length===1){p.append(el('h3','效果说明'));KGameReadingClarity.item(p,sceneAdapter.describeCard(cards[0]).text);p.append(el('h3','实际卡面'));}const grid=el('div',null,'cards');cards.forEach(c=>cardTile(c,grid));p.append(grid);});reader.classList.add('subpage-reading');}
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
  function appendStatuses(p,list,side){for(const b of list||[]){if(!b.magnitude&&!(isWuxia()&&b.id==='HardenedShell'))continue;p.append(el('strong',powerName(b.id)+' '+b.magnitude),el('p',powerDetail(b,side)));}}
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
    if(!back||!list)return list;
    return list.flatMap(f=>f.kind==='status'&&f.id==='Strength'&&f.target==='enemy'&&f.enemyIndex===index?(f.amount===back?[]:[{...f,amount:f.amount-back}]):[f]);
  }
  function moveEffects(list,index,e,noted){
    const groups=new Map(),phrases=new Map(),texts=[],notes=[];let called=0;
    for(const f of ownEffects(list,e,index)||[]){
      if(f.kind==='summon'){called+=Math.max(1,f.amount|0);continue;}
      if(f.kind==='status'&&UNSAID_STATUS.has(f.id))continue;
      const whom=f.kind==='card'?'pile':f.target==='player'?'player':f.enemyIndex===index?'self':'ally',key=[f.kind,f.id,f.amount,whom,f.pile||''].join('|');
      const g=groups.get(key);if(g)g.count++;else groups.set(key,{...f,whom,count:1});
    }
    if(called)texts.push('唤来 '+called+' 名帮手');
    for(const g of groups.values()){
      if(g.kind==='card'){
        const c=cardByEntry(g.id);if(!c?.name)continue;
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
  function enemyReader(index){
    const e=view.combat.enemies[index],shown=state.combat.enemies.find(x=>x.refIndex===index);
    showReader(shown.name,p=>{
      if(hasContinuity()&&view.combat.isElite)p.append(el('p',continuityCopy.ui.pursuitTitle+' · '+C.name(continuityCopy,view.continuity.generation)));
      const {intent}=e,rows=el('dl',null,'help-rows');
      const row=(label,text,notes=[])=>{const r=el('div',null,'help-row'),d=el('dd',text);for(const n of notes)d.append(el('small',n,'help-note'));r.append(el('dt',label),d);rows.append(r);};
      const damage=intent.hits>1?'每次 '+intent.damage/intent.hits+'，共 '+intent.hits+' 次（合计 '+intent.damage+'）':intent.damage+' 点伤害';
      // The view now says what a move does. Name it in the row, explain it below in small type.
      const noted=new Set(),hidden=intent.type==='Unknown',main=hidden?null:moveEffects(intent.effects,index,e,noted);
      const base=intent.attacks?(shown.intentData.firearm?'射击':'攻击')+' · '+damage:intent.type==='Defend'?'获得 '+intent.damage+' 点架势':shown.intentLabel;
      row('下次行动',main?.texts.length?base+(intent.attacks||intent.type==='Defend'?'，':' · ')+main.texts.join('，'):base,main?.notes);
      const extra=secondaryIntent(e,shown.intentData.firearm),side=extra&&!hidden?moveEffects(e.secondary.effects,index,e,noted):null;
      if(extra)row('附加行动',side?.texts.length?extra.label+' · '+side.texts.join('，'):extra.label+(extra.value?' '+extra.value:''),side?.notes);
      row('当前状态','气血 '+e.hp+'/'+e.maxHp+' · 架势 '+e.block);
      if(isWuxia()&&e.member>0)row(copy.ui.memberLabel,String(e.member+1));
      p.append(rows);appendStatuses(p,e.buffs,'enemy');
    });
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
    const s=e.secondary;if(!s?.type||s.type==='Attack'&&e.intent.attacks)return null;
    const label=({Attack:gun?'射击':'出招',Defend:'守势',Buff:'蓄势',Debuff:'扰乱'})[s.type];
    return label?{type:s.type.toLowerCase(),label,value:s.magnitude||0}:null;
  }
  // The caption under the seal names the one status a secondary move brings to you or to the
  // opponent itself (出招 8 · 虚弱 1); the seal keeps its type mark, the note says the rest.
  function captionSecondary(e,gun){
    const extra=secondaryIntent(e,gun),list=(ownEffects(e.secondary?.effects,e,e.index)||[]).filter(f=>!(f.kind==='status'&&UNSAID_STATUS.has(f.id)));
    const f=list.length===1&&list[0].kind==='status'&&list[0].amount>0&&(list[0].target==='player'||list[0].enemyIndex===e.index)?list[0]:null;
    const s=extra&&f&&statusOf({id:f.id,magnitude:f.amount},f.target==='player'?'player':'enemy');
    return s?{...extra,label:s.label,value:s.single?0:f.amount}:extra;
  }
  function presentationState(model,prior=null,omitted=null){
    const c=model.combat,showRegent=model.character==='regent'||c.stars>0||[...c.hand,...c.draw,...c.discard,...c.exhaust].some(x=>x.key!=='DEBRIS'&&regentCopy.cards?.[x.key]),library={},used=new Set(),style=model.character==='defect'?'combo':model.character==='regent'?'iron':model.character==='silent'?'dirty':'blade';
    const hand=c.hand.map((card,i)=>{const d=sceneAdapter.describeCard(card);const existing=prior?.combat.hand.find(h=>h.refKey===card.key&&!used.has(h.id)&&h.id!==omitted);const id=existing?.id||'reference_card_'+(++cardSerial);used.add(id);const h={id,refKey:card.key,name:d.name,text:d.text,...(d.referenceFaceText?{referenceFaceText:d.referenceFaceText}:{}),...(d.referenceSynergyTags?{referenceSynergyTags:d.referenceSynergyTags}:{}),cost:card.x?c.energy:Math.max(0,card.cost),referenceStarCost:card.printedStarCost>=0||card.starX?card.starCost:null,referenceStarX:card.starX,referenceStarLabel:regentCopy.ui?.starLabel,baseCost:card.cost,style,type:card.type.toLowerCase(),target:card.target==='AnyEnemy'?'enemy':'self',playable:model.actions.includes(i),upgraded:card.upgraded,artPath:d.artPath,referenceArtFraming:d.referenceArtFraming,referenceCard:true,referenceRules:model.rules,damage:card.damage,block:card.block,sourceIndex:i};library[h.name]={...h,id:'ref-'+card.key,cardTarget:card.target};return h;});
    const enemies=c.enemies.map((e,i)=>{const t=enemyTemplate(e,i,model),gun=t.referenceWeapon&&t.referenceWeapon!=='normal'&&t.referenceWeapon!=='blade'||/rifle|gunner|machine_loader|quick_officer/.test(t.behavior||'')||/act[2-5]_elite_(qin_biao|meng_kui)|elite_mack/.test(t.id);const attacks=e.intent.attacks;return {id:'ref-enemy-'+e.actor,refIndex:i,refPortraitFacing:t.referencePortraitFacing,templateId:t.id,baseId:t.id,name:t.name,kind:c.isElite?'nemesis':t.kind||'normal',behavior:t.behavior,hp:e.hp,maxHp:e.maxHp,block:e.block,refSide:isWuxia(model)?(e.buffs.some(b=>b.id==='BackAttackLeft')?'left':e.buffs.some(b=>b.id==='BackAttackRight')?'right':null):null,firearmStage:t.referenceWeapon&&t.referenceWeapon!=='normal'?t.referenceWeapon:gun?(t.id==='act2_rifle_cart'||/machine_loader|qin_biao/.test(t.id)?'rifle':/river_gunner/.test(t.id)?'carbine':'revolver'):undefined,gunState:attacks?'aim':'reload',intent:attacks?'attack':e.intent.type.toLowerCase(),intentValue:attacks?(e.intent.hits>1?(e.intent.damage/e.intent.hits)+'×'+e.intent.hits:e.intent.damage):e.intent.type==='Defend'?e.intent.damage:0,intentLabel:attacks?(gun?'射击':'出招'):({Buff:'蓄势',Debuff:'扰乱',Defend:'守势',Unknown:'未明'})[e.intent.type]||'蓄势',intentData:{type:attacks?'attack':e.intent.type.toLowerCase(),damage:attacks?e.intent.damage:0,block:e.intent.type==='Defend'?e.intent.damage:0,hits:e.intent.hits,firearm:gun&&attacks,pierce:0,label:attacks?(gun?'射击':'出招'):'蓄势'},intentSecondary:captionSecondary(e,gun),refBuffs:e.buffs,staggerTurns:0,poison:0,flaw:0,fester:0,crippleTurns:0,blind:0};});
    const result={referenceView:true,referenceCurrencyLabel:modern(model.rules)?contentCopy.ui.currencyLabel:undefined,referenceWuxia:isWuxia(model),referencePincer:isWuxia(model)&&c.enemies.some(e=>e.buffs.some(b=>b.id==='BackAttackLeft'||b.id==='BackAttackRight')),referenceFacing:c.facing,referenceRegent:showRegent,referencePrepared:c.prepared,scene:'combat',fixedWidth:1280,fixedHeight:720,timeMs:performance.now(),frameCount:0,viewportScale:1,settings:{...soundSettings,quality:'high'},player:{hp:model.hp,maxHp:model.maxHp,energy:c.energy,maxEnergy:c.maxEnergy,stars:showRegent?c.stars:undefined,starLabel:regentCopy.ui?.starLabel,block:c.block,gold:model.gold,chosenStyle:style,displayName:copy.ui.styles.find(s=>s.id===model.character)?.name,deckSize:model.deck.length,relics:[],refBuffs:c.buffs},combat:{seeded:true,result:'active',hand,enemies,cardLibrary:library,drawPileCount:c.draw.length,discardPileCount:c.discard.length,turn:c.turn+1,actNumber:model.act===3?5:model.act,nodeType:c.isElite?'nemesis':c.isBoss?'gate':'street',encounterId:'reference-'+c.encounter,encounterName:hasContinuity(model)&&c.isElite?C.name(continuityCopy,model.continuity.generation):'第'+model.act+'程',selectedCardId:selected>=0?hand[selected]?.id:null,inspectCardId:null,hoverCardId:null,comboCount:0,comboDiscountUses:0,log:log.slice(-12),playedCards:[],ui:{overlay:null},presentation:{pendingScene:null,transitionMs:0},inspectPresentation:{cardId:null,progress:0,targetVisible:false}},map:{actNumber:model.act===3?5:model.act,currentNodeId:'reference'},nemesis:{pool:[],nextId:1}};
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
  function makeState(){state=presentationState(view,state);}
  function battleRewardRoom(model){
    const at=model.position;
    return !!at&&model.map.some(node=>node.x===at.x&&node.y===at.y&&[1,2,6].includes(node.type));
  }
  async function prepareScene(model,{placeDip=false,atlas=false}={}){
    const art=G.render.realisticJourney.art;
    if(!model.combat){
      const paths=model.phase==='Rest'||model.choose?.rest?[art.background,art.idle,art.heal,art.practice]:model.phase==='TransformSelect'&&model.choose.kind==='Upgrade'&&!G.render.journeyArt.openingUpgrade(model)?[art.rewardBackground,art[model.character==='silent'?'dirty':model.character==='ironclad'?'blade':'unarmed']]:[];
      if(atlas)paths.push(G.render.journeyAtlas.paths[model.act===3?4:model.act-1]);
      if(model.phase==='Ancient'&&model.ancient.proceed)paths.push(G.render.journeyStory.paths.arrival);
      const rewardArt=G.render.journeyArt.rewardArt(model);if(rewardArt)paths.push(rewardArt);
      const continuity=hasContinuity(model),passage=continuity&&C.passage(continuityCopy,model.continuity,storyReads);
      if(passage)paths.push(KGameStoryStage.passageArt(model,passage));
      else if(model.phase==='Event'){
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
      await Promise.allSettled([...new Set(paths.filter(Boolean))].map(p=>G.render.assets.getImageEntry(p).image.decode()));
      if(placeDip&&model.phase==='Shop')await sceneAdapter.prepareShop(model,ctx);
      if(placeDip&&model.phase==='Rest'&&!KGameSceneHandoff.reduced())G.render.realisticJourney.warmRestEntry(ctx);
      if(candidates.length)G.render.rewardDraftMotion.warm(ctx,candidates);
      return;
    }
    const shown=presentationState(model,state),paths=[G.render.journeyArt.place(shown).path,G.render.realisticCombat.playerArt(shown.player.chosenStyle),...shown.combat.hand.map(c=>c.artPath),...shown.combat.enemies.map(e=>G.render.journeyArt.enemyArt(e)||G.render.realisticCombat.enemyArt(e))];
    // Keep the previous scene until this encounter's existing art is decoded.
    // This does not preload the full gallery or change the action history.
    await Promise.allSettled([...new Set(paths.filter(Boolean))].map(p=>G.render.assets.getImageEntry(p).image.decode()));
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
  const sceneAdapter=KGameSceneAdapter({rules:currentRules,currency:()=>contentCopy.ui.currencyLabel,causes:causalReader,art:referenceArt,words:()=>copy.ui,card:textCard,character:()=>view?.character||chosenStyle,definition:id=>cardDefs.get(id),item,stock:()=>shopStock,busy:()=>busy||reader.open,pointer:e=>{pointer=coords(e);},commit:act,
    book:()=>cardsReader('行囊',view.deck),details:(o,b,held)=>itemReader(o,b,held),
    remove:async index=>{await act(13);if(view.phase==='TransformSelect'&&view.choose.kind==='Remove')await act(index);},
    options:(title,options,body)=>showReader(title,p=>{if(body)p.append(el('p',body));for(const o of options)button(o.label,()=>{reader.close();o.run();},p);})});
  G.main={getPointer:()=>pointer,getState:()=>structuredClone(sceneAdapter.state||state||{scene:'title',title:{mode:'reference'}}),getSceneName:()=>sceneAdapter.state?.scene||(state?.combat&&surface.hidden?'combat':'map'),isPaused:()=>busy||reader.open||reportDialog.open,renderNow:()=>draw(),getRafId:()=>0,
    canEndTurn:()=>!busy&&!reader.open&&!reportDialog.open&&!sceneAdapter.active&&!!view?.combat&&!view.combat.selection&&view.actions.includes(view.combat.hand.length),
    getLayoutState:()=>{const s=sceneAdapter.state;return {rewardOverview:!!sceneAdapter.state?.reward?.referenceSpoilsOverview,rewardExtras:s?.reward?.referenceExtras?.length||0,referenceCombat:!sceneAdapter.active&&!!state?.combat,referenceDense:!sceneAdapter.active&&state?.combat?.enemies.length>3,restChoice:s?.rest?.reviewChoice,receiptKind:s?.reviewReceipt?.kind,hasReceipt:!!s?.reviewReceipt,receiptCard:s?.reviewReceipt?.cardName};},queueSceneClick:p=>sceneAdapter.click(p),replaceState:()=>sceneAdapter.cancel()};
  const onboarding=KGameOnboarding({saveKey:SAVE,shell:document.querySelector('#game-shell'),canvas,card:(c,p)=>cardTile(c,p),enabledByDefault:!!window.KGAME_PRODUCT_MODE&&!saved,getState:()=>sceneAdapter.state||state,selected:()=>selected,guide:onboardingReader,prepared:()=>document.querySelector('#prepared-actions')?.click(),storageError:()=>notice('教学提示的进度暂未保存，可继续行程。'),ready:()=>!busy&&!reader.open&&!reportDialog.open&&!entryMode&&!down&&!pointer.isDown&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.render.journeyMotion.debug().transition&&!state?.combat?.presentation?.pendingScene&&!G.scenes.combat.feedback.isBusy()&&Object.keys(G.render.animations.getActiveCardMoveCardIds('combat','draw_card_move')).length===0});
  const combatChoice=KGameCombatSelection({shell:document.querySelector('#game-shell'),busy:()=>busy,view:()=>view,reading:()=>reader.open||reportDialog.open,act,card:cardTile,name:c=>textCard(c).name,source:id=>id?item('cards',id).name:'',details:c=>cardsReader('招式',[c])});
  const combatTools=[['roundPlaque','战况',combatReader]].map(([key,label,open])=>{const n=el('button',null,'combat-tool-hit');n.type='button';n.ariaLabel=label;n.title=label;n.hidden=true;document.querySelector('#game-shell').append(n);n.onclick=()=>{if(!busy&&!reader.open)open();};return{key,node:n};});
  function syncCombatTools(){for(const {key,node:n} of combatTools){const b=!PRACTICE&&view?.phase==='Combat'?G.scenes.combat.debugGetLayout()[key]:null,visible=!!b&&!sceneAdapter.active&&!view.combat.selection&&!G.render.sceneEntry.active()&&!state?.combat?.presentation?.pendingScene;n.hidden=!visible;if(visible){Object.assign(n.style,{left:b.x/12.8+'%',top:b.y/7.2+'%',width:b.width/12.8+'%',height:b.height/7.2+'%'});n.disabled=busy;}}}
  const practice=PRACTICE?KGameBasicPractice({shell:document.querySelector('#game-shell'),canvas,state:()=>state,command:practiceCommand,exit:()=>leavePractice(false),returnLabel:practiceOrigin?'返回流派选择':null}):null;
  function drawWaiting(s,brush){if(!s.referenceWuxia||s.combat.enemies.some(e=>e.hp>0))return;const waiting=s.combat.enemies.map(e=>e.refBuffs.find(b=>b.id==='Reviving'&&b.magnitude>0)).filter(Boolean);const W=G.render.woodcut;waiting.forEach((b,i)=>{const x=990,y=294+i*110,size=window.KGAME_MOBILE?66:58;brush.save();brush.globalAlpha*=.88;brush.beginPath();brush.arc(x,y,size/2,0,Math.PI*2);brush.fillStyle='#29241b';brush.fill();brush.strokeStyle='#ae9672';brush.lineWidth=1.2;brush.stroke();W.text(brush,String(b.magnitude),x,y+9,window.KGAME_MOBILE?31:27,'#d9bd91','center',500,true);W.text(brush,powerName('Reviving'),x,y+size/2+25,window.KGAME_MOBILE?25:21,'#bba889','center',500,true);brush.restore();});}
  function draw(dt=0){
    try{
      const combatVisible=!!state?.combat&&surface.hidden&&!sceneAdapter.active;
 

      const stageArt=document.querySelector('#reference-story-stage:not([hidden])>.story-stage-art');
      G.render.worldViewport?.begin(sceneAdapter.state||(combatVisible?state:entryMode==='menu'||entryMode==='styles'?{scene:'entry',entry:entryMode}:{scene:'title',title:{mode:'menu'}}),{picture:!!stageArt});
      if(stageArt)G.render.worldViewport?.picture(stageArt);
      const queue=state?.referencePrepared;
      preparedActions.update(queue,defectCopy.ui,!!queue&&combatVisible&&(view.character==='defect'||queue.capacity>0));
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
        G.render.animations.render(ctx,'combat');G.scenes.combat.feedback.renderNumbers?.(ctx);G.render.journeyMotion.render(ctx,state);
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
    if(!regentHelp){regentHelp=document.createElement('button');regentHelp.id='regent-resource-help';regentHelp.type='button';regentHelp.ariaLabel='余势与主招';Object.assign(regentHelp.style,{position:'absolute',left:'2.8%',top:'69%',width:'18%',height:'14%',zIndex:'4',padding:'0',background:'transparent',border:'0',color:'transparent'});document.querySelector('#game-shell').append(regentHelp);regentHelp.onclick=()=>{if(busy)return;showReader(modern(view.rules)?readingCopy.regent.title:regentCopy.ui.style.name,p=>{if(modern(view.rules)){KGameReadingClarity.resource(p,view.combat,regentCopy.ui);return;}p.append(el('p',regentCopy.ui.starHelp),el('p',regentCopy.ui.forgeHelp));const cards=[...view.combat.hand,...view.combat.draw,...view.combat.discard,...view.combat.exhaust].filter(c=>c.key==='SOVEREIGN_BLADE');for(const c of cards)p.append(el('p',regentCopy.ui.bladeLabel+' · '+regentCopy.ui.bladeDamageLabel+' '+c.damage+' · '+regentCopy.ui.bladeGrowthLabel+' '+c.blade.growth+(c.blade.allEnemies?' · '+regentCopy.ui.bladeAoELabel:'')+(c.blade.blockAfter?' · '+regentCopy.ui.bladeBlockLabel:'')+' · '+(1+c.replay)+'次'));});};}
    regentHelp.hidden=!state?.referenceRegent||!!sceneAdapter.active||!surface.hidden;
  }
  function tick(time){
    requestAnimationFrame(tick);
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
    if(!KGameSceneHandoff.holdingFrame())draw(dt);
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
    p.targetVisible=!!shown;p.progress=Math.max(0,Math.min(1,p.progress+(shown?dt/190:-dt/140)));
    if(!p.progress&&!shown)p.cardId=null;
  }
  const contains=(b,p)=>p.x>=(b.hitX??b.x)&&p.x<=(b.hitX??b.x)+(b.hitWidth??b.width)&&p.y>=(b.hitY??b.y)&&p.y<=(b.hitY??b.y)+(b.hitHeight??b.height);
  function coords(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*1280/r.width,y:(e.clientY-r.top)*720/r.height,type:e.pointerType||'mouse',isDown:e.buttons>0};}
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0&&e.pointerType!=='touch')return;G.audio.handleUserGesture();if(sceneAdapter.active||!view?.combat||view.combat.selection||busy||reader.open)return;pointer=coords(e);down={...pointer,selected,card:G.scenes.combat.getHandCardAtPoint(state,pointer),at:performance.now()};canvas.setPointerCapture(e.pointerId);if(down.card){const index=state.combat.hand.findIndex(c=>c.id===down.card.id||c.id===down.card.card?.id);if(index>=0){selected=index;makeState();const b=down.card.box,c=state.combat.hand[index];G.render.animations.beginCardDrag('combat',{cardId:c.id,card:{...c,artRole:'combat'},originX:b.x,originY:b.y,width:b.width,height:b.height,pointerX:pointer.x,pointerY:pointer.y,offsetX:pointer.x-b.x,offsetY:pointer.y-b.y});}}hoverTimer=setTimeout(()=>{if(down?.card){const c=state.combat.hand.findIndex(x=>x.id===(down.card.id||down.card.card?.id));if(c>=0){readerOpeningHold=true;cardsReader('招式',[view.combat.hand[c]]);}}},600);});
  canvas.addEventListener('pointermove',e=>{pointer=coords(e);if(down){G.render.animations.updateCardDrag(pointer);if(Math.hypot(pointer.x-down.x,pointer.y-down.y)>12){clearTimeout(hoverTimer);state.combat.inspectCardId=null;state.combat.inspectPresentation.targetVisible=false;}}});
  canvas.addEventListener('pointerleave',()=>{if(!down)pointer={x:-999,y:-999,type:'mouse',isDown:false};});
  canvas.addEventListener('pointercancel',()=>{down=null;clearTimeout(hoverTimer);G.render.animations.clearCardDrag('combat');});
  window.addEventListener('blur',()=>{down=null;clearTimeout(hoverTimer);G.render.animations.clearCardDrag('combat');});
  canvas.addEventListener('pointerup',e=>{if(e.button!==0&&e.pointerType!=='touch')return;clearTimeout(hoverTimer);pointer=coords(e);const dragged=G.render.animations.endCardDrag('combat');if(sceneAdapter.active||!view?.combat||view.combat.selection||busy||reader.open){down=null;return;}const prior=down;down=null;if(!prior)return;if(G.render.statusIcons?.consume?.())return;const c=view.combat,L=G.scenes.combat.debugGetLayout();
    const enemyBoxes=G.scenes.combat.getEnemyLayoutBoxes(state);
    if(potion<0&&dragged?.dragging){
      const index=state.combat.hand.findIndex(card=>card.id===dragged.cardId),shown=state.combat.hand[index];
      const drop=G.render.combatInteraction.targetState(state,enemyBoxes,pointer,dragged.cardId)?.target;
      if(drop){play(index,drop.enemy?.refIndex??-1);return;}
      if(shown)G.render.combatInteraction.reject(state,shown,shown.playable?'target':'energy');return;
    }
    // An exposed hand card wins over the enlarged band of an enemy behind it.
    const releasedCard=G.scenes.combat.getHandCardAtPoint(state,pointer);
    const target=!releasedCard&&enemyBoxes.find(b=>b.enemy.hp>0&&contains(b,pointer));
    if(potion>=0){if(target){act(c.hand.length+1+potion,target.enemy.refIndex);potion=-1;}return;}
    if(selected>=0&&target&&c.hand[selected]?.target==='AnyEnemy'){play(selected,target.enemy.refIndex);return;}
    if(target&&!prior?.card){rememberReaderClick(e);enemyReader(target.enemy.refIndex);return;}
    if(contains(L.endTurn,pointer)){act(c.hand.length);return;}
    if(contains(L.drawPile,pointer)){rememberReaderClick(e);cardsReader('抽牌堆 · 未按抽取顺序排列',c.draw);return;}
    if(contains(L.discardPile,pointer)){rememberReaderClick(e);cardsReader('弃牌堆',c.discard);return;}
    // 战况 opens from the round plaque (旧物 from the belt's relics; the two plaques are retired).
    if(L.roundPlaque&&contains(L.roundPlaque,pointer)){rememberReaderClick(e);combatReader();return;}
    const card=G.scenes.combat.getHandCardAtPoint(state,pointer);if(card){const index=state.combat.hand.findIndex(x=>x.id===(card.id||card.card?.id));if(index>=0){if(prior?.selected===index&&c.hand[index].target!=='AnyEnemy'&&prior&&Math.hypot(pointer.x-prior.x,pointer.y-prior.y)<20)play(index,-1);else{selected=index;makeState();}}}
  });
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(busy||reader.open||sceneAdapter.active||!view?.combat)return;const hit=G.scenes.combat.getHandCardAtPoint(state,coords(e)),index=hit?state.combat.hand.findIndex(c=>c.id===(hit.id||hit.card?.id)):selected;if(index>=0)cardsReader('招式',[view.combat.hand[index]]);});
  function handleBack(){
    const era=document.querySelector('dialog.era-film[open],dialog.era-paper[open]');if(era){era.close();return true;}
    if(reportDialog.open){reportDialog.close();return true;}
    if(reader.open){closeReader();return true;}
    if(busy)return false;
    if(sceneAdapter.cancel()){G.audio.playUiCue('return');return true;}
    if(entryMode==='styles'){G.audio.playUiCue('return');mainMenu();return true;}
    if(!view)return false;
    if(view.combat&&(selected>=0||potion>=0)){
      down=null;clearTimeout(hoverTimer);G.render.animations.clearCardDrag('combat');
      selected=-1;potion=-1;makeState();
    }else pauseMenu();
    return true;
  }
  KGameHost.onBack=handleBack;
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||reader.open||reportDialog.open)return;
    if(e.key==='Escape'&&handleBack()){e.preventDefault();return;}
    if(sceneAdapter.active||!view?.combat||view.combat.selection||busy)return;
    if(e.target instanceof Element&&e.target.closest('button, input, select, textarea, a[href], [contenteditable]'))return;
    if(e.code==='Space'){e.preventDefault();act(view.combat.hand.length);return;}
    const n=Number(e.key)-1;
    if(n>=0&&n<view.combat.hand.length){selected=n;makeState();}
  });
  function play(i,target){if(!view.actions.includes(i)){notice(view.combat.hand[i]?.starCost>view.combat.stars?regentCopy.ui.insufficientStars:'体力不足或当前不能打出这张牌');return;}act(i,target);}
  async function finishCombatFeedback(){
    await new Promise(resolve=>{const frame=()=>{
      if(!G.scenes.combat.feedback.isBusy())resolve();
      else if(document.hidden){G.scenes.combat.feedback.clear();resolve();}
      else requestAnimationFrame(frame);
    };requestAnimationFrame(frame);});
  }
  async function leaveCombat(next){
    const ready=prepareScene(next);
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
    for(const group of ['cards','relics','potions'])shopStock[group]=(stock[group]||[]).map((entry,i)=>shopStock[group][i]||entry||null);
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
  function storyKey(v=view){return hasContinuity(v)&&v.continuity.storyFloor===v.floor?v.continuity.activeStory:'';}
  function eventCopy(key,story=storyKey()){const entry=C.event(continuityCopy,copy.events?.[key],story),body=modern(view?.rules)?contentCopy.paragraphs?.[story||key]:null;return body?{...entry,body}:entry;}
  function rememberEvent(before,after,action){
    const key=before.eventInfo?.key,definition=before.phase==='Event'&&eventCopy(key,storyKey(before));
    if(definition&&(!eventOrigin||eventOrigin.key!==key||eventOrigin.floor!==before.floor)){
      const option=eventOption(before,definition,action);
      eventOrigin={key,...(hasContinuity(before)?{story:storyKey(before)}:{}),act:before.act,floor:before.floor,option:action===3?null:option?.id,before:structuredClone(Object.fromEntries(['hp','maxHp','gold','deck','relics','potions'].map(k=>[k,before[k]])))};
    }
    if(eventOrigin&&(after.act!==eventOrigin.act||after.floor!==eventOrigin.floor||['Map','Complete'].includes(after.phase)))eventOrigin=null;
  }
  function eventResult(){
    const origin=eventOrigin,entry=origin&&eventCopy(origin.key,origin.story||''),before=origin?.before,goods=[];
    if(before){
      const previous=before.potions.filter(Boolean);for(const id of view.potions.filter(Boolean)){const at=previous.indexOf(id);if(at>=0)previous.splice(at,1);else goods.push(sceneAdapter.good('potions',id,-1));}
      for(const r of view.relics)if(!before.relics.some(old=>old.defId===r.defId))goods.push(sceneAdapter.good('relics',r.defId,-1));
    }
    const lines=(before?receipt(before,view):lastReceipt).split('\n').filter(Boolean);
    if(!lines.length)lines.push('气血 '+view.hp+' / '+view.maxHp,'铜钱 '+view.gold+' · 招式 '+view.deck.length+' 张');
    const skippedWatched=origin?.story==='echo:family:watched'&&origin.option===null;
    sceneAdapter.result(view,{context:origin?.story,eventId:origin?.story?C.eventId(origin.story):null,eventKey:origin&&!origin.story?origin.key:null,title:entry?.name||'此事已了',choice:entry?.options?.find(o=>o.id===origin?.option)?.name||'',deed:origin&&!origin.story?entry?.options?.find(o=>o.id===origin.option)?.text||'':'',body:skippedWatched?continuityCopy.events[origin.story].skipResult:entry?.results?.[origin?.option]||'',lines,goods,next:()=>act(view.actions.includes(3)?3:view.actions[0])});
  }
  function persist(){savedEnded=view?.phase==='Complete';if(PRACTICE){savePractice();return;}rememberAscensionWin(view);try{localStorage.setItem(SAVE,JSON.stringify({schema:1,...(SAMPLE?{sample:SAMPLE}:{}),rules:view.rules||LEGACY,character:view.character,seed:view.seed,...(view.ascension?{ascension:view.ascension}:{}),actions,seenActs,routeVisits,nemesis,shopStock,eventOrigin,receipt:lastReceipt,...(hasContinuity()?{initialContinuity,storyReads}:{}),updatedAt:new Date().toISOString()}));saved=JSON.parse(localStorage.getItem(SAVE));markEnded(saved,savedEnded);if(hasContinuity()&&view.continuity.resolved)localStorage.setItem(SAVE+'-continuity',JSON.stringify(view.continuityCarry));}catch(e){notice('无法保存：'+plainError(e,'请稍后再试。'));}}
  function receipt(before,after){const lines=[];for(const [key,label] of [['hp','气血'],['maxHp','气血上限'],['gold','铜钱']]){const d=after[key]-before[key];if(d)lines.push(label+' '+(d>0?'+':'')+d);}const count=a=>a.reduce((m,c)=>(m[c.id+':'+c.upgraded]=(m[c.id+':'+c.upgraded]||0)+1,m),{});const b=count(before.deck),a=count(after.deck);for(const c of after.deck){const k=c.id+':'+c.upgraded;if((a[k]||0)>(b[k]||0)){lines.push('获得 '+textCard(c).name);b[k]=(b[k]||0)+1;}}const oldCounts=count(before.deck),newCounts=count(after.deck);for(const c of before.deck){const k=c.id+':'+c.upgraded;if((oldCounts[k]||0)>(newCounts[k]||0)){lines.push('移出 '+textCard(c).name);newCounts[k]=(newCounts[k]||0)+1;}}for(const r of after.relics)if(!before.relics.some(x=>x.defId===r.defId))lines.push('获得旧物 '+item('relics',r.defId).name);const oldPotions=before.potions.filter(Boolean);for(const id of after.potions.filter(Boolean)){const match=oldPotions.indexOf(id);if(match>=0)oldPotions.splice(match,1);else lines.push('获得 '+item('potions',id).name);}return lines.join('\n');}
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
      if(attack.skipped||(attack.started&&!attack.contacts.length))steps.push({type:'settle',after:end});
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
  async function act(action,target=-1){if(busy||![...view.actions,...(view.potionActions||[])].includes(action))return;G.render.animations.clearCardDrag('combat');setBusy(true,'正在结算');const before=view,previousState=state;try{const next=await api('step',{id:view.id,revision:view.revision,action,target});busyStatus.textContent='';const n=document.querySelector('#notice');clearTimeout(n.timer);n.style.display='none';clearCacheNote();actions.push({action,target});if(before.phase==='Map'){const route=before.routes.find(r=>r.action===action&&r.x!=null);if(route)for(const p of [before.position,route]){const node={act:before.act,x:p.x,y:p.y};if(!routeVisits.some(v=>v.act===node.act&&v.x===node.x&&v.y===node.y))routeVisits.push(node);}}rememberEvent(before,next,action);lastReceipt=before.phase==='CardReward'&&action===3?'本次未收新招':receipt(before,next);if(before.phase==='Combat'){if(action<before.combat.hand.length&&!before.combat.selection)log.push(textCard(before.combat.hand[action]).name);else if(!before.combat.selection&&action===before.combat.hand.length)log.push('第 '+(before.combat.turn+1)+' 回合结束');}if(before.combat?.isElite&&!next.combat){const entry=nemesis.encounters.find(e=>e.act===before.act&&e.floor===before.floor);if(entry)entry.result=next.hp>0?'胜':'败';}view=next;rememberShop(view);selected=-1;potion=-1;persist();onboarding.observe(view,before,action);
        let unstagedDraw=null;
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
            if(isEndTurn)ordered.steps.push({type:'turn_start',before:ordered.beforeEnd,after:state});
            if(staged)G.scenes.combat.feedback.presentReference(previousState,state,ordered.steps,played,isEndTurn);
            else if(!before.combat.selection&&action<before.combat.hand.length&&played){const paid=structuredClone(previousState);paid.player.energy=end.combat.energy;paid.combat.hand=paid.combat.hand.filter(c=>c.id!==played.id);G.scenes.combat.feedback.presentCard(previousState,paid,state,played,{enemy:previousState.combat.enemies.find(e=>e.refIndex===target)||{id:'player'}},previousState.combat.cardLibrary[played.name],[]);}
            else if(isEndTurn)G.scenes.combat.feedback.presentTurn(previousState,state,ordered.steps);
            else if(next.phase==='Combat')unstagedDraw=state;
            await finishCombatFeedback();
          }
        }
        const secondGate=window.KGameAscension?.secondGate(before,next);if(secondGate)await secondGate.cover();
        const leavingCombat=before.phase==='Combat'&&next.phase!=='Combat';
        G.scenes.combat.feedback.clear({continueCombat:before.phase==='Combat'&&next.phase==='Combat',preserveResultAudio:leavingCombat&&next.hp>0,preserveGunshotAudio:leavingCombat});
        if(before.phase==='Combat'&&next.phase!=='Combat')await leaveCombat(next);
        const canvasPhases=['Map','Combat','Shop','Rest','CardReward','RelicReward','Treasure','TransformSelect'];
        const passage=hasContinuity(next)&&C.passage(continuityCopy,next.continuity,storyReads);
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
        await KGameSceneHandoff.run(before.phase,next.phase,()=>before.phase!==next.phase||narrative?
          prepareScene(next,{placeDip,atlas:atlas&&!!(eventDip||rewardReturn||firstDeparture)}):Promise.resolve(),()=>{
          render();if(before.phase!==next.phase&&sceneAdapter.active)draw();
          if(unstagedDraw)G.audio.playCombatBeat('draw',previousState,unstagedDraw);
        },{sceneMotion,placeDip,eventDip,rewardReturn,map,spoils,rewardDecline:before.phase==='CardReward'&&action===3&&next.phase==='RelicReward'&&(next.rewards.gold||next.rewards.potion||next.rewards.relic)?{draw,slots:sceneAdapter.state.reward.options.map((_,i)=>G.render.realisticJourney.cardBox(sceneAdapter.state.reward,i))}:null,narrative:window.KGAME_PRODUCT_MODE?narrative:undefined});
        if(secondGate)await secondGate.reveal();
        showCacheNote(before,next);
      }catch(e){const card=before.phase==='Combat'&&!before.combat?.selection&&action<(before.combat?.hand?.length??0);notice(plainError(e,card?'这一式没能使出，可先换一式，或结束回合。':'这一步没能完成，可换个做法再试。'));}finally{setBusy(false);}}
  async function start(character,seed,history=[],rules=RULES,resuming=false,ascension=0){
    if(busy)return;
    const from=entryMode||view?.phase||'menu',pendingEntry=from==='styles'?window.KGameEntryMotion?.waitForGate():null;setBusy(true,'正在载入');
    try{
      const restoring=resuming&&saved?.rules===rules&&(SAMPLE?saved?.sample===SAMPLE:saved?.seed===seed);
      const difficulty=restoring?(saved.ascension??0):ascension;if(!restoring)ascensionRaise=null;
      if(!validAscension(difficulty))throw Error('进阶档必须是 0 至 10 的整数');
      initialContinuity=null;storyReads=['delivered','delivered-silent'].includes(SAMPLE)?[1,2,3,4]:[];
      if(KGameRules.atLeast(rules,6)){if(restoring&&saved.rules===rules){initialContinuity=saved.initialContinuity||null;storyReads=saved.storyReads||[];}else{try{initialContinuity=JSON.parse(localStorage.getItem(SAVE+'-continuity')||'null');}catch{}}}
      view=await (SAMPLE?api('sample',{name:SAMPLE,actions:history}):api('run',{character,seed,actions:history,rules,...(difficulty?{ascension:difficulty}:{}),...(KGameRules.atLeast(rules,6)?{continuity:initialContinuity}:{})}));
      view.rules??=LEGACY;copy=copyForRules(view.rules);actions=history.slice();shopStock=restoring?(saved.shopStock||null):null;rememberShop(view);routeVisits=restoring?(saved.routeVisits||[]):[];seenActs=restoring?(saved.seenActs||[]):[];nemesis=restoring?(saved.nemesis||{id:null,encounters:[]}):{id:null,encounters:[]};log=[];eventOrigin=restoring&&saved.eventOrigin?.act===view.act&&saved.eventOrigin?.floor===view.floor?saved.eventOrigin:null;lastReceipt=restoring?(saved.receipt||''):'';selected=-1;persist();
      await KGameSceneHandoff.run(from,view.phase,async()=>{await prepareScene(view);busyStatus.textContent='';},()=>{render();if(sceneAdapter.active)draw();});
    }catch(e){notice('无法开始行程：'+plainError(e,resuming?'这份存档没能续上。':'请稍后再试。'));}finally{window.KGameEntryMotion?.endGateWait(pendingEntry);setBusy(false);}
  }
  function clearSurface(title,lead){sceneAdapter.hide();KGameHeritage.surface(view);surface.hidden=false;surface.replaceChildren();if(title)surface.append(el('h2',title));if(lead)surface.append(el('p',lead,'lead'));if(lastReceipt)surface.append(el('div',lastReceipt,'receipt'));document.querySelector('#potionbar').replaceChildren();surface.scrollTop=0;}
  function practiceStatus(){try{return JSON.parse(localStorage.getItem(NORMAL_SAVE+'-practice-status')||'null');}catch{return null;}}
  function openPractice(course='basic',origin=null){if(!['basic','regent','prepared','causality'].includes(course))course='basic';const query=new URLSearchParams({practice:course==='basic'?'1':course});if(origin&&styleCourses[origin.character]===course&&seedValid(origin.seed)){query.set('from','styles');query.set('seed',origin.seed);}location.assign(location.pathname+'?'+query);}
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
  async function inspectSavedJourney(){
    if(!saved||SAMPLE||PRACTICE)return;
    try{const mark=JSON.parse(localStorage.getItem(ENDED_KEY)||'null');if(mark?.schema===1&&mark.journey===journeyMark(saved)){savedEnded=!!mark.ended;return;}}catch{}
    try{
      const restored=await api('run',{character:saved.character,seed:saved.seed,actions:saved.actions,rules:saved.rules,ascension:saved.ascension??0,continuity:saved.initialContinuity||null});
      savedEnded=restored.phase==='Complete';markEnded(saved,savedEnded);
    }catch{savedEnded=false;}
  }
  function newJourney(){
    if(view?.phase==='Complete'){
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
      view=next;lastReceipt='';selected=-1;potion=-1;savePractice();await prepareScene(view);render();
    }catch(e){notice(plainError(e,'这一步没能完成，可换个做法再试。'));}finally{setBusy(false);}
  }
  const prepareEntry=mode=>mode==='styles'?G.render.stylePreparation.prepare():Promise.allSettled([G.render.assets.getImageEntry(G.render.journeyEntry.paths.menu).image.decode()]);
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
    sceneAdapter.hide();onboarding.observe(null);view=null;copy=currentCopy;state=null;entryMode='menu';lastReceipt='';readerParent=null;clearCacheNote();
    document.querySelector('#potionbar').replaceChildren();combatBelt?.hide();journeyBar?.hide();surface.hidden=true;
    document.querySelector('#open-pause').hidden=true;document.querySelector('#run-ledger').hidden=true;
    syncEntrySound();KGameHeritage.menu({saved:savedEnded?null:saved,newRun:newJourney,practice:openPractice,special:practiceMenu,resume:()=>{if(!knownRules(saved.rules)){notice('此存档规则版本不匹配');return;}start(saved.character,saved.seed,saved.actions,saved.rules,true);},settings:settingsReader,sights:window.KGameSights?.list&&window.KGameEra?.sightsTitle()?sightsReader:null,credits:showCredits,quit:window.KGAME_PRODUCT_MODE&&KGameHost.canExit?()=>KGameHost.exit():null});
    };
    if(from==='menu'){KGameSceneHandoff.cancel();show();return;}
    return presentPage(from,'menu',()=>prepareEntry('menu'),show,{coverDialog:reportDialog});
  }
  function styleMenu(focus=false){
    const from=entryMode,show=()=>{
    entryMode='styles';syncEntrySound();KGameHeritage.styles({options:copy.ui.styles,selected:chosenStyle,
      select:(id,keyboard)=>{if(id!==chosenStyle)G.audio.playStylePreview(({ironclad:'blade',silent:'dirty',regent:'iron',defect:'combo'})[id]);chosenStyle=id;styleMenu(keyboard);},back:mainMenu,start:enterCity,loadout:starterReader,seed:seedReader,ascension:warrantPicker()});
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
    return {level,unlocked,words:KGameAscension.words(level,unlocked),change:(step,keyboard)=>{
      const next=Math.max(0,Math.min(unlocked,level+step));if(next===level)return;
      chosenAscension[chosenStyle]=next;G.audio.playUiCue?.('toggle');styleMenu(keyboard?(step<0?'less':'more'):false);}};
  }
  function enterCity(){
    if(busy)return;
    if(!window.KGAME_PRODUCT_MODE||!saved||savedEnded){start(chosenStyle,runSeed,[],RULES,false,chosenWarrant());return;}
    let cancel;
    showReader('替换行程记录？',p=>{
      p.append(el('p','入城后会替换本机的行程记录。若要继续原行程，请取消并回主菜单选择「再续前路」。'));
      const row=el('div',null,'actions');p.append(row);
      cancel=button('取消',closeReader,row);
      button('替换并入城',()=>{reader.close();start(chosenStyle,runSeed,[],RULES,false,chosenWarrant());},row);
    });
    cancel.focus();
  }
  function seedReader(){showReader('行程种子',p=>{const label=el('label','行程种子 ','seed'),input=el('input');input.id='seed';input.value=runSeed;input.maxLength=20;input.autocomplete='off';label.append(input);p.append(label);p.append(el('p','最多20位字母或数字；留空则随机生成。'));button('确定',()=>{const value=input.value.trim();if(value&&!/^[A-Za-z0-9]{1,20}$/.test(value)){notice('行程种子只能使用字母和数字，最多20位。');input.focus();return;}runSeed=value||randomSeed();reader.close();},p);});reader.classList.add('seed-reading');}
  function starterReader(){
    const profile=catalog.professions.find(o=>o.id===chosenStyle),counts=new Map();
    for(const id of profile.starter)counts.set(id,(counts.get(id)||0)+1);
    const rows=[...counts];
    showReader('起手招式',p=>{p.style.setProperty('--starter-columns',rows.length);const style=copy.ui.styles.find(o=>o.id===chosenStyle);if(style)p.append(el('p',style.description.match(/^[^。]*。/)?.[0]||style.description));if(profile){const relic=item('relics',profile.relic);p.append(el('p','气血 '+profile.maxHp+' · 起手 '+profile.starter.length+' 张 · '+relic.name+'：'+relic.text));}const grid=el('div',null,'cards');for(const [id,count]of rows){const d=cardDefs.get(id);if(!d)throw Error('起手招式未找到');const card={...d,key:d.entry,damage:d.baseDamage,block:d.baseBlock,x:d.hasEnergyCostX,printedStarCost:d.starCost,starX:d.hasStarCostX,upgraded:false};const tile=cardTile(card,grid,()=>{cardsReader('招式',[card]);readerParent=starterReader;});tile.append(el('small','× '+count));}p.append(grid);if(!window.KGAME_PRODUCT_MODE&&chosenStyle==='defect'){const row=el('div',null,'actions');for(const [sample,label]of [['defect-queue','招路小样'],['defect-cycle','回收小样'],['defect-status','负担小样']])button(label,()=>location.href=location.pathname+'?sample='+sample,row);p.append(row);}if(!window.KGAME_PRODUCT_MODE&&chosenStyle==='regent'){const row=el('div',null,'actions');for(const [sample,label]of [['regent-stars','余势小样'],['regent-forge','主招小样'],['regent-generate','生成小样']])button(label,()=>location.href=location.pathname+'?sample='+sample,row);p.append(row);}});
  }
  function importRunReader(){
    showReader('导入行程记录',p=>{
      p.append(el('p','可导入从新行程导出的 JSON 文件。旧行程沿用当时的规则；导入后会替换本机当前行程。'));
      const input=el('input');input.type='file';input.accept='.json,application/json';input.setAttribute('aria-label','选择行程记录');p.append(input);
      const status=el('p','请选择文件。','import-status');status.setAttribute('aria-live','polite');p.append(status);
      const go=button('导入并继续',()=>{},p,true,'import-confirm');
      input.onchange=async()=>{go.disabled=true;const file=input.files?.[0];if(!file)return;
        try{if(file.size>8*1024*1024)throw Error('文件过大，请选择游戏导出的行程记录。');const candidate=JSON.parse(await file.text());
          if(!compatibleSave(candidate))throw Error('行程记录不完整或不适用于当前版本，请选择游戏导出的 JSON 文件。');
          const style=currentCopy.ui.styles.find(s=>s.id===candidate.character)?.name||candidate.character;
          status.textContent=style+' · 已记录 '+candidate.actions.length+' 步；确认后继续这段行程。';go.disabled=false;
          go.onclick=async()=>{if(busy)return;go.disabled=true;const previous=saved;setBusy(true);
            try{await api('run',{character:candidate.character,seed:candidate.seed,actions:candidate.actions,rules:candidate.rules,continuity:candidate.initialContinuity||null});localStorage.setItem(SAVE,JSON.stringify(candidate));saved=candidate;readerParent=null;reader.close();setBusy(false);await start(saved.character,saved.seed,saved.actions,saved.rules,true);}
            catch(e){saved=previous;status.textContent='未能导入：'+e.message;go.disabled=false;}finally{setBusy(false);}
          };
        }catch(e){status.textContent=e instanceof SyntaxError?'文件无法读取，请选择游戏导出的 JSON 行程记录。':e.message;}
      };
    });reader.classList.add('run-import');
  }
  function settingsReader(){
    showReader('设置',p=>{
      for(const [key,name]of [['volume','主音量'],['musicVolume','背景音乐'],['sfxVolume','音效']]){
        const row=el('label',null,'sound-setting'),nameNode=el('span',name),input=el('input'),value=el('output');
        input.type='range';input.min='0';input.max='100';input.step='1';input.value=String(Math.round(soundSettings[key]*100));input.setAttribute('aria-label',name);value.value=input.value+'%';
        input.oninput=()=>{G.audio.handleUserGesture();soundSettings[key]=Number(input.value)/100;value.value=input.value+'%';input.setAttribute('aria-valuetext',value.value);try{localStorage.setItem(SAVE+'-sound',JSON.stringify(soundSettings));}catch{}applySound();if(state)Object.assign(state.settings,soundSettings);};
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
    if(id===5&&view.phase==='Complete'){await window.KGameEra?.epilogue(view,continuityCopy);await openRunReport();return;}
    const next=view.phase;
    const changeChapter=next==='Map'&&(id===2||id===4)&&!C.passage(continuityCopy,view.continuity,storyReads);
    const nextReading=id===1?'chapterTwo':id===3?'chapterThree':null;
    const options=changeChapter?{chapter:{id,draw}}:nextReading&&window.KGAME_PRODUCT_MODE?
      {narrative:{kind:nextReading,draw}}:undefined;
    await presentPage('passage:'+id,next,()=>prepareScene(view),render,options);
  }
  function render(){
    onboarding.observe(view);
    const previousPresentation=sceneAdapter.state||state||{scene:'title',title:{mode:entryMode||'menu'}};
    entryMode=null;
    const keepEvent=view.phase==='Event'&&(view.eventInfo.id<0||view.actions.length===1&&view.actions[0]===3);
    sceneAdapter.hide(previousPresentation,keepEvent);
    KGameHeritage.surface(view,true);
    if(!hasContinuity()&&view.combat?.isElite&&!nemesis.encounters.some(e=>e.act===view.act&&e.floor===view.floor)){
      if(!nemesis.id)nemesis.id=enemyTemplate(view.combat.enemies[0],0,view).id;
      nemesis.encounters.push({act:view.act,floor:view.floor,actor:view.combat.enemies[0].actor,result:'交锋中'});
      persist();
    }
    const passage=hasContinuity()?C.passage(continuityCopy,view.continuity,storyReads):null;
    updateHeader();applySound();syncRunSound(view,passage);
    surface.hidden=true;
    document.querySelector('#potionbar').replaceChildren();
    if(view.phase!=='Combat'||passage)combatBelt?.hide();
    if(view.phase==='Combat'||passage||view.phase==='Complete')journeyBar?.hide();else journeyBar?.render(view);
    if(passage){state=null;sceneAdapter.passage(view,{...passage,next:()=>continuePassage(passage.id),...(window.KGameEra?.passage(view,passage.id,continuityCopy)||{})});return;}
    if(view.phase==='Combat'){makeState();if(previousPresentation.scene!=='combat')G.render.journeyMotion.change(previousPresentation,state);draw();if(combatBelt)combatBelt.render(view);else renderPotions();if(view.combat.selection)selectionScreen();return;}
    state=null;if(sceneAdapter.show(view,lastReceipt))return;
    if(view.phase==='Map')return mapScreen();if(view.phase==='Ancient')return ancientScreen();if(view.phase==='CardReward')return cardReward();if(view.phase==='RelicReward')return rewardScreen();if(view.phase==='Treasure')return sceneAdapter.receipt(view,lastReceipt.split('\n').filter(Boolean));if(view.phase==='Shop')return shopScreen();if(view.phase==='FakeMerchant')return fakeMerchantScreen();if(view.phase==='Rest')return restScreen();if(view.phase==='TransformSelect')return chooseScreen();if(view.phase==='Event')return eventScreen();if(view.phase==='BundleSelect')return bundleScreen();if(view.phase==='CrystalSphere')return sphereScreen();if(view.phase==='Complete')return completeScreen();clearSurface('途中');const row=el('div',null,'actions');view.actions.forEach(a=>button(a===3?'继续前行':'领取',()=>act(a),row));surface.append(row);
  }
  function mapScreen(){
    const opening=hasContinuity()&&view.act===1&&view.position.y===0?continuityCopy.onboarding:null;
    const motive=opening?(view.continuity.replay?opening.replayFight:view.continuity.retryAct?opening.retryFight:opening.firstFight):null;
    // The goal stays on the map for the whole leg instead of turning into the generic lead after
    // the first stop. 第一程 keeps its opening line (replay / retry their own) until the 原件 is in hand; after
    // that, and in later legs, the leg's task line from 千里送卷 says why the road goes on.
    const first=continuityCopy.onboarding,goal=!hasContinuity()?copy.ui.mapLead:view.act===1&&!view.continuity.milestones?.includes(1)?(view.continuity.replay?'重走北城旧路。':view.continuity.retryAct?'前往城外转移点，取回原件。':first.openingGoal):continuityCopy.onboarding?.legGoals?.[view.act]||continuityCopy.ui.task?.[view.act-1]||copy.ui.mapLead;
    sceneAdapter.map(view,{lead:goal,firstFight:motive,visited:routeVisits.filter(p=>p.act===view.act).map(p=>p.x+':'+p.y),pursuit:hasContinuity()&&window.KGamePursuit?KGamePursuit.mapLine(view,continuityCopy):null,order:hasContinuity()&&window.KGamePursuit?KGamePursuit.mapOrder(view,continuityCopy,G.render.journeyArt.places['act'+(view.act===3?5:view.act)+'-street']?.name.split(' · ')[0]):null});
  }
  function ancientScreen(){
 

    if(!seenActs.includes(view.act)||view.ancient.proceed)journeyBar?.hide();else journeyBar?.render(view);
    if(!seenActs.includes(view.act)){
      const contact=window.KGAME_PRODUCT_MODE&&modern(currentRules())&&view.act===1&&!view.ancient.proceed;
      const prepareContact=()=>contact?Promise.allSettled([G.render.journeyArt.rewardArt(view),
        ...view.actions.map(a=>sceneAdapter.good('relics',view.ancient.options[a],a)).map(o=>o.artPath||G.render.assets.getRelicPath(o.id))]
        .map(path=>G.render.assets.getImageEntry(path).image.decode())):Promise.resolve();
      const next=()=>presentPage('act-intro','ancient-choices',prepareContact,()=>{
        seenActs.push(view.act);persist();ancientScreen();
      },contact?{narrative:{kind:'contact',draw}}:undefined);
      const body=hasContinuity()?(view.act===1&&view.continuity.replay?continuityCopy.replayIntro:
        view.act===1&&view.continuity.retryAct?continuityCopy.retryIntro:continuityCopy.actIntros[view.act-1]):
        copy.ui.branches.find(b=>b.id===view.character)?.acts[view.act-1]||'';
      const opening=hasContinuity()&&view.act===1&&!view.continuity.replay&&!view.continuity.retryAct?continuityCopy.onboarding:null;
      sceneAdapter.passage(view,{title:'第 '+view.act+' 程',body:opening?opening.openingGoal+'\n\n'+opening.openingBody:body.replace(/([。！？])(?=.)/g,'$1\n'),next,...(window.KGameEra?.intro(view)||{})});
      return;
    }
    if(view.ancient.proceed){sceneAdapter.passage(view,{title:copy.ui.ancientTitle,body:copy.ui.ancientDone+(lastReceipt?'\n\n'+lastReceipt:''),button:'启程',next:()=>act(view.actions[0])});return;}
    const contact=modern(currentRules())&&view.act===1;
    sceneAdapter.choices(view,{title:copy.ui.ancientTitle,lead:copy.ui.ancientIntro,ancient:contact||view.act===3,contact,goods:view.actions.map(a=>({...sceneAdapter.good('relics',view.ancient.options[a],a),enabled:true})),pick:o=>act(o.action),confirm:'收下旧物'});
  }
  // Cards offered by an encounter on this floor (五方讲席 and the like) are not 临阵所得.
  function cardReward(){const contact=G.render.journeyArt.openingFollowUp(view),cards=view.rewards.cards.slice(0,3).flatMap((c,i)=>c?[{...c,referenceAction:i}]:[]);if(view.actions.includes(5)&&view.rewards.fourth)cards.push({...view.rewards.fourth,referenceAction:5});const offered=!contact&&!battleRewardRoom(view)&&eventOrigin?.act===view.act&&eventOrigin?.floor===view.floor;sceneAdapter.choices(view,{title:contact?copy.ui.ancientTitle:offered&&copy.ui.eventRewardTitle||copy.ui.cardRewardTitle,lead:onboarding.rewardLead(view.actions.includes(3)),cards,contact,direct:!contact&&!window.KGAME_MOBILE,battleDraft:!contact&&battleRewardRoom(view),skipLabel:copy.ui.cardRewardSkipLabel,pick:o=>act(o.action),skip:view.actions.includes(3)?()=>act(3):null,extra:view.actions.filter(a=>a>=4&&a!==5).map(a=>({label:({4:'舍牌换取进展',6:'重抽本次候选'})[a]||'继续',run:()=>act(a)}))});}
  function rewardScreen(){const contact=G.render.journeyArt.openingFollowUp(view),goods=[],r=view.rewards;let action=0;for(const [present,group,id,name,text]of [[r.gold,'relics',0,'铜钱 × '+r.gold,'收进行囊'],[r.potion,'potions',r.potion],[r.relic,'relics',r.relic],[r.card,'relics',0,'招式',copy.ui.rewardEntryDescription]])if(present){const a=action++,o=sceneAdapter.good(group,id,a,0,!id?(name==='招式'?'secret_manual':'heavy_money_bag'):undefined);if(name)Object.assign(o,{name,description:text,confirmLabel:name==='招式'?copy.ui.rewardEntryConfirm:undefined});if(!id&&group==='relics'&&name!=='招式')o.coins=r.gold;o.enabled=a<3&&view.actions.includes(a);if(id===r.potion&&r.potion&&view.potions.every(Boolean))o.description='药囊已满，先丢弃一瓶再领取。'+o.description;goods.push(o);}for(const a of view.actions.filter(a=>a<3&&a>=action))goods.push({...sceneAdapter.good('relics',0,a),name:'招式',description:copy.ui.rewardEntryDescription,confirmLabel:copy.ui.rewardEntryConfirm,enabled:true});if(!goods.length&&view.actions.includes(3))return sceneAdapter.receipt(view,lastReceipt.split('\n').filter(Boolean));sceneAdapter.choices(view,{title:contact?copy.ui.ancientTitle:view.eventInfo?.key&&view.eventInfo.key!=='RESULT'&&copy.ui.eventRewardTitle||copy.ui.rewardTitle,lead:lastReceipt,overview:true,direct:true,goods,contact,pick:o=>act(o.action),confirm:'领取',skip:view.actions.includes(3)?()=>act(3):null,skipLabel:'继续',extra:view.actions.filter(a=>a>=4&&a<=6).map(a=>({label:'丢弃第 '+(a-3)+' 瓶药',run:()=>act(a)}))});}
  function shopScreen(){sceneAdapter.show(view,lastReceipt);}
  function restScreen(){sceneAdapter.show(view,lastReceipt);}
  function chooseScreen(){
    const pool=view.choose.offer.length?view.choose.offer:view.deck;
    const title=({Remove:'选择删去的招式',Upgrade:'选择精进的招式',Duplicate:'选择复制的招式',Enchant:'选择附加效果的招式',TransformToRandom:'选择替换的招式'})[view.choose.kind]||'选择招式';
    const contact=G.render.journeyArt.openingFollowUp(view);
    const offer=view.choose.offer.length>0;
    // Multi-pick offers (e.g. two cards in a row) state the real remaining count.
    const picksLeft=Math.max(1,Number(view.choose.picks)||1);
    // Adding offered cards takes one press with a mouse; removal, upgrade and other deck edits keep their confirmation.
    const direct=offer&&!contact&&!window.KGAME_MOBILE;
    const offerHint=offer?(picksLeft>1?'还可选 '+picksLeft+' 张收入牌组。':onboarding.rewardLead(view.choose.optional&&view.actions.includes(pool.length))):'';
    sceneAdapter.choices(view,{title:contact?copy.ui.ancientTitle:title,lead:[contact?lastReceipt:'',offerHint].filter(Boolean).join('\n\n'),direct,
      choiceLabel:contact?(offer?'选择一式收入牌组':title):undefined,
      cards:pool,compareUpgrade:view.choose.kind==='Upgrade',contact,pick:o=>act(o.action),confirm:'确认选择',
      skip:view.choose.optional&&view.actions.includes(pool.length)?()=>act(pool.length):null,skipLabel:offer?'本次不收':'跳过'});
  }
  function selectionScreen(){combatChoice.show(view,copy.ui.selections);}
  function eventScreen(){
    const info=view.eventInfo,e=eventCopy(info.key),result=info.id<0||view.actions.length===1&&view.actions[0]===3;
    if(result)return eventResult();
    if(!storyKey()&&!info.page)window.KGameEra?.eventSeen?.(info.key);
    const page=info.page>0?(copy.ui.eventPages?.[info.key+':'+info.page]||copy.ui.eventPages?.[info.key+':later']):null;
    const format=s=>String(s||'').replaceAll('{cost}',storyKey()&&info.key==='CRYSTAL_SPHERE'?info.value0:info.cost);
    const options=[];
    for(const a of view.actions){
      // Locked copy variants describe disabled versions of an option; they are not
      // additional rule actions and must not shift later paid choices or the exit.
      let o=page?.options?.[a]||eventOption(view,e,a),name=a===3?'离开':result?'继续':o?.name||'继续',text=result?'':format(o?.text),risk=!page?o?.risk:null;
      if(risk==='无')risk=null;
      if(info.key==='DOLL_ROOM'&&info.page>0&&info.dolls[a]){const d=item('relics',info.dolls[a]);name=d.name;text=d.text;}
      if(info.key==='SLIPPERY_BRIDGE'&&a===0){text='失去 '+textCard(view.deck[info.value0]||{}).name+'。';risk=null;}
      if(info.key==='SLIPPERY_BRIDGE'&&a===1){text='死抓铁索会受伤，并重新确定可能失去的牌。继续坚持，伤势会加重。';risk=null;}
      if(info.key==='ABYSSAL_BATHS'&&a===0){text='气血上限与当前气血增加2，随后会受伤。继续加练，伤势会加重。';risk=null;}
      if(info.key==='TABLET_OF_TRUTH'&&a===0){text='失去 '+info.cost+' 气血上限。'+(info.page===4?'精进全部可精进的牌。':'随机精进1张牌。')+(info.cost>=view.maxHp?'此选择将结束本局。':'');risk=null;}
      if(info.key==='ENDLESS_CONVEYOR'&&a===0){text='支付40铜钱。'+({1:'气血上限与当前气血增加4。',2:'随机精进1张牌。',3:'选择将1张牌替换为随机牌。',4:'获得1张杂学牌。',5:'获得1瓶药。',6:'恢复10气血。',7:'获得75铜钱。',8:'获得特殊招式。'})[info.value0];risk=null;}
      if(info.key==='LUMINOUS_CHOIR'&&a===1)text+=' 支付 '+info.value0+' 铜钱。';
      if(info.key==='CRYSTAL_SPHERE'&&a===0){if(storyKey())text=text.replaceAll('{cost}',info.value0);else text+=' 支付 '+info.value0+' 铜钱。';}
      if(info.key==='WHISPERING_HOLLOW'&&a===0)text='支付 '+info.value0+' 铜钱，获得2瓶药。';
      if(info.key==='THE_FUTURE_OF_POTIONS'){
        const id=a<3?view.potions.filter(Boolean)[a]:null;
        if(id)text='交出 '+item('potions',id).name+'，选择1张已精进的招式。';
        else{name='离开';text='';risk=null;}
      }
      if(storyKey()){
        // Previews describe the offer. eventResult shows the confirmed gains and story.
        if(info.key==='SELF_HELP_BOOK'&&a<3){const e=copy.enchantments[['SHARP','NIMBLE','SWIFT'][a]];text=text.replaceAll('{enchant}',e.name)+' '+e.text.replaceAll('{amount}',2);}
        if(info.key==='TEA_MASTER'&&a<3){const key=['BONE_TEA','EMBER_TEA','TEA_OF_DISCOURTESY'][a],e=copy.relics[key];text=text.replaceAll('{relic}',e.name)+' '+e.text;}
      }
      const lethal=info.key==='TRIAL'&&info.page===4&&a===1||info.key==='TABLET_OF_TRUTH'&&a===0&&info.cost>=view.maxHp;
      const run=()=>{if(lethal)showReader('本局将结束',p=>{p.append(el('p',text));button('确认选择',()=>{reader.close();act(a);},p);button('返回',()=>reader.close(),p);});else act(a);};
      options.push({action:a,label:name,detail:[text,risk].filter(Boolean).join(' '),run});
    }
    sceneAdapter.event(view,{context:storyKey(),eventId:storyKey()?C.eventId(storyKey()):null,title:result?'此事已了':e?.name||'途中相逢',art:modern(view.rules)?contentArt.events?.[info.key]?.path:null,body:result?lastReceipt:[page?.body||e?.body||copy.ui.eventFallback,e?.risk&&e.risk!=='无'&&!page?e.risk:''].filter(Boolean).join('\n'),options});
  }
  function bundleScreen(){const contact=G.render.journeyArt.openingFollowUp(view),selected=Math.max(0,view.bundle.selected);sceneAdapter.choices(view,{title:contact?copy.ui.ancientTitle:'选取一组招式',contact,lead:'第 '+(selected+1)+' 组'+(view.bundle.selected<0?' · 尚未选定':''),cards:view.bundle.cards.slice(selected*3,selected*3+3),group:true,pick:()=>act(2),confirm:'收下整组',extra:[0,1].map(i=>({label:(i===view.bundle.selected?'✓ ':'')+'第 '+(i+1)+' 组',run:()=>act(i)}))});}
  function fakeMerchantScreen(){sceneAdapter.show(view,lastReceipt);}
  let sphereTool=0;
  function sphereScreen(){clearSurface(eventCopy('CRYSTAL_SPHERE')?.name||'探查藏物','还可探查 '+view.sphere.remaining+' 次');const row=el('div',null,'actions');button((sphereTool===0?'✓ ':'')+'大范围',()=>{sphereTool=0;sphereScreen();},row);button((sphereTool===121?'✓ ':'')+'小范围',()=>{sphereTool=121;sphereScreen();},row);surface.append(row);const grid=el('div',null,'sphere');for(let y=0;y<11;y++)for(let x=0;x<11;x++){const a=x*11+y,type=view.sphere.cells[a];button(({hidden:'·',empty:' ',Gold:'钱',CardReward:'牌',Potion:'药',Relic:'物',Curse:'负'})[type]||'·',()=>act(a+sphereTool),grid,!view.actions.includes(a+sphereTool));}surface.append(grid);}
  function aftermaths(){return hasContinuity()?C.aftermaths(continuityCopy,view.continuity,copy,id=>potionDefs.get(id)?.rarity||''):[];}
  function outcomeText(){return hasContinuity()?C.outcome(continuityCopy,view.continuity):(view.hp>0&&view.won?copy.ui.victory:copy.ui.defeat);}
  function pursuitLines(){return view.continuity.history.map(e=>C.name(continuityCopy,e.generation)+' · 第 '+e.act+' 程 · '+stationAt(e.act,e.floor)+' 站 · '+(e.won?'胜':'败')+' · '+e.turns+' 回合 · 气血 '+e.hp+(e.lastCard?' · '+item('cards',e.lastCard).name:'')+(e.disrupted?' · '+continuityCopy.ui.supportUsed:''));}
  function causalReader(story){
    const ui=contentCopy.ui,c=view.continuity;
    showReader(ui.causeTitle,p=>{
      for(const line of KGameCausality.recollection(story,c,continuityCopy,copy,ui))p.append(el('p',line));
      const prior=el('details',null,'recollection-prior');prior.append(el('summary',ui.recollection.prior));
      for(const line of KGameCausality.priorChoices(story,c,continuityCopy,copy,ui))prior.append(el('p',line));
      const e=[...c.echoes].reverse().find(e=>e.key===story&&e.act===view.act&&e.floor===view.floor);
      if(e)prior.append(el('p',e.support?ui.supportEarned:ui.supportNotEarned));
      prior.append(el('h3',ui.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,ui))prior.append(el('p',line));
      p.append(prior);
    });reader.classList.add('causal-reading');
  }
  function missionReader(){showReader(continuityCopy.ui.missionTitle,p=>{
    const c=view.continuity,ui=contentCopy.ui;
    p.append(el('p',c.outcome==='victory'?ui.missionDone:view.phase==='Complete'?ui.missionFailed:continuityCopy.ui.task[view.act-1]));
    contentCopy.stages.forEach((stage,i)=>p.append(el('p',stage[c.milestones.includes(i+1)?'done':'pending'])));
    // 沿途人情 dropped 12-06: the 人情簿 tells the same people in story words; the support lines stay (nowhere else).
    p.append(el('h3',ui.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,ui))p.append(el('p',line));
  });reader.classList.add('causal-reading');}
  async function openRunReport(){
    if(busy||reportDialog.open)return;
    const victory=view.hp>0&&view.won,s=structuredClone(sceneAdapter.state),title=victory?copy.ui.resultTitle:copy.ui.defeatTitle;
    s.runReport={active:true,outcome:victory?'victory':'defeat',title,verdict:title,styleName:copy.ui.styles.find(x=>x.id===view.character)?.name,prompt:outcomeText(),
      summaryRows:[{label:'止步',value:'第 '+view.act+' 程 · '+station(view)+' 站'},{label:'牌组',value:view.deck.length+' 张'},{label:'随身旧物',value:view.relics.length+' 件'},{label:'铜钱',value:view.gold},{label:'气血',value:view.hp+' / '+view.maxHp}],
      ...(hasContinuity()?{sections:KGameCausality.reportSections(view,continuityCopy,copy,contentCopy.ui,id=>potionDefs.get(id)?.rarity||'',id=>cardDefs.get(id)?.type),detailTitle:contentCopy.ui.ledger.details}:{}),
      detailLines:hasContinuity()?[...view.continuity.milestones.map(m=>continuityCopy.ui.progress[m-1]),...aftermaths(),...pursuitLines()]:nemesis.encounters.map(e=>'第 '+e.act+' 程 · 第 '+stationAt(e.act,e.floor)+' 站 · '+e.result)};
    const relics=new Map(view.relics.map(r=>{const d=sceneAdapter.good('relics',r.defId,-1);return [d.id,d];}));
    const content=document.querySelector('#dialog-content');content.replaceChildren();reportDialog.dataset.panel='runReport';reportDialog.classList.add('reference-ledger');reportDialog.querySelector('.ledger-footer')?.remove();document.querySelector('#dialog-title').textContent='此行账簿';document.querySelector('#back-dialog').hidden=true;
    G.render.journeyBook.renderReport(content,s,{inheritance:false,relic:id=>relics.get(id),relicPath:id=>G.render.assets.getRelicPath(id)});
    const art=victory?(hasContinuity()?KGameStoryStage.endingArt(view.character):G.render.journeyStory.paths.victory):G.render.journeyStory.paths.defeat;
    G.render.referencePolish.report(content,art);
    window.KGameAscension?.ledger(content,{level:view.ascension??0,won:victory,raised:ascensionRaise?.character===view.character&&ascensionRaise.seed===view.seed?ascensionRaise.level:0});
    const controls=el('div',null,'ledger-footer');
    button('再入江湖',()=>{reportDialog.close();newJourney();},controls);
    reportDialog.append(controls);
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
  function completeScreen(){sceneAdapter.passage(view,{title:view.hp>0&&view.won?copy.ui.resultTitle:copy.ui.defeatTitle,body:outcomeText()+'\n\n第 '+view.act+' 程 · '+station(view)+' 站 · 牌组 '+view.deck.length+' 张 · 铜钱 '+view.gold,art:view.hp>0&&view.won?G.render.journeyStory.paths.victory:G.render.journeyStory.paths.defeat,button:'查看本局结算',next:openRunReport});}
  function renderPotions(){const filled=view.potions.filter(Boolean).length;if(filled)button('药囊 · '+filled,potionReader,document.querySelector('#potionbar'));}
  function reserveDetails(parent){if(!isWuxia()||!view.combat)return;const fold=el('details',null,'reserve-fold'),summary=el('summary'),label=el('span',copy.ui.reserveLabel),count=el('strong',String(view.combat.potionReserve),'reserve-count');summary.append(label,document.createTextNode(' '),count);fold.append(summary);const prose=el('div',null,'reserve-prose');copy.ui.reserveDetails.split(/(?<=。)/).filter(Boolean).forEach(t=>prose.append(el('p',t)));fold.append(prose);parent.append(fold);}
  function potionReader(selectedSlot){
    const slot=Number.isInteger(selectedSlot)?selectedSlot:Math.max(0,view.potions.findIndex(Boolean));
    showReader('药囊',p=>{
      if(view.combat?.selection)p.append(el('p','请先完成当前选牌，再使用药品。'));
      reserveDetails(p);const spread=el('div',null,'potion-spread'),pictures=el('div',null,'potion-portrait'),pages=el('div',null,'potion-pages'),belt=el('div',null,'potion-belt');
      view.potions.forEach((id,i)=>{
        const d=id?item('potions',id):null,art=id?(isWuxia()?referenceArt('potions',id)?.path:null)||G.render.assets.getRelicPath(sceneAdapter.good('potions',id,-1).id):null;
        const tab=button('',()=>potionReader(i),belt,false,'potion-slot');tab.dataset.potionTab=i;tab.setAttribute('aria-label',(i+1)+' · '+(d?.name||'空位'));tab.setAttribute('aria-pressed',String(i===slot));
        if(art){const thumb=el('img');thumb.src='/'+art;thumb.alt='';tab.append(thumb);}else tab.append(el('span','空位','potion-empty-slot'));
        tab.append(el('small',String(i+1),'potion-slot-number'));
        const box=el('section',null,'potion-entry');box.dataset.potionSlot=i;box.hidden=i!==slot;
        if(!id){box.append(el('h3','空位'));pages.append(box);return;}
        box.append(el('h3',d.name),el('p',d.text,'potion-effect'));const row=el('div',null,'potion-actions');const use=view.combat?view.combat.hand.length+1+i:2000+i;
        button('使用',()=>{if(view.combat?.selection)return;reader.close();if(view.combat&&potionDefs.get(id)?.target==='AnyEnemy'){potion=i;notice('选择用药目标');}else act(use);},row,!!view.combat?.selection||![...view.actions,...view.potionActions].includes(use),'potion-use');
        button('丢弃',()=>{reader.close();act(1000+i);},row,!view.potionActions.includes(1000+i),'potion-discard');box.append(row);pages.append(box);
        if(i===slot&&art){const picture=el('img');picture.src='/'+art;picture.alt=d.name;pictures.append(picture);}
      });
      spread.classList.toggle('potion-empty',!view.potions[slot]);spread.append(pictures,pages);p.append(spread,belt);
    });reader.classList.add('potion-reading');
  }
  function nemesisReader(){
    if(!hasContinuity()){showReader('宿敌',p=>{if(!nemesis.id){p.append(el('p','尚无交锋记录。'));return;}p.append(el('h3',G.enemies.definitions[nemesis.id].name),el('p',copy.ui.nemesisLead));for(const e of nemesis.encounters)p.append(el('p','第 '+e.act+' 程 · 第 '+stationAt(e.act,e.floor)+' 站 · '+e.result));});return;}
    showReader(continuityCopy.ui.pursuitTitle,p=>{
      const c=view.continuity,ui=continuityCopy.ui;
      const folio=el('div',null,'pursuit-folio'),identity=el('aside',null,'pursuit-identity'),body=el('div',null,'pursuit-content');
      const head=ui.successorNames[c.generation%ui.successorNames.length],origin=window.KGameEra?.origin(head);
      identity.append(el('span','现任追缉头目','pursuit-eyebrow'),el('h3',head),...(origin?[el('p',origin,'pursuit-origin')]:[]),el('p','第 '+(c.generation+1)+' 任'),el('p','已败退 '+c.defeats+' / 3 次','pursuit-count'));
      const rule=el('details',null,'pursuit-rule');rule.append(el('summary','头目如何接任'),el('p',ui.retirement));identity.append(rule);
      window.KGameAscension?.pursuit(identity,view.ascension??0);
      body.tabIndex=0;body.setAttribute('aria-label','报录正文');
      const blocked=c.blockPreparation||c.activeDisruption&&view.combat?.isElite;
      const intel=el('section',null,'pursuit-intel');intel.append(el('h3','此番布防'));
      const active=!!view.combat?.isElite,newUi=contentCopy.ui;
      if(blocked){const support=el('div',null,'pursuit-support');support.append(el('strong',newUi.supportTitle));for(const line of KGameCausality.support(view,continuityCopy,newUi))support.append(el('p',line));intel.append(support);}
      else intel.append(el('p',active?newUi.activeDeployment:c.memory?contentCopy.memoryPending[c.memory]:newUi.noUsableMemory));
      intel.append(el('p',active?newUi.actualEnemiesTitle+'：'+state.combat.enemies.filter(e=>e.hp>0).map(e=>e.name).join('、'):newUi.pendingDeployment));
      const explanation=el('details',null,'pursuit-rule');explanation.append(el('summary',c.memory?'旧报录所载：'+({Attack:'攻击招式',Skill:'技艺周旋',Power:'久战蓄势'})[c.memory]:'调防依据'));
      if(c.memory)explanation.append(el('p',KGameCausality.fmt(newUi.historyPrior,{type:contentCopy.types[c.memory]})));
      explanation.append(el('p',newUi.automaticActions));
      if(c.generation&&c.memory)explanation.append(el('p',ui.inherited));
      explanation.append(el('p',ui.pursuitLead));intel.append(explanation);body.append(intel);
      const history=el('section',null,'pursuit-history');history.append(el('h3','历次交锋'));
      if(!c.history.length)history.append(el('p','尚无交锋记录。','pursuit-empty'));
      for(const e of [...c.history].reverse()){
        const entry=el('article',null,'pursuit-entry'),head=el('header');head.append(el('strong',C.name(continuityCopy,e.generation)),el('span',e.won?'追兵败退':'此战失利','pursuit-result'));entry.append(head);
        entry.append(el('p','第 '+e.act+' 程 · '+stationAt(e.act,e.floor)+' 站　'+e.turns+' 回合　战后气血 '+e.hp,'pursuit-place'));
        if(e.lastCard)entry.append(el('p','末招：'+item('cards',e.lastCard).name));
        for(const line of KGameCausality.history(e,contentCopy))entry.append(el('p',line,'pursuit-record-note'));
        history.append(entry);
      }
      body.append(history);folio.append(identity,body);p.append(folio);
    });reader.classList.add('pursuit-reading');
  }
  // 人情簿 and 见闻录 (story step 2, batch 4) open in the pursuit folio; era.js builds them and pages the paper
  // once the reader is open and sized.
  // 人情簿 and 见闻录 are film pages laid over the game frame (era.js); closing one returns to the pause menu or main menu beneath.
  function ledgerReader(){window.KGameEra?.ledger(view);}
  function sightsReader(){window.KGameEra?.sights(window.KGameSights?.list?.()||[]);}
  function combatReader(){showReader('战况',p=>{p.append(el('h3','自身状态'));if(isWuxia()){reserveDetails(p);if(view.combat.infernoReserve?.length)p.append(el('p',copy.ui.infernoPendingLabel+' '+view.combat.infernoReserve.length+' · '+view.combat.infernoReserve.join(' + ')));}appendStatuses(p,view.combat.buffs,'player');for(const e of state.combat.enemies){p.append(el('h3',e.name));appendStatuses(p,e.refBuffs,'enemy');}p.append(el('p',log.slice(-20).join('\n')));button('查看消耗牌',()=>cardsReader('消耗牌',view.combat.exhaust),p);});reader.classList.add('subpage-reading');}
  function relicReader(){showReader('旧物',renderRelics);reader.classList.add('subpage-reading');}
 


  function renderRelics(p){
    const relics=view.relics||[];reader.classList.add('relic-reading');
    if(!relics.length){p.append(el('p','行囊里还没有旧物。','relic-empty'));return;}
    const grid=el('div',null,'relic-grid');
    for(const r of relics){
      const d=item('relics',r.defId),def=relicDefs.get(r.defId),rarity=def?.rarity,tone=({Starter:'starter',Common:'common',Uncommon:'uncommon',Rare:'rare',Shop:'shop',Event:'event',Ancient:'ancient'})[rarity]||'common';
      const x=el('article',null,'relic-entry tone-'+tone),figure=el('span',null,'relic-icon'),icon=paintedIcon('relics',r.defId);
      figure.setAttribute('aria-hidden','true');
      if(icon){const img=el('img');img.src='/'+icon;img.alt='';img.decoding='async';img.onerror=()=>{img.remove();figure.textContent=combatBelt?.glyph(d.name,'relic')||'物';};figure.append(img);}
      else figure.textContent=combatBelt?.glyph(d.name,'relic')||'物';
      const text=el('div',null,'relic-text'),head=el('h3',d.name),word=({Starter:'随身',Common:'凡品',Uncommon:'精品',Rare:'稀有',Shop:'商货',Event:'奇遇所得',Ancient:'古物'})[rarity];
      if(word)head.append(el('small',word));
      text.append(head,el('p',d.text));if(r.counter)text.append(el('small','当前计数 '+r.counter,'relic-count'));
      x.append(figure,text);grid.append(x);
    }
    p.append(grid);
  }
  function onboardingReader(){
    showReader('行路手册',p=>{
      const row=el('div',null,'onboarding-handbook-actions');
      p.append(el('p','出招由你安排。自动提示跟着实际操作出现，「收起」只收起眼前这一条。'));
      button(onboarding.debug().enabled?'关闭自动提示':'开启自动提示',()=>{if(onboarding.debug().enabled)onboarding.disable();else onboarding.enable();onboardingReader();},row);
      p.append(row);
      // The part that belongs to where the book is opened comes first: the fight's lessons in a fight,
      // 收下新招 on a reward page, 「路上」 on the map and at every stop.
      const list=el('div',null,'onboarding-handbook'),phase=view?.phase,unit=modern(view?.rules)?contentCopy.ui.currencyLabel:'大洋';
      const road=el('section',null,'handbook-road'),lines=el('div',null,'handbook-road-lines');
      for(const [name,text] of [['路标','先点一下亮起的路标，看过说明再走。'],['岔路','走上一条岔路，就不能折返。'],['交锋','胜后得'+unit+'与招式；强敌更凶，另有旧物。'],['黑市','用'+unit+'买招式与旧物，也可付钱撤去旧招。'],['破庙','裹伤恢复气血，或精进一张招式。'],['奇遇','看清每个选择的代价，再作决定。']]){const line=el('p');line.append(el('strong',name),text);lines.append(line);}
      road.append(el('h3','路上'),lines);
      const lessons=onboarding.lessons().filter(l=>!l.character||l.character===(view?.character||chosenStyle)).map(lesson=>{const section=el('section');section.append(el('h3',lesson.title),onboarding.figure(lesson.id),el('p',lesson.text));return [lesson,section];});
      const fight=lessons.filter(([l])=>l.id!=='reward').map(([,s])=>s),reward=lessons.filter(([l])=>l.id==='reward').map(([,s])=>s);
      list.append(...(phase==='Combat'?[...fight,...reward,road]:['CardReward','RelicReward','TransformSelect','BundleSelect'].includes(phase)?[...reward,road,...fight]:[road,...reward,...fight]));
      p.append(list);
    });reader.classList.add('onboarding-reading','subpage-reading');
  }
  function pauseMenu(){
    if(!view||busy)return;readerParent=null;
    if(PRACTICE){showReader(COURSE==='basic'?'基础练习':'特色机制练习',p=>{button('继续练习',()=>reader.close(),p);button('从头再练',()=>{reader.close();startPractice(true);},p);button(practiceOrigin?'返回流派选择':'退出练习',()=>leavePractice(false),p);});return;}
 
    showReader('行程',p=>{p.append(el('p','第 '+view.act+' 程 · 第 '+station(view)+' 站'+(view.ascension&&window.KGameAscension?' · '+KGameAscension.label(view.ascension):''),'pause-summary'));
      const row=el('div',null,'pause-actions');p.append(row);
      if(view.phase!=='Complete')button('继续行程',()=>reader.close(),row,false,'pause-resume');
      let belongings=row,records=row,utilities=row;
      if(window.KGAME_PRODUCT_MODE){
        const group=(cls,label)=>{const nav=el('nav',null,cls);nav.setAttribute('aria-label',label);row.append(nav);return nav;};
        belongings=group('pause-belongings','随身物品');records=group('pause-records','行程记录');utilities=group('pause-utilities','其他操作');
      }
      const tool=(name,fn,parent=row)=>button(name,()=>{fn();readerParent=pauseMenu;},parent);
      tool('牌组',()=>cardsReader('牌组',view.deck),belongings);
 
      const relicEntry=tool('旧物',relicReader,belongings),relicCount=(view.relics||[]).length;
      if(relicCount){relicEntry.append(el('small',relicCount+' 件','pause-count'));relicEntry.setAttribute('aria-label','旧物 '+relicCount+' 件');}
      tool('药囊',potionReader,belongings);
      tool(hasContinuity()?continuityCopy.ui.pursuitTitle:'宿敌',nemesisReader,records);if(hasContinuity())tool(continuityCopy.ui.missionTitle,missionReader,records);if(hasContinuity()&&window.KGameEra?.ledgerTitle())button(KGameEra.ledgerTitle(),ledgerReader,records);tool('设置',settingsReader,utilities);tool('行路手册',onboardingReader,utilities);
      button('返回主菜单',()=>{reader.close();if(SAMPLE)location.href='/rebuild/play.html';else mainMenu();},utilities,false,'pause-main');
      button('导出本局存档',exportRun,utilities,!saved);
      tool('制作与鸣谢',showCredits,utilities);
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
    showReader('制作与鸣谢',p=>{
      p.append(el('h3','江湖残卷 '+PRODUCT_VERSION),el('p','晚清背景策略卡牌游戏。'),el('h3','程序与规则'),el('p','战斗与行程规则使用 evangambit/sts2，遵循 MIT 许可。'));
      button('MIT 许可全文',()=>{const parent=readerParent;showReader('MIT 许可',body=>body.append(el('pre',copy.license||'')));reader.classList.add('credits-reading');readerParent=()=>{showCredits();readerParent=parent;};},p,false,'notice-link');
      p.append(el('h3','美术、音频与字体'));
      for(const [name,path]of [['人物来源与许可','art/revision-20261008/credits.html'],['补充美术来源与许可','art/correction-20261008/credits.html'],['音频来源与许可','audio/credits.html'],['宋体许可','fonts/song-OFL.txt'],['墨体许可','fonts/ink-OFL.txt'],['黑体许可','fonts/sans-OFL.txt']]){
        const b=button(name,()=>{const parent=readerParent;bundledNotice(name,'/assets/'+path,()=>{showCredits();readerParent=parent;});},p,false,'notice-link');b.dataset.notice=path;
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
  window.KGameReference={version:PRODUCT_VERSION,presentationRevision:'heritage-wuxia-91',productMode:!!window.KGAME_PRODUCT_MODE,getView:()=>structuredClone(view),getState:()=>structuredClone(sceneAdapter.state||state),getSceneControls:()=>sceneAdapter.controls,getActions:()=>actions.slice(),start,act,render,getCopy:()=>copy,saveKey:SAVE,onboarding,practice,getAscension:()=>view?.ascension??0,getUnlockedAscension,setUnlockedAscension,maxAscension:10,startAtAscension:(character,seed,level=0)=>start(character,seed,[],RULES,false,level)};
  Promise.all([api('catalog'),...['copy.json','wuxia-copy.json','wuxia-art.json','continuity-copy.json','regent-copy.json','defect-copy.json','s6-art.json','s6-copy.json','reading-copy.json'].map(file=>fetch('/rebuild/ui/'+file).then(r=>{if(!r.ok)throw Error('文案尚未就绪');return r.json();}))]).then(async ([cat,words,adapted,art,continuity,regent,defect,media,content,clarity])=>{await KGameCardSeals.ready;readingCopy=clarity;KGameReadingClarity.configure(clarity);continuityCopy=continuity;contentArt=media;contentCopy=content;catalog=cat;legacyCopy=words;wuxiaCopy=adapted;regentCopy=regent;defectCopy=defect;revision7Copy={...adapted,cards:{...adapted.cards,...regent.cards},relics:{...adapted.relics,...regent.relics},potions:{...adapted.potions,...regent.potions},powers:{...adapted.powers,...regent.powers,...Object.fromEntries(['STRENGTH','WEAK','VULNERABLE','VIGOR','PLATING'].filter(k=>adapted.powers[k]).map(k=>[k,adapted.powers[k]]))},ui:{...adapted.ui,styles:[...adapted.ui.styles,regent.ui.style]}};currentCopy={...revision7Copy,cards:{...revision7Copy.cards,...defect.cards},relics:{...revision7Copy.relics,...defect.relics,...content.relics},events:{...revision7Copy.events,...content.events},potions:{...revision7Copy.potions,...defect.potions},powers:{...revision7Copy.powers,...defect.powers,...content.powers},ui:{...revision7Copy.ui,styles:[...revision7Copy.ui.styles,defect.ui.style]}};for(const [key,word] of Object.entries(clarity.cards)){if(!currentCopy.cards[key])throw Error("未知的说明牌目 "+key);currentCopy.cards[key]={...currentCopy.cards[key],...word};}wuxiaArt=art;copy=currentCopy;cat.cards.forEach(c=>cardDefs.set(c.id,c));cat.relics.forEach(c=>relicDefs.set(c.id,c));cat.potions.forEach(c=>potionDefs.set(c.id,c));if(SAMPLE){surface.hidden=true;sampleNavigation();const resume=saved?.sample===SAMPLE;start(SAMPLE_CHARACTER,'SCENESAMPLE',resume?saved.actions:[],SAMPLE_RULES,!!resume).then(()=>{if(SAMPLE==='dossier'&&view)nemesisReader();});}else if(PRACTICE){await startPractice();}else{await inspectSavedJourney();mainMenu();if(new URLSearchParams(location.search).get('begin')==='1'){chosenStyle=['ironclad','silent','regent','defect'].includes(entryParams.get('style'))?entryParams.get('style'):'ironclad';runSeed=seedValid(entryParams.get('seed'))?entryParams.get('seed'):randomSeed();await styleMenu();}if(new URLSearchParams(location.search).get('lessons')==='1')practiceMenu();if(saveNotice)notice(saveNotice);}}).catch(e=>{clearSurface('正在准备新行程');notice(plainError(e,'载入出了问题，请重新打开游戏。'));});
})();
