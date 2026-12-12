/* Presentation of witnessed continuity only. No writes, RNG or inferred future actors. */
window.KGameCausality = (() => {
  const roots={family:'THIS_OR_THAT',school:'BRAIN_LEECH',transport:'JUNGLE_MAZE_ADVENTURE',informer:'POTION_COURIER'};
  const carriers={30:'POTION_COURIER',39:'THIS_OR_THAT',27:'CRYSTAL_SPHERE',11:'SELF_HELP_BOOK',38:'THE_FUTURE_OF_POTIONS',37:'TEA_MASTER'};
  // A recorded act and run-wide floor reads as the station within that act, the way the map, the
  // ledger's header and the pursuit record count it; app.js hands in that reading (stationAt). Without it, the floor.
  let stationOf=(act,floor)=>floor;
  const fmt=(s,v={})=>String(s||'').replace(/\{([^{}]+)\}/g,(_,k)=>k==='站'||k==='floor'?(v.floor==null?'':Number.isInteger(v.act)?stationOf(v.act,v.floor):v.floor):v[k]??'');
  const useStation=fn=>{if(typeof fn==='function')stationOf=fn;};
  const options=(base,key)=>base.events?.[key]?.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))||[];
  function fact(f,words,base,ui,other=false){
    const event=words.events['root:'+f.chain],o=options(base,roots[f.chain])[f.choice];
    return {line:event&&o?fmt(ui[other?'otherChoice':'origin'],{...f,event:event.title,choice:event.options[o.id]?.name||o.name}):ui.unknownOrigin,aftermath:event?.options[o?.id]?.aftermath};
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
    return facts.length?facts.map(f=>{const event=words.events['root:'+f.chain],o=options(base,roots[f.chain])[f.choice];return event&&o?fmt(ui.recollection.fact,{...f,event:event.title,choice:event.options[o.id]?.name||o.name}):ui.unknownOrigin;}):[ui.unknownOrigin];
  }
  function recollection(story,c,words,base,ui){
    const facts=recalledFacts(story,c);
    if(!facts.length||facts[0].chain!==String(story||'').split(':')[1])return [ui.unknownOrigin];
    // The provisionally accepted two-paragraph passage belongs to these exact
    // witnessed choices. Other exposed branches must not acquire a caravan past.
    if(story==='echo:family:watched'&&facts.length===2&&facts[0].choice===1&&facts[0].helped&&facts[1].chain==='transport'&&facts[1].choice===0&&!facts[1].helped)return ui.recollection.familyWatched.slice();
    return facts.map(f=>fact(f,words,base,ui).aftermath||ui.unknownOrigin);
  }
  function support(v,words,ui){
    const c=v.continuity,active=!!v.combat?.isElite&&c.activeDisruption;
    const lines=[active?ui.supportActive:c.blockPreparation?ui.supportPending:c.history.some(e=>e.disrupted)?ui.supportSpent:ui.supportNone];
    if(active||c.blockPreparation){const e=[...c.echoes].reverse().find(e=>e.support);lines.push(e?fmt(ui.supportOrigin,{...e,event:words.events[e.key]?.title||ui.sourceUnknown}):ui.sourceUnknown);}
    return lines;
  }
  function relationships(c,words,base,ui,potionRarity){
    const lines=[];
    for(const f of c.facts){const row=fact(f,words,base,ui);lines.push(row.line);if(row.aftermath)lines.push(row.aftermath);if(!c.echoes.some(e=>e.key.startsWith('echo:'+f.chain+':')))lines.push(ui.noReunion);}
    for(const e of c.echoes){const event=words.events[e.key];if(!event)continue;
      if(e.choice===3){lines.push(fmt(ui.skipReunion,{...e,event:event.title}),event.skipResult);continue;}
      const key=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():options(base,carriers[e.event])[e.choice]?.id,o=event.options[key];
      lines.push(fmt(ui.origin,{...e,event:event.title,choice:o?.name||ui.sourceUnknown}));if(o?.aftermath)lines.push(o.aftermath);
    }
    return lines.filter(Boolean);
  }
  function relationshipMemories(c,words,base,ui,potionRarity){
    const lines=c.facts.map(f=>fact(f,words,base,ui).aftermath||ui.unknownOrigin);
    for(const e of c.echoes){const event=words.events[e.key];if(!event)continue;
      if(e.choice===3){lines.push(event.skipResult);continue;}
      const key=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():options(base,carriers[e.event])[e.choice]?.id;
      if(event.options[key]?.aftermath)lines.push(event.options[key].aftermath);
    }
    return lines.filter(Boolean);
  }
  function reportSections(v,words,base,ui,potionRarity,cardType=()=> ''){
    const c=v.continuity,ledger=ui.ledger;
    const progress=[fmt(c.outcome==='victory'?ledger.delivered:ledger.stopped,v),...c.milestones.map(m=>words.ui.progress[m-1]).filter(Boolean)];
    const relationships=relationshipMemories(c,words,base,ui,potionRarity);
    // A playable status/curse can be the only resolved card. In that case the
    // rule layer carries its prior memory; LastCard alone does not prove a new bias.
    const fights=c.history.map(e=>fmt(ledger.fight,{...e,result:e.won?ledger.won:ledger.lost})+(e.lastCard&&['Attack','Skill','Power'].includes(cardType(e.lastCard))&&ledger.memory[e.memory]?ledger.memory[e.memory]:'')+(e.disrupted?ledger.disrupted:''));
    return [{title:ledger.progress,lines:progress},{title:ledger.relationships,lines:relationships.length?relationships:[ledger.noRelationships]},{title:ledger.fights,lines:fights.length?fights:[ledger.noFights]}];
  }
  function history(e,words){return [e.preparation?fmt(words.ui.historyPrior,{type:words.types[e.preparation]||words.ui.sourceUnknown}):words.ui.historyNoPrior,e.lastCard?fmt(words.ui.historyObserved,{type:words.types[e.memory]||words.ui.sourceUnknown}):words.ui.historyNoNewPlay,...(e.disrupted?[words.ui.historyDisrupted]:[])];}
  return {fmt,useStation,origin,recollection,priorChoices,support,relationships,relationshipMemories,reportSections,history};
})();
