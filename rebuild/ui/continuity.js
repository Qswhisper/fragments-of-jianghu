/* r6 presentation reads only witnessed facts. It never changes the rule history. */
window.KGameContinuity = (() => {
  const arts=['assets/journey/chapters-20261030/chen-handoff.png','assets/journey/chapters-20261030/post-report.png','assets/journey/chapters-20261030/tianjin-verification.png','assets/journey/events-20261028/act4_rail_spikes.png','assets/journey/story-20261002/report-victory-v2.png'];
  const roots={family:'act1_child_in_embers',school:'act1_teahouse_poison',transport:'act2_overturned_caravan',informer:'act3_informer_confession'};
  function eventId(story){return story?.startsWith('echo:')?story.replaceAll(':','_'):roots[story?.split(':')[1]];}
  function event(words,base,story){
    const entry=words.events?.[story];if(!entry||!base)return base;
    return {...base,name:entry.title,body:entry.body,risk:null,
      options:base.options.map(o=>({...o,...entry.options[o.id],text:words.mechanics?.[base.id]?.[o.id]||o.text,risk:null})),
      results:Object.fromEntries(Object.entries(entry.options).map(([k,v])=>[k,v.result]))};
  }
  function passage(words,c,read){const id=c?.milestones.find(m=>!read.includes(m));if(!id)return null;return {...(id===1&&c.replay?words.replayHandoff:id===1&&c.retryAct?words.retryHandoff:words.passages[id-1]),id,art:arts[id===1&&c.retryAct&&!c.replay?1:id-1]};}
  function outcome(words,c){return words.outcomes[c.outcome==='victory'?'victory':c.milestones.includes(4)?'defeatVerified':c.milestones.includes(1)?'defeatCarrying':'defeatBeforeRetrieval'];}
  function aftermaths(words,c,base,potionRarity){
    const lines=[];
    for(const f of c.facts){const key='root:'+f.chain,e=words.events[key],native=base.events[({family:'THIS_OR_THAT',school:'BRAIN_LEECH',transport:'JUNGLE_MAZE_ADVENTURE',informer:'POTION_COURIER'})[f.chain]],option=native.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))[f.choice];
      if(e?.options[option?.id]?.aftermath)lines.push(e.options[option.id].aftermath);
      if(!c.echoes.some(x=>x.key.startsWith('echo:'+f.chain+':')))lines.push(words.ui.unmet);
    }
    for(const e of c.echoes){if(e.choice===3){lines.push(words.events[e.key].skipResult);continue;}const nativeKey=({30:'POTION_COURIER',39:'THIS_OR_THAT',27:'CRYSTAL_SPHERE',11:'SELF_HELP_BOOK',38:'THE_FUTURE_OF_POTIONS',37:'TEA_MASTER'})[e.event];const option=e.potion?'POTION_'+potionRarity(e.potion).toUpperCase():base.events[nativeKey]?.options.filter(o=>!/(?:^|_)LOCKED$/.test(o.id))[e.choice]?.id;const text=words.events[e.key]?.options[option]?.aftermath;if(text)lines.push(text);if(e.event===38&&e.support)lines.push(words.ui.supportDetail);}
    return lines;
  }
  const name=(words,generation)=>words.ui.successorNames[generation%words.ui.successorNames.length]+' · 第'+(generation+1)+'任';
  return {eventId,event,passage,outcome,aftermaths,name};
})();
