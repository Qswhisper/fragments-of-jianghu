/* Presentation of witnessed continuity only. No writes, RNG or inferred future actors. */
window.KGameCausality = (() => {
  const roots={family:'THIS_OR_THAT',school:'BRAIN_LEECH',transport:'JUNGLE_MAZE_ADVENTURE',informer:'POTION_COURIER'};
  const carriers={30:'POTION_COURIER',39:'THIS_OR_THAT',27:'CRYSTAL_SPHERE',11:'SELF_HELP_BOOK',38:'THE_FUTURE_OF_POTIONS',37:'TEA_MASTER'};
  // r14 records the actual row. Earlier journeys can still use their own
  // current map, or an unambiguous origin. Act 2 can take the Golden Compass
  // path (17 stations instead of 15), so an inherited act 3 floor alone
  // cannot distinguish an origin of 34 from an origin of 36.
  function stationAt(view,act,floor,entry,archive=false){
    if(!Number.isInteger(act)||act<1||act>3||!Number.isInteger(floor)||floor<1)return null;
    const limit=entry?.bossStation??[0,16,17,14][act];
    const origin=act===1?floor===1:act===2?floor===18:floor===34||floor===36;
    const valid=row=>Number.isInteger(row)&&(row>0||row===0&&origin)&&row<=limit&&row<floor;
    if(valid(entry?.station))return entry.station;
    if(!archive&&act===view?.act&&Number.isInteger(view.floor)&&Number.isInteger(view.position?.y)&&
      view.position.y>=0&&floor<=view.floor){
      const row=floor-view.floor+view.position.y;
      if(valid(row))return row;
    }
    const start=act===1?1:act===2?18:null;
    return start!==null&&valid(floor-start)?floor-start:null;
  }
  // A settled r6–r13 receipt can still be the last journey on disk. Match
  // its untrimmed carry and continuous path before copying *its own* rows
  // into the next r14 request. Never borrow this map for older generations.
  function withLegacyRoute(carry,receipt){
    const route=receipt?.routeVisits,prior=receipt?.initialContinuity,old=prior?.history||[],list=carry?.history;
    // Pre-continuity journeys did not replace the carry. Also leave older
    // alias spellings untouched when the previous prefix cannot be checked.
    if(!window.KGameRules?.atLeast(receipt?.rules,6)||KGameRules.atLeast(receipt.rules,14)||
      (prior&&(!Number.isInteger(prior.attempt)||!Array.isArray(prior.history))))return carry;
    if(!route?.length||!list?.length||list.length>=32||list.length<=old.length||
      carry.attempt!==(prior?.attempt??1)+1||!list.some((e,i)=>i>=old.length&&e.act===3&&e.station==null)||
      old.some((e,i)=>JSON.stringify(e)!==JSON.stringify(list[i])))return carry;
    const start=route.findIndex(p=>p.act===3);
    if((start!==33&&start!==35)||route.length>start+15)return carry;
    for(let i=0;i<route.length;i++){
      const act=i<17?1:i<start?2:3;
      if(route[i].act!==act||route[i].y!==i-(act===1?0:act===2?17:start))return carry;
    }
    for(let i=old.length;i<list.length;i++){
      const battle=list[i],node=route[battle.floor-1];
      if(!node||node.act!==battle.act||!node.y||i>old.length&&battle.floor<=list[i-1].floor||
        Object.keys(battle).some(key=>key!=='station'&&key.toLowerCase()==='station'))return carry;
    }
    return {...carry,history:list.map((e,i)=>i>=old.length&&e.act===3&&e.station==null?
      {...e,station:route[e.floor-1].y}:e)};
  }
  let stationOf=(act,floor,entry)=>stationAt(null,act,floor,entry);
  const fmt=(s,v={})=>{
    let line=String(s||'');
    if(!/\{(?:站|floor)\}/.test(line))return line.replace(/\{([^{}]+)\}/g,(_,k)=>v[k]??'');
    const row=stationOf(v.act,v.floor,v);
    if(row==null)line=line.replace(/第\{(?:站|floor)\}站/g,'');
    return line.replace(/\{([^{}]+)\}/g,(_,k)=>(k==='站'||k==='floor'?row:v[k])??'');
  };
  const useStation=fn=>{if(typeof fn==='function')stationOf=fn;};
  const options=(base,key)=>base.events?.[key]?.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))||[];
  const witnessed=(entry,text)=>window.KGameContinuity?.witnessed?.(entry,text)??text;
  const choiceName=(entry,text)=>window.KGameContinuity?.choiceName?.(entry,text)??text;
  function fact(f,words,base,ui,other=false){
    const event=words.events['root:'+f.chain],o=options(base,roots[f.chain])[f.choice];
    return {line:event&&o?fmt(ui[other?'otherChoice':'origin'],{...f,event:event.title,choice:choiceName(f,event.options[o.id]?.name||o.name)}):ui.unknownOrigin,aftermath:witnessed(f,event?.options[o?.id]?.aftermath)};
  }
  function origin(story,c,words,base,ui){
    const [,chain,variant]=String(story||'').split(':'),f=c.facts.find(f=>f.chain===chain);
    const lines=[f?fact(f,words,base,ui).line:ui.unknownOrigin];
    if(['watched','divided','tracked','joined'].includes(variant)){
      const others=c.facts.filter(x=>x.chain!==chain&&(variant==='joined'?x.helped:!x.helped));
      lines.push(...others.map(x=>fact(x,words,base,ui,true).line));
    }
    return lines;
  }
  function recalledFacts(story,c){
    const [,chain,variant]=String(story||'').split(':'),first=c.facts.find(f=>f.chain===chain);
    return [first,...(['watched','divided','tracked','joined'].includes(variant)?c.facts.filter(f=>f.chain!==chain&&(variant==='joined'?f.helped:!f.helped)):[])].filter(Boolean);
  }
  function priorChoices(story,c,words,base,ui){
    const facts=recalledFacts(story,c);
    return facts.length?facts.map(f=>{const event=words.events['root:'+f.chain],o=options(base,roots[f.chain])[f.choice];return event&&o?fmt(ui.recollection.fact,{...f,event:event.title,choice:choiceName(f,event.options[o.id]?.name||o.name)}):ui.unknownOrigin;}):[ui.unknownOrigin];
  }
  function recollection(story,c,words,base,ui){
    const facts=recalledFacts(story,c);
    if(!facts.length||facts[0].chain!==String(story||'').split(':')[1])return [ui.unknownOrigin];
    const {causes,reasons}=ui.recollection,variant=story.split(':')[2];
    const combined=['watched','divided','tracked','joined'].includes(variant);
    const fits=f=>causes?.[f.chain]?.[f.choice]&&f.helped===(f.choice===(f.chain==='school'?0:1));
    const helped=!['distance','closed','receipt','bargain'].includes(variant);
    // Keep the receipt for each witnessed choice. Do not infer an accomplice,
    // a particular order of events, or even a second event from a variant alone.
    if(typeof reasons?.[story]!=='string'||!facts.every(fits)||helped!==facts[0].helped||combined!==(facts.length>1))
      return facts.map(f=>fact(f,words,base,ui).aftermath||ui.unknownOrigin);
    const lines=facts.map((f,i)=>witnessed(f,i===0&&ui.recollection.leads?.[story]||causes[f.chain][f.choice]));
    const news=ui.recollection.schoolNews;
    const reason=variant==='divided'?fmt(reasons[story],{旧事:facts.length===2?news[facts[1].chain]:news.several}):reasons[story];
    return reason?[...lines,reason]:lines;
  }
  // Before r11 the combat flag did not cover every marked post in acts 2–3.
  // The journey consumed the order on entering the room in those runs too.
  function atPost(v){
    if(!v.combat)return false;
    if(v.combat.isElite)return true;
    return /-r(?:[6-9]|10)$/.test(v.rules)&&!!v.map?.some(n=>n.x===v.position?.x&&n.y===v.position?.y&&n.type===2);
  }
  function support(v,words,ui,history=[]){
    const c=v.continuity,active=atPost(v)&&c.activeDisruption;
    // Only this journey's encounters can spend a favour. More than one
    // promise before the same encounter still grants a single interception.
    const spent=[...history].reverse().find(e=>e.disrupted);
    if(!active&&!c.blockPreparation)return [spent?ui.supportSpent:ui.supportNone];
    const pending=c.outcome?ui.supportUnused:c.memory?ui.supportPending:ui.supportWithoutReport;
    const lines=[active?(c.activePreparation?ui.supportActive:ui.supportActiveEmpty):pending];
    const sources=c.echoes.filter(e=>e.support&&(!spent||e.floor>spent.floor));
    for(const e of sources)lines.push(fmt(ui.supportOrigin,{...e,event:words.events[e.key]?.title||ui.sourceUnknown}));
    if(!sources.length)lines.push(ui.sourceUnknown);
    if(sources.length>1&&!c.outcome)lines.push(ui.supportAlready);
    return lines;
  }
  function relationships(c,words,base,ui,potionRarity){
    const lines=[];
    for(const f of c.facts){const row=fact(f,words,base,ui);lines.push(row.line);if(row.aftermath)lines.push(row.aftermath);if(!c.echoes.some(e=>e.key.startsWith('echo:'+f.chain+':')))lines.push(ui.noReunion);}
    for(const e of c.echoes){const event=words.events[e.key];if(!event)continue;
      if(e.choice===3){lines.push(fmt(ui.skipReunion,{...e,event:event.title}),event.skipResult);continue;}
      const key=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():options(base,carriers[e.event])[e.choice]?.id,o=event.options[key];
      lines.push(fmt(ui.origin,{...e,event:event.title,choice:choiceName(e,o?.name||ui.sourceUnknown)}));if(o?.aftermath)lines.push(witnessed(e,o.aftermath));
    }
    return lines.filter(Boolean);
  }
  function relationshipMemories(c,words,base,ui,potionRarity){
    const lines=c.facts.map(f=>fact(f,words,base,ui).aftermath||ui.unknownOrigin);
    for(const e of c.echoes){const event=words.events[e.key];if(!event)continue;
      if(e.choice===3){lines.push(event.skipResult);continue;}
      const key=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():options(base,carriers[e.event])[e.choice]?.id;
      if(event.options[key]?.aftermath)lines.push(witnessed(e,event.options[key].aftermath));
    }
    return lines.filter(Boolean);
  }
  function reportSections(v,words,base,ui,potionRarity,cardType=()=> '',attribution=()=> ''){
    const c=v.continuity,ledger=ui.ledger;
    const progress=[fmt(c.outcome==='victory'?ledger.delivered:ledger.stopped,v),...(v.lastFight?[v.lastFight]:[]),...c.milestones.map(m=>words.ui.progress[m-1]).filter(Boolean)];
    const relationships=relationshipMemories(c,words,base,ui,potionRarity);
    if(c.outcome&&c.blockPreparation)relationships.push(ui.supportUnused);
    // A playable status/curse can be the only resolved card. In that case the
    // rule layer carries its prior memory; LastCard alone does not prove a new bias.
    const fights=c.history.map(e=>attribution(e)+fmt(ledger.fight,{...e,result:e.won?ledger.won:ledger.lost})+(e.lastCard&&['Attack','Skill','Power'].includes(cardType(e.lastCard))&&ledger.memory[e.memory]?ledger.memory[e.memory]:'')+(e.disrupted?(e.preparation?ledger.disrupted:ledger.emptyCover):''));
    return [{title:ledger.progress,lines:progress},{title:ledger.relationships,lines:relationships.length?relationships:[ledger.noRelationships]},{title:ledger.fights,lines:fights.length?fights:[ledger.noFights]}];
  }
  function history(e,words){
    const prior=e.preparation?fmt(words.ui.historyPrior,{type:words.types[e.preparation]||words.ui.sourceUnknown}):words.ui.historyNoPrior;
    const observed=window.KGameContinuity?.observedStyle?.(e);
    return [prior,...(!e.lastCard?[words.ui.historyNoNewPlay]:
      observed&&words.types[observed]?[fmt(words.ui.historyObserved,{type:words.types[observed]})]:[]),
      ...(e.disrupted?[e.preparation?words.ui.historyDisrupted:words.ui.historyEmptyCover]:[])];
  }
  return {fmt,useStation,stationAt,withLegacyRoute,origin,recollection,priorChoices,atPost,support,relationships,relationshipMemories,reportSections,history};
})();
