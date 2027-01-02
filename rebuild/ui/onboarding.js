/* Presentation-only guidance over witnessed C# results. Never submits an action. */
(() => {
  'use strict';
  // r8 or later, as rules-version.js reads it.
  const lessons=[
    {id:'intent',title:'看清来招',text:'对手头顶的印记是下一招。「攻」「枪」下的 3×2 是每次 3 点、连续两次。点对手可细看。已选牌或正在瞄药时，按住对手也能看。'},
    {id:'cost',title:'出招与体力',text:'按住手牌细看费用和修习。牌面左上角标体力，另有余势花费时，两样都要够。要选对手，拖牌到他身上，或点牌后点他。自身招式向上拖出，或连点同一张牌两次。'},
    {id:'block',title:'架势挡伤',text:'防御招式增加架势，用来抵挡本回合来招。对手行动后，以实际架势与气血变化为准。'},
    {id:'turn',title:'结束回合',text:'安排妥当即可结束回合，无须用尽体力。对手行动后，你会恢复体力并抽牌。'},
    {id:'shuffle',title:'牌堆循环',text:'需要抽牌而抽牌堆不足时，弃牌会洗回抽牌堆，再供抽取。'},
    {id:'reward',title:'收下新招',text:'新招收入牌组，后续交锋有机会抽到。选牌页显示「本次不收」时，也可以放弃。'},
    {id:'stars',title:'余势与主招',text:'余势与体力分开计算；牌上的余势费用须用余势支付。点左下角余势区域，可查看余势与主招。',character:'regent'},
    {id:'prepared',title:'招路先后',text:'招路栏按先后顺序排列，平时与激发各有作用。点招路栏，可查看当前招路的具体效果。',character:'defect'}
  ];
  const byId=new Map(lessons.map(l=>[l.id,l]));
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  window.KGameOnboarding=hooks=>{
    const key=hooks.saveKey+'-onboarding';
    let enabled=!!hooks.enabledByDefault,seen=new Set(),hasPreference=false;
    try{const saved=JSON.parse(localStorage.getItem(key)||'null');if([1,2].includes(saved?.schema)&&typeof saved.enabled==='boolean'&&Array.isArray(saved.seen)){hasPreference=true;enabled=saved.enabled;seen=new Set(saved.seen.filter(id=>byId.has(id)));}}catch{}
    const layer=node('div','onboarding-layer');layer.id='onboarding-layer';layer.hidden=true;
    const focus=node('div','onboarding-focus');focus.setAttribute('aria-hidden','true');
    const panel=node('aside','onboarding-coach');panel.setAttribute('aria-label','行路提示');
    // 「收起」 hides only the cue on screen; turning all cues off stays in 行路手册.
    const heading=node('div','onboarding-heading'),title=node('h2'),close=node('button','onboarding-close','收起');close.type='button';close.title='收起这条提示';close.setAttribute('aria-label','收起这条提示');
    const body=node('p'),visual=node('div','onboarding-visual');body.setAttribute('aria-live','polite');heading.append(title,close);panel.append(heading,visual,body);layer.append(focus,panel);hooks.shell.append(layer);
    const detail=node('button','onboarding-detail','图示');detail.type='button';
    detail.setAttribute('aria-expanded','false');heading.insertBefore(detail,close);
    let expanded=false;
    detail.onclick=()=>{expanded=!expanded;geometry='';position();};
    let model=null,runId='',combatKey='',played=0,active=null,feedback=null,geometry='',emptyDraw=false,preparedExplained=false;
    const persist=()=>{try{localStorage.setItem(key,JSON.stringify({schema:2,enabled,seen:[...seen]}));hasPreference=true;}catch{hooks.storageError?.();}};
    const remember=(...ids)=>{let changed=false;for(const id of ids)if(!seen.has(id)){seen.add(id);changed=true;}if(changed)persist();};
    const clear=()=>{active=null;delete panel.dataset.cue;layer.hidden=true;geometry='';};
    const eligible=()=>enabled&&!!window.KGameRules?.modern(model?.rules);
    function choose(){
      const state=hooks.getState(),c=model.combat;
      if(model.phase!=='Combat'||state?.scene!=='combat'||c?.selection)return null;
      if(feedback)return 'result';
      const selected=c.hand[hooks.selected?.()??-1];
      if(model.character==='regent'&&!seen.has('stars')&&selected&&(selected.starCost>0||selected.starX))return 'stars';
      if(!seen.has('cost'))return 'cost';
      if(model.character==='defect'&&!seen.has('prepared')&&seen.has('turn')&&c.prepared?.queue?.length)return 'prepared';
      const incoming=c.enemies.some(e=>e.hp>0&&e.intent.type!=='Unknown'&&e.intent.attacks),canBlock=c.hand.some((card,i)=>model.actions.includes(i)&&card.block>0);
      if(!seen.has('block')&&incoming&&canBlock&&played>0)return 'block';
      if(!seen.has('turn')&&played>0)return 'turn';
      if(model.character==='regent'&&!seen.has('stars')&&c.hand.some(card=>card.starCost>0||card.starX))return 'stars';
      if(!seen.has('shuffle')&&emptyDraw)return 'shuffle';
      return null;
    }
    const knownIntent=e=>e?.hp>0&&e.intent?.type&&e.intent.type!=='Unknown';
    function inspected(index){
      if(!eligible()||model?.phase!=='Combat')return;
      const foes=model.combat.enemies;
      if(index===undefined?foes.some(knownIntent):knownIntent(foes[index]))remember('intent');
    }
    function words(id){
      if(id==='result')return feedback;
      if(id==='cost'||id==='stars'){
        const {index,card,selected}=leadCard(id);
        const hint=seen.has('intent')?'':!model.combat.enemies.some(knownIntent)?'对手来招未明。':
          selected?'按住对手可看招。':'对手头顶是来招。点对手细看。';
        const costs=hooks.costs(card).join('、');
        const why=card&&!model.actions.includes(index)?hooks.reason(card):'';
        const tip=why||(!selected?'按住手牌细看。':card.target==='AnyEnemy'?'拖向对手，松手出招。':'向上拖出，松手使招。');
        return {title:id==='stars'?'余势与体力':hint?'先看招':selected?'使出这一招':'拖牌出招',
          text:hint+(costs?'这式需 '+costs+'。':'')+tip};
      }
      // 看清来招 is taught here, where it is first needed; no extra step.
      if(id==='block')return {title:'看清来招',text:'看对手头上的印记。架势不够时，没挡住的伤害会扣气血。'};
      if(id==='turn')return {title:'出手完毕，结束回合',text:'点右下角结束回合，无须用尽体力。'};
      const short={shuffle:'抽牌不足时，弃牌会洗回再抽。',stars:'先看余势费用，再拖牌出招。',prepared:'先入招路的招式，会先被激发。'};return {...byId.get(id),text:short[id]||byId.get(id)?.text};
    }
    const icons={enemy:'<path d="M12 4l8 7-8 17-8-17z"/><path d="M8 12h8M12 8v10"/>',shield:'<path d="M4 5l8-3 8 3v9c0 6-8 12-8 12S4 20 4 14z"/><path d="M8 13l3 3 6-7"/>',pile:'<path d="M5 2h16v22H5zM2 7v20h16"/>',turn:'<path d="M5 8a10 10 0 111 16M5 2v7h7"/>',star:'<path d="M12 1l3 8 8 1-6 6 2 9-7-5-7 5 2-9-6-6 8-1z"/>',up:'<path d="M13 27V5M5 13l8-8 8 8"/>'};
    function badge(kind,label,value){const b=node('div','lesson-badge '+kind),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 26 30');svg.setAttribute('aria-hidden','true');svg.innerHTML=icons[kind]||icons.pile;b.append(svg,node('strong',null,String(value)),node('small',null,label));return b;}
    // The card the first lesson points at: the selected one, else the first playable attack.
    function leadCard(lesson){
      const c=model?.combat,hand=c?.hand||model?.deck||[],chosen=hooks.selected?.()??-1,playable=i=>!c||model.actions.includes(i);
      const star=card=>card.starCost>0||card.starX;
      if(c&&hand[chosen]&&(lesson!=='stars'||star(hand[chosen])))return {index:chosen,card:hand[chosen],selected:true};
      if(lesson==='stars'){
        const index=hand.findIndex(star);
        if(index>=0)return {index,card:hand[index],selected:false};
      }
      let index=hand.findIndex((x,i)=>x.target==='AnyEnemy'&&playable(i));if(index<0)index=hand.findIndex((x,i)=>playable(i));
      return {index:Math.max(0,index),card:hand[Math.max(0,index)],selected:false};
    }
    // The first opponent about to attack, with the mark and value its seal shows (攻 8, 枪 6, 3×2).
    function incoming(){
      const foe=(model?.phase==='Combat'&&hooks.getState()?.combat?.enemies||[]).find(e=>knownIntent(model.combat.enemies[e.refIndex])&&e.intent==='attack'&&e.intentValue);
      return foe?(G.render.woodcut.enemyIntent(foe).mark||'攻')+' '+foe.intentValue:null;
    }
    function figure(id){
      const f=node('div','lesson-figure lesson-'+id),c=model?.combat,hand=c?.hand||model?.deck||[];
      const card=id==='block'?hand.find(x=>x.block>0):leadCard(id).card;
      const arrow=()=>node('span','lesson-arrow','→');
      const sample=()=>{const wrap=node('div','lesson-sample');if(card)hooks.card(card,wrap);else wrap.append(badge('pile','招式','1'));return wrap;};
      const payment=()=>{
        const cost=node('div','lesson-payment'),parts=hooks.costs(card);
        for(const part of parts)cost.append(node('strong',null,part));
        cost.append(node('small',null,c?'现有 '+c.energy+' 体力'+(parts.length>1?'\n'+c.stars+' 余势':''):'示例牌费'));
        return cost;
      };
      // The first lesson shows card → opponent. The opponent's own number stays on its seal,
      // where the block step points; it is not drawn as the card's result.
      if(id==='cost')f.append(sample(),arrow(),card?.target==='AnyEnemy'?badge('enemy','拖过去','对手'):badge('up','向上拖出','↑'),payment());
      else if(id==='block')f.append(badge('enemy','对手下一招',incoming()||'例：攻 6'),arrow(),sample(),badge('shield','立起架势','+'+(card?.block||5)));
      else if(id==='stars')f.append(sample(),arrow(),badge('star','现有余势',c?.stars??'余势'),payment());
      else if(id==='result'){for(const [label,value] of feedback?.cells||[]){const b=node('div','lesson-change');b.append(node('small',null,label),node('strong',null,value));f.append(b);}}
      else if(id==='turn'){const hit=incoming();f.append(hit?badge('enemy','对手出招',hit):badge('turn','对手行动','结束'),arrow(),badge('pile','恢复体力 · 抽牌','新回合'));}
      else if(id==='shuffle'){f.append(badge('pile','弃牌堆',c?.discard?.length??'弃牌'),arrow(),badge('pile','洗回抽牌堆','抽取'));}
      else if(id==='prepared'){const q=c?.prepared?.queue||[];for(let i=0;i<Math.max(2,Math.min(3,q.length));i++){if(i)f.append(arrow());const b=node('div','lesson-queue');b.append(node('strong',null,String(i+1)),node('small',null,i===0?'先激发':i===1?'随后':'再后'));f.append(b);}}
      else if(id==='reward'){f.append(badge('pile','临阵所得','新招'),arrow(),badge('pile','收入牌组','以后抽到'));}
      else f.append(badge('enemy','下一步攻击','例：攻 6'),arrow(),badge('shield','提前应对','挡伤'));
      return f;
    }
    // Every focus box comes from the live combat layout (1280×720 canvas units), phone layout included.
    function target(id){
      if(model.phase!=='Combat')return null;
      const state=hooks.getState(),layout=G.scenes.combat.debugGetLayout(),mobile=!!window.KGAME_MOBILE,P=G.render.realisticCombat;
      if(id==='turn')return layout.endTurn;
      if(id==='shuffle')return layout.drawPile;
      if(id==='block'){
        // The seal over the first attacking opponent: what the block answers.
        const foe=G.scenes.combat.getEnemyLayoutBoxes(state).find(b=>b.enemy.hp>0&&b.enemy.intent==='attack');if(!foe)return null;
        const a=mobile?G.render.mobileCombat.intentAnchor(foe):{x:foe.x+foe.width/2,y:foe.y+10},r=P.intentRadius(mobile,foe.referenceSlots>3||!!foe.enemy.refSide)+6;
        const frame={x:a.x-r,y:Math.max(4,a.y-r),width:r*2,height:r*2};
        if(foe.enemy.intentSecondary){
          // Match the second seal on the HUD. The caption below needs an open bottom edge.
          const r2=P.secondaryRadius(mobile,foe.referenceSlots>3||!!foe.enemy.refSide);
          const sx=a.x+r-6+r2*.45,sy=a.y+(r-6)*.52;
          const left=mobile&&sy-r2<82&&(sx+r2>534&&sx-r2<746||sx+r2>1186);
          const extra=Math.ceil(r2*1.45);
          if(left)frame.x-=extra;
          frame.width+=extra;frame.pair=true;
        }
        return frame;
      }
      if(id==='stars'){
        // 余势: label and seal of the ledger row under the hero's health bar. presentation.js resourceLedger
        // draws it 16 units below the bar's top, seal radius 19 at x+55; the phone layout scales the same row.
        const base=P.playerHealthBox,bar=mobile?G.render.mobileCombat.playerHealthBox(layout):base,k=bar.width/base.width;
        return {x:bar.x-6*k,y:bar.y+10*k,width:86*k,height:46*k};
      }
      if(id==='prepared')return queueBox();
      if(id==='cost'){
        // Before a card is picked, frame the card to play. Once picked, the stage itself rims the legal targets.
        const lead=leadCard();if(lead.selected)return null;
        // The next card in the fan is painted above this one. Only frame
        // the part owned by this card, without redirecting any pointer.
        const boxes=G.scenes.combat.getHandLayoutBoxes(state);
        const i=boxes.findIndex(b=>b.index===lead.index);if(i<0)return null;
        const b=boxes[i],pad=5,left=Math.max(0,b.hitX,b.x)+pad,top=Math.max(0,b.hitY,b.y)+pad;
        const bottom=Math.min(720,b.hitY+b.hitHeight,b.y+b.height)-pad;
        let right=Math.min(1280,b.hitX+b.hitWidth,b.x+b.width)-pad;
        for(const upper of boxes.slice(i+1)){
          if(upper.hitY<bottom&&upper.hitY+upper.hitHeight>top)right=Math.min(right,upper.hitX-pad);
        }
        return right>left&&bottom>top?{x:left,y:top,width:right-left,height:bottom-top}:null;
      }
      return null;
    }
    // The defect's 招路 bar (a DOM group below the medicine belt), in canvas units; null when it is not shown.
    function queueBox(){
      const bar=document.querySelector('#prepared-actions');if(!bar||bar.hidden)return null;
      const r=bar.getBoundingClientRect(),c=hooks.canvas.getBoundingClientRect();
      return r.height?{x:(r.x-c.x)*1280/c.width,y:(r.y-c.y)*720/c.height,width:r.width*1280/c.width,height:r.height*720/c.height}:null;
    }
    // The coach stands in the open band between the two fighters, under the round plaque, clear of
    // both figures and the hand, and it scales with the canvas like the HUD (phones use the larger phone units).
    function coachBox(state){
      const mobile=!!window.KGAME_MOBILE,want=mobile?388:376,min=mobile?330:320;
      const hero=G.render.realisticCombat.playerFrame({x:0,y:0},state),foes=G.scenes.combat.getEnemyLayoutBoxes(state).filter(b=>b.enemy.hp>0);
      const from=hero.x+hero.width*.8-(mobile?2:14),to=foes.length?Math.min(...foes.map(b=>(b.baseX??b.x)+b.width*.14)):1180;
      const width=Math.max(min,Math.min(want,to-from-8)),x=Math.max(Math.min(from,1272-width),Math.min(from+(to-from-width)/2,to-width));
      // Reserve the first opponent's full silhouette, not just its centre.
      const edge=Math.min(1256,...foes.filter(b=>b.enemy.refSide!=='left').map(b=>(b.baseX??b.x)-12));
      return {x,y:mobile?88:92,width,unit:mobile?23:16,edge,pincer:!!state.referencePincer};
    }
    function position(){
      const c=hooks.canvas.getBoundingClientRect(),s=hooks.shell.getBoundingClientRect(),k=c.width/1280,box=coachBox(hooks.getState());
      // Grow the type at small sizes. When space is tight collapse the diagram by default.
      const font=Math.max(window.KGAME_MOBILE?12.5:13,box.unit*k),grow=font/(box.unit*k),width=Math.min(c.width-16,box.width*k*grow);
      // Touch screens always take the compact parts: they use the larger phone units, and on a canvas taller
      // than 500 (MuMu's large layout, tablets) the full-size figure no longer fit and the 体力 column stood one glyph a line.
      let left=Math.max(8,Math.min(c.width-8-width,(box.x+box.width/2)*k-width/2));
      const crowded=box.pincer||left+width>box.edge*k,compact=crowded||c.height<=500||!!window.KGAME_MOBILE;
      if(crowded)left=Math.max(8,Math.min(left,box.edge*k-width));
      const panelWidth=Math.min(width,box.edge*k-left);
      // Expanded school diagrams share the strip above the portrait. The
      // compact tip and the action feedback keep their ordinary position.
      const school=crowded&&expanded&&!window.KGAME_MOBILE&&(active==='stars'||active==='prepared');
      if(school)box.y=72;
      panel.classList.toggle('school-diagram',school);
      const queueArea=queueBox();
      if(crowded&&queueArea&&left<(queueArea.x+queueArea.width)*k+8&&left+panelWidth>queueArea.x*k)
        box.y=Math.max(box.y,queueArea.y+queueArea.height+10);
      if(box.pincer)left=(c.width-panelWidth)/2;
      const b=target(active),queue=queueArea,stamp=JSON.stringify([c.x,c.y,c.width,left,panelWidth,box.y,b,crowded,expanded,compact,queue&&[queue.x,queue.y,queue.width,queue.height]]);if(stamp===geometry)return;geometry=stamp;
      detail.hidden=!crowded;detail.textContent=expanded?'简略':'图示';
      detail.setAttribute('aria-expanded',String(expanded));
      visual.hidden=crowded&&!expanded&&active!=='result';
      if(active==='result')detail.hidden=true;
      panel.classList.toggle('compact',compact);panel.classList.remove('tight');
      Object.assign(panel.style,{left:(c.x-s.x+left)+'px',top:(c.y-s.y+box.y*k)+'px',width:panelWidth+'px',fontSize:font+'px'});
      // Only shrink the sample when the coach actually reaches the queue.
      if(queue&&left<(queue.x+queue.width)*k&&left+width>queue.x*k&&box.y<queue.y+queue.height&&
         (panel.getBoundingClientRect().bottom-c.y)*720/c.height>queue.y-8)panel.classList.add('tight');
      focus.classList.toggle('seal-pair',!!b?.pair);
      focus.hidden=!b;if(b)Object.assign(focus.style,{left:(c.x-s.x+b.x*k)+'px',top:(c.y-s.y+b.y*c.height/720)+'px',width:b.width*k+'px',height:b.height*c.height/720+'px'});
    }
    function observe(view,before=null,action=null){
      if(!view){model=null;feedback=null;clear();return;}
      if(view.id!==runId){runId=view.id;combatKey='';played=0;feedback=null;preparedExplained=false;clear();}
      model=view;
      const c=view.phase==='Combat'?view.combat:null,old=before?.phase==='Combat'?before.combat:null;
      if(c){const nextKey=view.act+':'+view.floor+':'+c.encounter;if(nextKey!==combatKey){combatKey=nextKey;played=0;feedback=null;clear();}}
      if(before&&Number.isInteger(action)&&eligible()){
        // No result card after a plain attack or block (the stage's numbers and the HUD already show
        // them). Result cards stay only where they add something: 余势 paid apart from 体力, the first turn, the
        // first reshuffle. One fact per cell.
        const result=(title,cells,note='',remaining=3.2)=>({title,cells,note,text:cells.map(([label,value])=>label+' '+value).join('；')+'。',remaining,at:0});
        if(old&&!old.selection&&action>=0&&action<old.hand.length){
          const card=old.hand[action],gainedBlock=!!c&&c.block>old.block,firstStars=(card.starCost>0||card.starX)&&!seen.has('stars');played++;remember('cost');
          if(gainedBlock)remember('block');if(card.starCost>0||card.starX)remember('stars');
          if(c){
            const oldQueue=JSON.stringify(old.prepared?.queue),newQueue=JSON.stringify(c.prepared?.queue),firstQueue=oldQueue!==newQueue&&view.character==='defect'&&!seen.has('prepared')&&preparedExplained;if(firstQueue)remember('prepared');
            if(firstStars)feedback={...result('余势用于这一招',[['余势',old.stars+' → '+c.stars],['体力',old.energy+' → '+c.energy]],'余势与体力分开计算。',3),text:'余势 '+old.stars+' → '+c.stars+'（与体力分开）；体力 '+old.energy+' → '+c.energy+'。'};
          }
        }else if(old&&!old.selection&&action===old.hand.length){
          const firstTurn=!seen.has('turn');remember('turn');
          if(c){
            if(!seen.has('shuffle')&&old.draw.length===0&&old.discard.length>0&&c.draw.length>0){remember('shuffle');feedback=result('弃牌洗回抽牌堆',[['弃牌',old.discard.length+' → '+c.discard.length],['抽牌',old.draw.length+' → '+c.draw.length]]);}
            else if(firstTurn){
              const struck=old.enemies.some(e=>e.hp>0&&e.intent?.attacks),hurt=c.hp<old.hp;
              feedback=old.block>0?result('又轮到你出招',[['架势',old.block+' → '+c.block],['气血',old.hp+' → '+c.hp]],!struck?'':hurt?'来招先打在架势上，余下才伤气血。':'架势挡住了这一招。'):result('又轮到你出招',[['气血',old.hp+' → '+c.hp],['体力',c.energy+'/'+c.maxEnergy]]);
            }
            if(view.character==='defect'&&old.prepared?.queue?.length&&preparedExplained)remember('prepared');
          }
        }
        if(before.phase==='CardReward'&&view.phase!=='CardReward'||before.phase==='TransformSelect'&&before.choose?.offer?.length>0&&view.deck.length>before.deck.length)remember('reward');
      }
      if(!c)feedback=null;
      emptyDraw=!!(c&&c.draw.length===0&&c.discard.length>0);geometry='';
      if(!eligible())clear();
    }
    function update(now=performance.now()){
      if(!eligible()||!model||!hooks.ready()){layer.hidden=true;if(feedback)feedback.at=0;return;}
      if(feedback){if(feedback.at)feedback.remaining-=Math.min(100,now-feedback.at)/1000;feedback.at=now;if(feedback.remaining<=0)feedback=null;}
      const id=choose();if(!id){clear();return;}
      const text=words(id);if(!text){clear();return;}
      const cue=JSON.stringify([id,text.text,hooks.selected?.(),model.combat?.energy,model.combat?.hand.map(c=>c.id)]);if(panel.dataset.cue!==cue){panel.dataset.cue=cue;active=id;expanded=false;title.textContent=text.title;const parts=(id==='result'?text.note||'':text.text).split(/(?<=[。；，])/).filter(Boolean);body.replaceChildren(...parts.map(w=>node('span',null,w)));body.hidden=!parts.length;visual.replaceChildren(figure(id));geometry='';}
      if(id==='prepared')preparedExplained=true;
      layer.dataset.lesson=id;layer.hidden=false;position();
    }
    function disable(){enabled=false;feedback=null;persist();clear();}
    // Folding a cue counts as having seen it; the next cue still comes when its moment arrives.
    function fold(){if(active==='result')feedback=null;else if(active)remember(active);clear();}
    close.onclick=fold;
    // A first run already has a save before it has a first move. Keep
    // its initial setting across reloads, including an empty seen list.
    function begin(){if(enabled&&!hasPreference)persist();}
    return {begin,observe,inspected,update,figure,disable,fold,enable(){enabled=true;persist();},rewardLead:canSkip=>enabled&&!seen.has('reward')?'最多选一式收入牌组，后续交锋有机会抽到。'+(canSkip?'也可本次不收。':''):'',guide:()=>hooks.guide(),restart(){enabled=true;seen=new Set();feedback=null;preparedExplained=false;clear();persist();},lessons:()=>lessons.map(l=>({...l,seen:seen.has(l.id)})),debug:()=>({key,enabled,seen:[...seen],active,played,visible:!layer.hidden,phase:model?.phase||null,emptyDraw,feedback:feedback?{title:feedback.title,text:feedback.text,cells:feedback.cells,note:feedback.note}:null})};
  };
})();
