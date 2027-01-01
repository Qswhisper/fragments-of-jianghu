/* r6 presentation reads only witnessed facts. It never changes the rule history. */
window.KGameContinuity = (() => {
  const arts=['assets/journey/scene-style-20261110/chen-handoff.png','assets/journey/chapters-film-20261214/post.webp','assets/journey/chapters-film-20261214/tianjin.webp','assets/journey/events-20261028/act4_rail_spikes.png','assets/journey/story-20261002/report-victory-v2.png'];
  const roots={family:'act1_child_in_embers',school:'act1_teahouse_poison',transport:'act2_overturned_caravan',informer:'act3_informer_confession'};
  function eventId(story){return story?.startsWith('echo:')?story.replaceAll(':','_'):roots[story?.split(':')[1]];}
  function event(words,base,story){
    const entry=words.events?.[story];if(!entry||!base)return base;
    return {...base,name:entry.title,body:entry.body,risk:null,
      options:base.options.map(o=>({...o,...entry.options[o.id],text:story.startsWith('echo:')&&base.id==='THIS_OR_THAT'&&o.id==='PLAIN'?'粗木匣有毒针，内藏一笔铜钱。':words.mechanics?.[base.id]?.[o.id]||o.text,risk:null})),
      results:Object.fromEntries(Object.entries(entry.options).map(([k,v])=>[k,v.result]))};
  }
  // The escort is the promise. Only delivery confirms receipt. Taking the
  // bottle and meeting the bookseller again are both independent choices.
  function deliveryBody(page,c,pursuit=''){
    const paragraphs=page.body.split('\n');
    if(page.testimony&&c.facts?.some(f=>f.chain==='informer'&&f.helped&&f.choice===1))
      paragraphs.splice(1,0,page.testimony);
    if(pursuit)paragraphs.splice(-1,0,pursuit);
    return paragraphs.join('\n');
  }
  function passage(words,c,read){
    const id=c?.milestones.find(m=>!read.includes(m));if(!id)return null;
    const page=id===1&&c.replay?words.replayHandoff:id===1&&c.retryAct?words.retryHandoff:words.passages[id-1];
    return {title:page.title,button:page.button,body:id===5?deliveryBody(page,c):page.body,
      id,art:arts[id===1&&c.retryAct&&!c.replay?1:id-1]};
  }
  function outcome(words,c,retrying=false){if(retrying&&c.outcome==='defeat'&&!c.milestones.includes(1))return words.outcomes.defeatBeforeRetry;return words.outcomes[c.outcome==='victory'?'victory':c.milestones.includes(4)?'defeatVerified':c.milestones.includes(1)?'defeatCarrying':'defeatBeforeRetrieval'];}
  // A decision can outlive its offer. Only the accepted rule actions tell us
  // what was taken. Older journeys can still name the witnessed decision.
  let describe=()=>null;
  function useReceipts(fn){describe=fn;}
  function observedStyle(e){
    const styles=['Attack','Skill','Power'];
    return e?.lastCard&&styles.includes(e.memory)&&styles.includes(describe('cards',e.lastCard)?.type)?e.memory:'';
  }
  // A status or curse can be the last card of a fight whose majority
  // changed. An earlier, matching style across that break has a different source.
  function reportSource(c){
    if(!c.memory)return;
    for(let i=c.history.length-1;i>=0;i--){
      const e=c.history[i];
      if(e.memory!==c.memory)return;
      if(observedStyle(e))return e;
      if(e.preparation!==c.memory)return;
    }
  }
  function receiptText(entry){
    const r=entry?.receipt;
    if(!r)return '';
    if(r.kind==='potion'){
      const name=r.taken?describe('potions',r.item)?.name:'';
      const taken=r.taken?(name?'收下「'+name+'」':'收下')+' '+r.taken+' 瓶':'一瓶也没收';
      if(!r.closed)return (r.taken?taken+'，':'')+'尚有 '+(r.offered-r.taken)+' 瓶待取舍。';
      return taken+(r.taken&&r.offered>r.taken?'，留下 '+(r.offered-r.taken)+' 瓶':'')+'。';
    }
    if(!r.closed)return r.kind==='study'?'尚未选定修习的招式。':'尚未选定招式。';
    if(!r.taken)return '没有收下新招。';
    const card=describe('cards',r.item),skill=describe('enchantments',r.enchantment);
    if(!card?.name)return '';
    const name='「'+card.name+(r.upgraded?'⁺':'')+'」'+(r.upgraded?'（已精进）':'');
    const extra=skill?.name?'修习「'+skill.name+'」'+(r.amount>1?' '+r.amount:''):'';
    if(r.kind==='study')return name+(extra||'已修习')+'。';
    return '收下'+name+(r.taken>1?' × '+r.taken:'')+(extra?'，'+extra:'')+'。';
  }
  function agreement(entry){
    if(!entry||entry.choice===3)return '';
    const key=entry.key||'root:'+entry.chain,a=entry.choice;
    // Even when someone promised medicine, the player may have declined it.
    const lines={
      'echo:family:shelter':a===0?'葛木匠给你看了车上的樟脑毒烟。':'葛木匠帮你打开了药车的暗格。',
      'echo:transport:joined':a===0?'你在山坳遇到骆把头。驮队的人拿出三瓶樟脑毒烟供你挑选。':'你和骆把头在山坳会合，打开了官车的暗格。',
      'echo:school:fellowship':'邓教头托同门给你留了本拳经。你读了'+['封底','内页','总纲'][a]+'。',
      'echo:informer:allies':'掌柜说余九的口供已经递出去了。你读了拳经的'+['封底','内页','总纲'][a]+'。',
      'echo:school:divided':'你交出一瓶药，老教习依约教你拆招。'
    };
    return (lines[key]||'')+(lines[key]&&entry.support?'你还托人截下追缉报录。':'');
  }
  function witnessed(entry,fallback){
    const line=agreement(entry)||fallback||'';
    const text=receiptText(entry);
    return text?line+(line&&!/[。！？]$/.test(line)?'。':'')+text:line;
  }
  function choiceName(entry,fallback){
    if(!entry||entry.choice===3)return fallback;
    const k=entry.key||'root:'+entry.chain;
    if(k==='root:informer')return entry.choice===0?'答应交人':'护送撤离';
    if(['echo:family:shelter','echo:transport:joined'].includes(k))
      return entry.choice===0?(entry.support?'看药并托人截报':'查看药瓶'):'查看暗格';
    return fallback;
  }
  function aftermaths(words,c,base,potionRarity){
    const lines=[];
    for(const f of c.facts){const key='root:'+f.chain,e=words.events[key],native=base.events[({family:'THIS_OR_THAT',school:'BRAIN_LEECH',transport:'JUNGLE_MAZE_ADVENTURE',informer:'POTION_COURIER'})[f.chain]],option=native.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))[f.choice];
      if(e?.options[option?.id]?.aftermath)lines.push(witnessed(f,e.options[option.id].aftermath));
      if(!c.echoes.some(x=>x.key.startsWith('echo:'+f.chain+':')))lines.push(words.ui.unmet);
    }
    for(const e of c.echoes){if(e.choice===3){lines.push(words.events[e.key].skipResult);continue;}const nativeKey=({30:'POTION_COURIER',39:'THIS_OR_THAT',27:'CRYSTAL_SPHERE',11:'SELF_HELP_BOOK',38:'THE_FUTURE_OF_POTIONS',37:'TEA_MASTER'})[e.event];const option=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():base.events[nativeKey]?.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))[e.choice]?.id;const text=words.events[e.key]?.options[option]?.aftermath;if(text)lines.push(witnessed(e,text));else if(e.event===38&&e.support)lines.push(words.ui.supportDetail);}
    return lines;
  }
  // Web saves can contain the CLR spelling of carry fields. The rules retain
  // the newest 32 old engagements, then append this journey's engagements.
  function carryField(value,name){
    const key=Object.keys(value||{}).find(k=>k.toLowerCase()===name);
    return key===undefined?undefined:value[key];
  }
  function currentHistory(c,prior){
    const retained=carryField(prior,'history');
    return (c?.history||[]).slice(Array.isArray(retained)?Math.min(32,retained.length):0);
  }
  function transfers(c,prior){
    const first=currentHistory(c,prior)[0];
    return first?Math.max(0,(c.generation||0)-first.generation):0;
  }
  const chief=(words,generation)=>words?.ui?.successorNames?.[generation]||'追缉使';
  const name=(words,generation)=>chief(words,generation)+' · 第'+(generation+1)+'任';
  return {eventId,event,passage,deliveryBody,outcome,aftermaths,chief,name,carryField,currentHistory,transfers,useReceipts,observedStyle,reportSource,receiptText,agreement,witnessed,choiceName};
})();
