/* r6 presentation reads only witnessed facts. It never changes the rule history. */
window.KGameContinuity = (() => {
  const arts=['assets/journey/scene-style-20261110/chen-handoff.png','assets/journey/chapters-film-20261214/post.webp','assets/journey/chapters-film-20261214/tianjin.webp','assets/journey/events-20261028/act4_rail_spikes.png','assets/journey/story-20261002/report-victory-v2.png'];
  const roots={family:'act1_child_in_embers',school:'act1_teahouse_poison',transport:'act2_overturned_caravan',informer:'act3_informer_confession'};
  function eventId(story){return story?.startsWith('echo:')?story.replaceAll(':','_'):roots[story?.split(':')[1]];}
  function event(words,base,story,facts){
    const entry=words.events?.[story];if(!entry||!base)return base;
    // The teacher only names a deed witnessed on this journey. An absent or
    // unfamiliar fact keeps the ordinary wording, including in old saves.
    const report=entry.reports&&facts?.find(f=>f.helped===false&&f.choice===0&&Object.hasOwn(entry.reports,f.chain));
    const body=report?entry.body.replace(entry.reportFallback,entry.reports[report.chain]):entry.body;
    return {...base,name:entry.title,body,risk:null,
      options:base.options.map(o=>({...o,...entry.options[o.id],text:story.startsWith('echo:')&&base.id==='THIS_OR_THAT'&&o.id==='PLAIN'?'粗木匣有毒针，内藏一笔铜钱。':words.mechanics?.[base.id]?.[o.id]||o.text,risk:null})),
      results:Object.fromEntries(Object.entries(entry.options).map(([k,v])=>[k,v.result]))};
  }
  // Staged handoff and delivery only. A blank line turns the page, a single newline starts a paragraph.
  function passagePages(body){return body.split(/\n{2,}/).filter(Boolean);}
  // The escort is the promise. Only delivery confirms receipt. Taking the
  // bottle and meeting the bookseller again are both independent choices.
  function deliveryBody(page,c,pursuit=''){
    const pages=passagePages(page.body);
    if(page.testimony&&c.facts?.some(f=>f.chain==='informer'&&f.helped&&f.choice===1))
      pages.splice(1,0,page.testimony);
    if(pursuit)pages.splice(-1,0,pursuit);
    return pages.join('\n\n');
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
  function shopGreeting({act,position,map},visits){
    if(act!==1||!position||!map)return false;
    const marked=p=>map.some(n=>n.type===4&&n.x===p.x&&n.y===p.y);
    return marked(position)&&!visits.some(p=>p.act===act&&p.y<position.y&&marked(p));
  }
  function observedStyle(e){
    const styles=['Attack','Skill','Power'];
    return e?.lastCard&&styles.includes(e.memory)&&styles.includes(describe('cards',e.lastCard)?.type)?e.memory:'';
  }
  // Stop at the last drop to zero that was not reversed. Later
  // contacts may still be logged for thorns even with the player down.
  function finishLine(x,foe,card){
    const steps=x.steps,turn='第 '+x.turn+' 回合　';
    const hero=s=>s.changes.find(c=>!c.foe);
    const index=steps.findLastIndex(s=>hero(s)?.before.hp>0&&hero(s).after.hp===0);
    if(index<0||x.combatHp!==0)return {};
    const hit=steps[index],last=hero(hit);
    if(hit.kind==='player-poison')return {summary:turn+'毒发倒地。',detail:turn+'毒发　气血 '+last.before.hp+' → 0'};
    if(hit.kind!=='enemy-contact'||!hit.subject||!last.loss)return {};
    const attacker=hit.subject,same=e=>e&&e.id===attacker.id&&e.slot===attacker.slot&&e.member===attacker.member;
    const side=e=>({left:'左侧',right:'右侧'})[e.side]||'';
    const end=steps.slice(0,index).findLastIndex(s=>s.kind==='endTurn');
    if(end<0)return {};
    const exchanges=steps.slice(end+1,index+1);
    const contacts=exchanges.filter(s=>s.kind==='enemy-contact'&&same(s.subject));
    const strikes=contacts.map(hero),name=foe(attacker);
    const lethal=exchanges.find(s=>s.kind==='enemy-poison'&&s.subject&&!same(s.subject)&&
      s.changes.some(c=>c.foe&&c.before.hp>0&&c.after.hp===0&&c.foe.slot===s.subject.slot));
    const combo=strikes.length>1&&strikes.every((v,i)=>v&&!v.potion&&!v.tail&&
      (v.after.hp<v.before.hp||v.before.block>v.after.block)&&(!i||strikes[i-1].after.hp===v.before.hp));
    const block=combo&&strikes[0].before.hp===strikes[0].after.hp&&strikes[0].after.block===0&&
      strikes.slice(1).every(v=>v.before.hp>v.after.hp);
    const move=end>=0&&steps[end].subject?.find(m=>same(m.foe));
    const guard=end>0&&steps[end-1],g=guard&&hero(guard);
    const simple=block&&guard?.kind==='card'&&g&&g.before.block===0&&g.after.block===strikes[0].before.block&&
      steps.slice(end+1,steps.indexOf(contacts[0])).every(s=>!hero(s));
    const guardName=simple?card(guard.subject.card.id)+(guard.subject.card.upgraded?'⁺':''):'';
    const chain=combo?strikes:[last],hp=[chain[0].before.hp,...chain.filter(v=>v.after.hp!==v.before.hp).map(v=>v.after.hp)];
    const fallen=lethal?side(lethal.subject)+foe(lethal.subject)+'毒发倒地。':'';
    const count=chain.length;
    const action=count>1?name+'连攻 '+count+' 次':side(attacker)+name+'出手';
    const first=block?'，首击被挡':'';
    const detail=turn+fallen+action+(move&&count>1&&move.hits===count&&move.damage===move.perHit*count?'，来招 '+move.perHit+' × '+count:'')+'。\n'+
      (block?(guardName?'「'+guardName+'」挡下第一击。':'首击被挡。')+'余下'+(count===2?'一击':count===3?'两击':'各击')+'　':'')+'气血 '+hp.join(' → ');
    const summary=turn+fallen+(count===1?'最后一击来自'+side(attacker)+name+'。':action+first+'，第 '+count+' 击耗尽气血。');
    return {summary,detail};
  }
  // A status or curse may end a fight. Stop at a change of style.
  function reportSource(c){
    if(!c.memory)return;
    for(let i=c.history.length-1;i>=0;i--){
      const e=c.history[i];
      if(e.memory!==c.memory)return;
      if(observedStyle(e))return e;
      if(e.preparation!==c.memory)return;
    }
  }
  // A book or a poisoned blade changes an existing card. Name the change
  // only when both the rule effect and its actual amount are available.
  function studyLines(card){
    const name=describe('cards',card.id)?.name,skill=describe('enchantments',card.enchantment);
    if(!name||!skill?.name||!skill.text)return null;
    if(skill.text.includes('{amount}')&&!(card.enchantAmount>0))return null;
    return ['「'+name+(card.upgraded?'⁺」（已精进）':'」')+'添了「'+skill.name+'」。',
      skill.text.replaceAll('{amount}',String(card.enchantAmount))];
  }
  // Only these decisions preserve the cards themselves. In particular never
  // pair a genuine removal and a gain by their relative deck positions.
  function eventCardLines(origin,deck){
    if(!origin?.before||origin.story||!origin.option)return null;
    const old=origin.before.deck;
    const {key,option}=origin;
    const learned=key==='AROMA_OF_CHAOS'&&option==='MAINTAIN_CONTROL'||
      key==='TABLET_OF_TRUTH'&&option==='DECIPHER_1'||key==='ENDLESS_CONVEYOR'&&option==='OBSERVE_CHEF';
    const refinement=learned||key==='DOORS_OF_LIGHT_AND_DARK'&&option==='LIGHT'||
      key==='REFLECTIONS'&&option==='TOUCH_A_MIRROR';
    const study=key==='SYMBIOTE'&&option==='APPROACH'||key==='SELF_HELP_BOOK'&&option.startsWith('READ_');
    if((!refinement&&!study)||old.length!==deck.length)return null;
    const changes=new Map();
    for(let i=0;i<deck.length;i++){
      const a=old[i],b=deck[i];
      if(a.id!==b.id)return null;
      // Older saves may only have the card ID and key. Suppress an
      // unprovable change, including the generic removal/gain fallback.
      if(typeof a.upgraded!=='boolean'||typeof b.upgraded!=='boolean')return [];
      if(study){
        if(a.upgraded!==b.upgraded)return null;
        if(a.enchantment===b.enchantment&&a.enchantAmount===b.enchantAmount)continue;
        if(changes.size||a.enchantment!=='None')return null;
        changes.set(i,b);
      }else if(a.upgraded!==b.upgraded){
        const id=b.id+':'+b.upgraded;
        const group=changes.get(id)||{card:b,count:0};
        group.count++;
        changes.set(id,group);
      }
    }
    if(study)return changes.size?studyLines(changes.values().next().value):null;
    if(!changes.size)return ['牌组中的招式没有变化。'];
    const lines=[];
    for(const {card,count} of changes.values()){
      const name=describe('cards',card.id)?.name;
      if(!name)return null;
      const label=learned&&card.upgraded?'精进　'+name+' → '+name+'⁺':(card.upgraded?'精进':'降级')+'「'+name+'」';
      lines.push(label+(count>1?' × '+count:''));
    }
    return lines;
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
    if(r.kind==='study'){
      const lines=studyLines({id:r.item,upgraded:r.upgraded,enchantment:r.enchantment,enchantAmount:r.amount});
      if(lines)return lines.join('');
    }
    const card=describe('cards',r.item),skill=describe('enchantments',r.enchantment);
    if(!card?.name)return '';
    const name='「'+card.name+(r.upgraded?'⁺':'')+'」'+(r.upgraded?'（已精进）':'');
    const extra=skill?.name?'修习「'+skill.name+'」'+(r.amount>1?' '+r.amount:''):'';
    if(r.kind==='study')return name+(extra||'已修习')+'。';
    return '收下'+name+(r.taken>1?' × '+r.taken:'')+(extra?'，'+extra:'')+'。';
  }
  // A dated line, a person's recollection and a settlement are distinct
  // readings of one decision. Never infer a purchase from an offer.
  const beginnings={
    family:[
      ['穿火取匣','火巷','拿走断梁下的钱匣，没带小满出巷。','小满抱着葛木匠的腿不肯走。火烧到门口时，只取走了梁下的钱匣。'],
      ['救人出巷','火巷','撬起断梁救出葛木匠，背着小满翻过矮墙。','“小满，跟叔叔走。爹一会儿就来。”\n撬起断梁，葛木匠脱了身。小满是背出火巷的。']
    ],
    school:[
      ['切磋换招','暗渠边','在芦苇荡的暗渠边，跟邓教头过了几招。','邓教头裹好伤，问道：“小兄弟，有空陪我过两招吗？”\n两人就在暗渠边拆起招来。'],
      ['硬夺秘卷','暗渠边','在暗渠边抢走了邓教头的秘卷。','邓教头肯教本门的功夫，唯独不肯给那卷旁门秘要。抢到手时，身上也挂了彩。']
    ],
    transport:[
      ['孤身强夺','山道','趁驮队受困，冒着箭雨劈开了骆把头的银箱。','牲口还陷在泥沟里。趁着伙计们躲箭，劈开了骆把头的银箱。'],
      ['搭手分银','山道','替驮队挡箭，骆把头的伙计趁机把牲口拉出泥沟。','“能帮我们挡一阵箭吗？”\n替驮队挡住了巡防营的箭，伙计们这才把牲口拉了上来。']
    ],
    informer:[
      ['答应交人','废砖窑','让开了窑口。眼线把余九带走了。','“拉我一把成吗？”\n让开窑口后，眼线捆走了余九。那辆药车上烙着个货栈的记号。'],
      ['护送撤离','废砖窑','护着余九翻过砖窑后墙。他说有份口供要送到南边。','“拉我一把成吗？”\n护着余九翻过后墙。他这才说，有份口供要送到南边。']
    ]
  };
  const meetings={
    shelter:['客栈后巷','葛木匠拉着药车来接应，说小满好着呢。','查看车上的樟脑毒烟。','葛木匠打开了药车的暗格。','谢过葛木匠，没拿车上的药。'],
    watched:['葛家院墙','葛家门口有暗探，葛木匠从墙洞里递出了两只匣子。','开粗木匣时，手被毒针扎伤了。','撬开雕花匣，扭伤了手腕。','没动匣子，趁暗探还没发现便走了。'],
    distance:['塌了的货栈','在货栈遇见葛木匠。他还记得火巷里那个钱匣。','付了工钱，葛木匠叫人撬起断梁。','立了欠条，葛木匠叫人搬开断梁。','没雇葛木匠，独自离开了货栈。'],
    fellowship:['祠堂','邓教头托同门捎来一本拳经。上回没讲透的几招，他都添了批注。'],
    divided:['义庄','在义庄遇到了邓教头的同门。','交出一瓶药，跟老教习学了拆招。',null,'没拿药换招，离开了义庄。'],
    closed:['山道凉亭','卖茶的跟邓教头相熟，早听说了抢秘卷的事。','付钱喝了虎骨茶。','买了碗烈药茶。','没喝茶，继续上山。','讨了碗冷茶，里面下了蒙汗药。'],
    crossing:['浅沟','驮队在浅沟边分账。骆把头叫伙计留下两只匣子，报答挡箭之情。','开粗木匣时中了毒针。','撬开雕花匣，机簧震麻了手指。','两只匣子都留给了驮队。'],
    joined:['山坳','山坳里，骆把头和另一队人截下了一辆官车。','查看驮队留下的樟脑毒烟。','撬开了官车的暗格。','没拿车上的东西，跟骆把头道了别。'],
    bargain:['塌了的货栈','在货栈碰上骆把头。他还记着银箱那笔账。','付了脚夫的工钱，掀开油布找货。','给骆把头立了欠条，脚夫掀开了油布。','没谈拢，离开了货栈。'],
    allies:['城南书铺','城南书铺的掌柜替余九道了声谢，说口供已经递出去了。'],
    tracked:['货棚','官兵刚搜过货棚，接应人从木板下找出两只匣子。','开粗木匣时，手被毒针扎伤了。','拧断雕花匣上的机簧，震麻了手腕。','没动匣子，赶在官兵折返前离开了货棚。'],
    receipt:['旧货栈','旧货栈门上，烙着和窑口那辆药车一样的记号。','付了工钱，请脚夫掀开地窖上的油布。','立了欠据，脚夫叫人掀开地窖上的油布。','没雇脚夫便离开了。']
  };
  function memory(entry){
    const root=entry.chain,choice=entry.choice;
    let note=receiptText(entry).replace(/抽(\d+)张牌/g,'抽 $1 张牌');
    if(root){
      const record=beginnings[root]?.[choice];
      if(!record)return null;
      const [mark,place,day,story]=record;
      if(root==='informer'&&entry.receipt?.kind==='potion'&&entry.receipt.taken)note=note.replace(/^收下「/,'收下'+(choice?'余九':'眼线')+'的「');
      return {mark,place,day,story,note};
    }
    const variant=entry.key?.split(':')[2],m=meetings[variant];
    if(!m)return null;
    const [place,day]=m,book=variant==='allies'||variant==='fellowship';
    let deed=choice===3?m[4]:variant==='divided'?m[2]:choice===2?m[5]:m[2+choice];
    if(book)deed=choice===3?'还了拳经便走了。':['读了拳经封底的批注。','研读拳经内页。','研读拳经总纲。'][choice];
    if(!deed)return null;
    const cover=entry.support?'已托人截报。':'';
    const story=variant==='allies'?'掌柜捎了句话，余九的口供已经递出去了。说完，从柜台底下取出一本手抄拳经。':
      variant==='receipt'?'门上也烙着那个记号。脚夫说找货另算工钱。':day;
    const detail=book&&choice!==3?['读封底','研读内页','研读总纲'][choice]+'　':'';
    return {place,day,story:story+(detail?'':deed)+cover,deed:deed+cover,note,study:detail};
  }
  function agreement(entry){
    if(!entry||entry.choice===3)return '';
    const key=entry.key||'root:'+entry.chain,a=entry.choice;
    // Even when someone promised medicine, the player may have declined it.
    const lines={
      'echo:family:shelter':a===0?'葛木匠给你看了车上的樟脑毒烟。':'葛木匠帮你打开了药车的暗格。',
      'echo:transport:joined':a===0?'骆把头拿出三瓶樟脑毒烟供你挑选。':'骆把头帮你撬开了官车的暗格。',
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
  return {eventId,event,passage,passagePages,deliveryBody,outcome,aftermaths,chief,name,carryField,currentHistory,transfers,useReceipts,shopGreeting,observedStyle,finishLine,reportSource,receiptText,memory,eventCardLines,agreement,witnessed,choiceName};
})();
