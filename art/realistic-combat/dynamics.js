/* Opt-in combat playback for the realistic combat renderer. Rule state is committed
   once; snapshots and effects are transient, so a save never contains half a turn. */
(function () {
  'use strict';
  const S=G.scenes.combat, A=G.render.animations, P=G.render.realisticCombat;
  const copy=value=>JSON.parse(JSON.stringify(value));
  const clamp=n=>Math.max(0,Math.min(1,n));
  let sequence=null, serial=0, notices=[], banner=null, speed=1, reduced=false, reflow=null;
  // Hit feel (presentation only): per-actor white flashes and a short camera shake, both keyed to the
  // same contact beat as the hit/guard/kill sounds. Reduced motion drops the shake and softens the flash.
  let flashes=new Map(), shakes=[];
  const updateEffects=A.update;
  A.update=(delta,scene)=>updateEffects(scene==='combat'?delta*speed:delta,scene);
  const enemy=(state,id)=>state.combat.enemies.find(e=>e.id===id);
  function clean(state) {
    const view=copy(state);
    view.combat.selectedCardId=null;view.combat.inspectCardId=null;
    view.combat.inspectPresentation={cardId:null,progress:0,targetVisible:false};
    view.combat.ui.overlay=null;
    return view;
  }
  // Visual tails (bouncing damage numbers, a dissolving foe, guard shards) may finish after the rule
  // playback returns control, while the same fight goes on or the victory hand-off is still drawn.
  const lingering=e=>e.type==='defeat_echo'||e.tag==='guard_break';
  function clear(options) {
    const linger=!!(options&&(options.continueCombat||options.preserveResultAudio));
    sequence=null;reflow=null;banner=null;notices=linger?notices.filter(n=>n.tone==='hurt'):[];
    if(!linger){flashes.clear();shakes=[];}
    G.render.combatInteraction.clear();A.clearEffects('combat',linger?lingering:undefined);G.audio?.stopCombatSfx({preserveUiAudio:true,...options});
  }
  function flash(id,peak){flashes.set(id,{age:0,duration:reduced?320:160,peak:reduced?Math.min(.4,peak):peak});}
  function shake(direction,amplitude,duration){if(reduced||!(amplitude>0))return;shakes.push({age:0,duration,amplitude,direction:direction||1});}
  function shakeOffset(){
    if(!shakes.length)return {x:0,y:0};
    let x=0,y=0;
    // The first frame jumps along the blow, then decays through a couple of quick swings.
    for(const s of shakes){const t=clamp(s.age/s.duration),decay=(1-t)*(1-t);x+=s.direction*s.amplitude*decay*Math.cos(s.age*.085);y+=s.amplitude*.55*decay*Math.sin(s.age*.11);}
    return {x:Math.max(-10,Math.min(10,x)),y:Math.max(-10,Math.min(10,y))};
  }
  function ownsAudio(state) { return !!sequence && state.scene==='combat' && state.combat.feedbackToken===sequence.token; }
  function getView(state) {
    if (sequence && !ownsAudio(state)) clear();
    if(!sequence)return state;
    if(sequence.kind!=='card')return sequence.view;
    // Hits remain staged, while the hand/costs respond to committed input now.
    return {...sequence.view,player:{...sequence.view.player,energy:state.player.energy},combat:{...sequence.view.combat,
      feedbackToken:state.combat.feedbackToken,hand:inputHand(state.combat.hand),
      selectedCardId:state.combat.selectedCardId,inspectCardId:state.combat.inspectCardId,
      inspectPresentation:state.combat.inspectPresentation,ui:state.combat.ui,
      interactiveEnemyIds:state.combat.enemies.filter(e=>e.hp>0).map(e=>e.id)}};
  }
  function acceptsCards(){return !sequence||sequence.kind==='card';}
  function inputHand(hand){return sequence?.kind==='card'&&sequence.revealedHand?hand.filter(c=>sequence.revealedHand.has(c.id)):hand;}
  function cue(text) { banner={text,age:0,duration:520}; }
  function audio(type,before,after,actor) { if(type==='outcome'&&sequence)sequence.outcomeDelivered=true;G.audio?.playCombatBeat(type,before,after,actor); }
  function finish(state) {
    if(sequence&&!sequence.outcomeDelivered)audio('outcome',sequence.initial,state);
    clear({preserveResultAudio:state.combat.result==='victory'});
  }
  function point(state,id) {
    if (id==='player') {const b=P.playerFrame({x:0,y:0},state);return {x:b.x+186,y:b.y+145};}
    const b=S.getEnemyLayoutBoxes(state).find(b=>b.enemy.id===id);
    return b?{x:b.x+b.width/2,y:b.y+32+Math.min(310,b.height-82)*.48}:null;
  }
  function notice(text,id,state,tone='hurt',line=0,options={}) {
    const p=point(state,id);if(!p)return;
    if(tone==='hurt'){
      // Damage reads first: a large number lands at the body with one short settle, holds, then drifts a
      // little up and away from the blow as it fades. No arcs or bounces (11-28 feedback: they broke the tone).
      const parts=/^(.*?)(−\d+)(.*)$/.exec(text)||['','',text,''],amount=Math.abs(parseInt(parts[2].replace('−','-'),10))||0;
      const side=options.side||(id==='player'?-1:1),order=notices.filter(n=>n.target===id&&n.tone==='hurt').length%3;
      notices.push({text,target:id,tone,age:0,duration:900,life:900,x:p.x+(id==='player'?-60:0)+side*(6+order*14),y:p.y-46,
        prefix:parts[1].trim(),number:parts[2],suffix:parts[3].trim(),size:Math.min(58,40+amount*.55),side,player:id==='player'});
      return;
    }
    notices.push({text,target:id,x:p.x+(id==='player'?-76:0)+(options.dx||0),y:p.y-38+line*27+(options.dy||0),tone,age:0,duration:640});
  }
  function beat(actor,target,label,contact,duration,firearm=false,attackStyle='') {
    const fromMotion=actor==='player'&&sequence.beat?.actor==='player'?getMotion(actor):null;
    sequence.beat={actor,target,label,contact,duration,firearm,attackStyle,fromMotion,start:sequence.age};
  }
  function event(list,at,run) {list.push({at,run});}
  function start(previous,next,events,duration,kind='turn') {
    next.combat.feedbackToken=++serial;
    sequence={token:serial,kind,age:0,duration,cursor:0,events:events.sort((a,b)=>a.at-b.at),view:clean(previous),initial:previous,outcomeDelivered:false,beat:null};
    A.clearCardDrag('combat');update(0,next);
  }
  function liveKey(enemies) {return enemies.filter(e=>e.hp>0).map(e=>e.id).join('|');}
  function setView(state,moveHand=false) {
    const old=sequence.view,changed=liveKey(old.combat.enemies)!==liveKey(state.combat.enemies);
    const from=changed?S.getEnemyLayoutBoxes(old):null;
    sequence.view=clean(state);
    if(moveHand){
      S.feedbackEffects.hand(old,sequence.view);
      audio('draw',old,sequence.view);
    }
    if(state.referenceWuxia)audio('status_applied',old,sequence.view);
    if(changed)reflow={age:reduced?-90:-420,duration:reduced?90:340,key:liveKey(state.combat.enemies),from:new Map(from.map(b=>[b.enemy.id,b]))};
    if(reflow&&liveKey(state.combat.enemies)===reflow.key){
      // The death echo retains the former slot for its exit, then reflow owns
      // the survivor positions. Never persist a partly moved formation.
      for(const view of [state,sequence.view])if(view.combat.presentation){view.combat.presentation.enemyLayoutHoldMs=0;view.combat.presentation.enemyLayoutEnemyIds=null;}
    }
  }
  function layoutBox(box,enemies) {
    if(!reflow||liveKey(enemies)!==reflow.key)return box;
    const from=reflow.from.get(box.enemy.id);if(!from)return box;
    const p=clamp(reflow.age/reflow.duration),t=p*p*(3-2*p),b={...box,moving:reflow.age>=0};
    for(const key of ['x','y','width','height','baseX','baseY'])b[key]=from[key]+(box[key]-from[key])*t;
    if(window.KGAME_MOBILE){b.hitX=b.baseX;b.hitWidth=b.width;}
    return b;
  }
  function impact(before,after,id,sourceId,firearm=false,countBlock=true,attackStyle='',variant=0) {
    const was=id==='player'?before.player:enemy(before,id), now=id==='player'?after.player:enemy(after,id);
    if(!was||!now)return;
    const hp=Math.max(0,was.hp-now.hp),blocked=countBlock?Math.max(0,(was.block||0)-(now.block||0)):0;
    const p=point(before,id),source=point(before,sourceId)||p;
    if(!p)return;
    const style=attackStyle||G.render.combatVfx?.profile(before,sourceId)||(firearm?'firearm':'blunt');
    const oldTags=id!=='player'&&sourceId==='player'?S.getEnemyStatusChips(was,false).map(t=>t.text):[];
    const tags=id!=='player'&&sourceId==='player'?S.getEnemyStatusChips(now,false).filter(t=>!oldTags.includes(t.text)):[];
    const poisonAdded=id==='player' && (now.poisonTurns||0)>(was.poisonTurns||0);
    // The blow's direction (from attacker to target); self-inflicted ticks push away from centre stage.
    // With a damage number in flight, the other readouts sit just below its launch point.
    const side=sourceId===id?(id==='player'?-1:1):(p.x<source.x?-1:1),lane=hp?{dy:46}:{};
    // A new contact replaces that target's previous readout. Fast multi-hits must not stack several
    // opaque numbers over the same face: an earlier damage number leaves quickly instead of vanishing.
    if(hp||blocked||now.block>was.block||tags.length||poisonAdded){
      notices=notices.filter(n=>n.target!==id||n.tone==='hurt');
      notices.forEach(n=>{if(n.target===id&&n.tone==='hurt'&&!n.leaving){n.leaving=true;n.leaveAge=n.age;n.duration=Math.min(n.duration,n.age+170);}});
    }
    if(hp||blocked) {
      A.spawnImpact({scene:'combat',tag:sourceId===id?'status_contact':blocked&&!hp?'parry_contact':'combat_contact',sourceKey:sourceId,targetKey:id,
        x:p.x,y:p.y,sourceX:source.x,sourceY:source.y,radius:blocked&&!hp?20:27,
        color:blocked&&!hp?'#d0c6a8':'#c08a76',attackStyle:style,variant,direction:p.x<source.x?-1:1,durationMs:blocked&&!hp?210:290});
      if(!reduced&&sourceId!==id) {
        const heavy=style==='heavy'||hp>=12;
        // Knock the body back along the blow; the readout (name, blood, intent) stays put.
        A.spawnStagger({scene:'combat',tag:'combat_reaction',targetKey:id,sourceX:source.x,sourceY:source.y,
          targetX:p.x,targetY:p.y,amplitudeX:(p.x<source.x?-1:1)*(hp?(heavy?30:21)+Math.min(14,hp*.5):5),amplitudeY:hp?(heavy?6:3):1,durationMs:heavy?340:280,contactHoldMs:heavy?60:42});
        if(hp&&heavy)A.spawnShake({scene:'combat',amplitudeX:1.8,amplitudeY:1.1,durationMs:110,frequency:23});
      }
      // Same beat as the wound/contact sound: flash white and shake the street with the weight of the blow.
      if(hp){
        flash(id,sourceId===id?.5:.74);
        if(sourceId!==id)shake(side,Math.min(id==='player'?8:7,(id==='player'?2.8:2.2)+hp*(id==='player'?.2:.16))*(style==='heavy'?1.2:1),150+Math.min(90,hp*3));
      }else if(blocked&&sourceId!==id)shake(side,1.4,110);
      // Guard spent and the blow carried through: the same condition as the guard-break sound.
      if(hp&&blocked&&!(now.block>0)){
        A.spawnImpact({scene:'combat',tag:'guard_break',sourceKey:sourceId,targetKey:id,x:p.x,y:p.y,sourceX:source.x,sourceY:source.y,
          attackStyle:style,variant,direction:side,durationMs:reduced?320:640});
        shake(side,2.2,170);
      }
      if(blocked) notice('挡下 '+blocked,id,before,'block',0,lane);
      if(hp) notice('−'+hp+' 气血',id,before,'hurt',blocked?1:0,{side});
      else if(blocked) notice('未伤气血',id,before,'quiet',1);
    }
    if(now.block>was.block) {
      notice('架势 +'+(now.block-was.block),id,before,'block',0,lane);
      A.spawnImpact({scene:'combat',tag:'guard_contact',targetKey:id,x:p.x,y:p.y,attackStyle:style,durationMs:240});
    }
    if(poisonAdded) notice('中毒 '+now.poisonTurns,id,before,'status',hp||blocked?2:0,lane);
    tags.forEach((t,i)=>notice(t.text,id,before,'status',(blocked?2:hp||now.block>was.block?1:0)+i,lane));
    if(tags.length||poisonAdded) A.spawnImpact({scene:'combat',tag:'status_contact',targetKey:id,x:p.x,y:p.y,attackStyle:style,durationMs:310});
  }
  function defeat(before,after) {
    // Only emit at the actual HP-changing beat, not when the final rule state is committed.
    S.feedbackEffects.defeat(before,after);
    // A fall lands on the same beat as the kill accent (music duck); the foe itself dissolves in combatVfx.
    const fallen=after.combat.enemies.filter(e=>e.hp<=0&&enemy(before,e.id)?.hp>0).length;
    if(fallen)shake(1,3.4+Math.min(3,fallen-1),230);
  }
  function slash(state,sourceId,targetId,firearm=false,attackStyle='',variant=0) {
    const from=point(state,sourceId),to=point(state,targetId);if(!from||!to)return;
    const style=attackStyle||G.render.combatVfx?.profile(state,sourceId)||(firearm?'firearm':'blade'),contact={...to};
    if(firearm) {
      const b=S.getEnemyLayoutBoxes(state).find(b=>b.enemy.id===sourceId);
      if(b)Object.assign(from,P.gunMuzzle(b.enemy,b));
    } else {
      // A blade leaves a short trail at contact; do not draw a glowing beam across the street.
      from.x=to.x+(sourceId==='player'?-55:55);from.y=to.y-34;
    }
    A.spawnSlash({scene:'combat',tag:firearm?'enemy_firearm_slash':sourceId==='player'?'player_hit_slash':'enemy_melee_slash',
      sourceKey:sourceId,targetKey:targetId,fromX:from.x,fromY:from.y,toX:to.x,toY:to.y,
      attackStyle:style,variant,contactX:contact.x,contactY:contact.y,color:'#d8c8ae',accent:'#a96556',width:firearm?3:5,durationMs:firearm?100:240});
  }
  function presentCard(previous,paid,next,card,target,template,hits) {
    const list=[],id=target.enemy.id,hasTarget=G.render.combatInteraction.needsEnemy(template);
    const queued=sequence?.kind==='card';
    const style=G.render.combatVfx?.profile(previous,'player',template)||'';
    // Keep the paid card out of the hand immediately, but reveal HP and status at contact.
    const initial=clean(paid);initial.player.block=previous.player.block;
    const usefulHits=hits.filter(h=>{const a=enemy(h.before,id),b=enemy(h.after,id);return a&&b&&(a.hp!==b.hp||a.block!==b.block);});
    const frames=usefulHits.length?usefulHits:[{before:previous,after:next}];
    const lastContact=145+(frames.length-1)*130;
    const killed=next.combat.enemies.some(e=>e.hp<=0&&enemy(previous,e.id)?.hp>0);
    event(list,0,()=>{
      setView(initial);beat('player',hasTarget?id:'player',card.name,145,lastContact+260,false,style);
      if(!queued)S.feedbackEffects.hand(previous,paid,{discardDelayMs:0,drawDelayMs:0});
      audio('player_windup',previous,next,{cardTemplate:template,attackStyle:style});
    });
    frames.forEach((frame,index)=>{
      const at=145+index*130,after=index===frames.length-1?next:frame.after;
      if(hasTarget) event(list,Math.max(0,at-90),()=>slash(frame.before,'player',id,false,style,index));
      event(list,at,()=>{
        setView(after);
        if(frames.length>1) sequence.beat.label=card.name+' · 第 '+(index+1)+' / '+frames.length+' 击';
        impact(frame.before,after,hasTarget?id:'player','player',false,true,style,index);
        if(hasTarget && after.player.block>previous.player.block && index===0) impact(previous,after,'player','player');
        audio('player_hit',frame.before,after,{cardTemplate:template,contactIndex:index,contactCount:frames.length,deferOutcome:true});defeat(frame.before,after);
        if(index===frames.length-1){
          next.combat.hand.forEach(c=>{if(!sequence.spentHand.has(c.id))sequence.revealedHand.add(c.id);});
          S.feedbackEffects.hand(paid,next,{drawDelayMs:0});
        }
      });
    });
    if(previous.combat.result!==next.combat.result)event(list,lastContact+260,()=>audio('outcome',previous,next));
    if(queued){
      const at=Math.max(sequence.age,sequence.lastContact+(sequence.lastKilled?440:90));
      next.combat.feedbackToken=sequence.token;
      // A queued card leaves the hand on release, without resetting earlier hits.
      S.feedbackEffects.hand(previous,paid,{discardDelayMs:0,drawDelayMs:0});
      sequence.spentHand.add(card.id);sequence.revealedHand.delete(card.id);
      sequence.events.push(...list.map(e=>({...e,at:e.at+at})));sequence.events.sort((a,b)=>a.at-b.at);
      sequence.duration=at+lastContact+(killed?440:300);sequence.lastContact=at+lastContact;sequence.lastKilled=killed;
      sequence.cardCount++;update(0,next);
    }else{
      start(initial,next,list,lastContact+(killed?440:300),'card');
      sequence.revealedHand=new Set(initial.combat.hand.map(c=>c.id));
      sequence.spentHand=new Set([card.id]);
      sequence.lastContact=lastContact;sequence.lastKilled=killed;sequence.cardCount=1;
    }
  }
  function showEnemyStatus(step) {
    setView(step.after);sequence.beat=null;
    audio('enemy_status',step.before,step.after,{deferOutcome:true});
    if(step.after.combat.enemies.some(e=>e.hp!==enemy(step.before,e.id)?.hp))cue('溃烂发作');
    step.after.combat.enemies.forEach(e=>impact(step.before,step.after,e.id,e.id,false,false));
    defeat(step.before,step.after);
  }
  function showPlayerPoison(before,after) {
    const loss=before.player.hp-after.player.hp;
    if(loss<=0)return;
    audio('player_poison',before,after);
    notice('毒伤 −'+loss,'player',after);
  }
  function showTurnStart(step) {
    setView(step.after);sequence.beat=null;sequence.order=null;
    if(step.after.combat.result==='active')cue('轮到你出手');
    else if(step.after.combat.result==='defeat')cue('气血耗尽');
    audio('turn_start',step.before,step.after,{deferOutcome:true});
    // Older rule hosts expose the poison tick only in the final turn frame.
    const poison=s=>s.player.refBuffs?.find(b=>b.id==='Poison')?.magnitude||0;
    if(poison(step.before)>poison(step.after))showPlayerPoison(step.before,step.after);
    S.feedbackEffects.hand(step.before,step.after,{drawDelayMs:0});
  }
  function queueEnemy(list,at,step,short=false) {
    const actor=step.enemy,data=actor.intentData||{};
    const firearm=!!data.firearm,attacks=data.type==='attack'||!!data.damage;
    const contact=firearm?(short?240:255):(short?150:180);
    const duration=short?(firearm?570:390):attacks?(firearm?660:570):410;
    const spacing=firearm?240:190;
    const hits=step.contacts?.length?step.contacts:[step];
    const style=G.render.combatVfx?.profile(step.before,actor.id)||'';
    event(list,at,()=>{
      setView(step.before,short);
      beat(actor.id,attacks?'player':actor.id,actor.intentLabel,contact,duration,firearm,style);
      if(!step.continuation)audio('enemy_windup',step.before,step.after,actor);
    });
    hits.forEach((hit,i)=>{
      const when=at+contact+spacing*i,last=i===hits.length-1;
      if(attacks&&!firearm)event(list,when-95,()=>slash(hit.before,actor.id,'player',false,style,i));
      event(list,when,()=>{
        const displayed=last?step.after:hit.after;
        setView(displayed,short);
        audio('enemy_hit',hit.before,hit.after,{...actor,deferOutcome:true});
        if(last&&!sequence.completed.includes(actor.id))sequence.completed.push(actor.id);
        impact(hit.before,hit.after,'player',actor.id,firearm,true,style,i);
        impact(hit.before,displayed,actor.id,actor.id);
        if(firearm&&attacks){
          const box=S.getEnemyLayoutBoxes(hit.before).find(b=>b.enemy.id===actor.id),muzzle=P.gunMuzzle(actor,box);
          A.spawnMuzzleFlash({scene:'combat',tag:'gunshot_muzzle_flash',sourceKey:actor.id,x:muzzle.x,y:muzzle.y,
            targetX:351,targetY:335,radius:20,durationMs:240});
          if(!reduced)A.spawnShake({scene:'combat',amplitudeX:3,amplitudeY:2,durationMs:130,frequency:22});
          shake(muzzle.x<351?1:-1,3.2,150);
          slash(hit.before,actor.id,'player',true,style,i);
        }
        defeat(hit.before,displayed);
      });
    });
    return duration+spacing*(hits.length-1);
  }
  function queueStatus(list,at,step) {
    if(step.type==='settle'){
      event(list,at,()=>setView(step.after));
      return 0;
    }
    if(step.type==='enemy_status'){
      event(list,at,()=>showEnemyStatus(step));
      return step.after.combat.enemies.some(e=>e.hp!==enemy(step.before,e.id)?.hp)?440:0;
    }
    if(step.type==='player_status'){
      event(list,at,()=>{setView(step.after);sequence.beat=null;showPlayerPoison(step.before,step.after);});
      return step.before.player.hp>step.after.player.hp?300:0;
    }
    if(step.type==='turn_start'){
      event(list,at,()=>showTurnStart(step));
      return 520;
    }
    return 0;
  }
  function presentTurn(previous,next,trace) {
    const list=[];let time=0;
    G.audio?.playUiCue('turn');
    trace.forEach(step=>{
      const at=time;
      if(step.type==='discard') {
        event(list,at,()=>{setView(step.after);sequence.beat=null;cue('敌方行动');audio('discard',step.before,step.after);S.feedbackEffects.hand(step.before,step.after,{});});
        time+=260;return;
      }
      time+=step.type==='enemy'?queueEnemy(list,at,step):queueStatus(list,at,step);
    });
    event(list,time,()=>{
      // Outcome bookkeeping may happen after the last actor (e.g. lethal attack).
      setView(next);audio('outcome',previous,next);
    });
    start(previous,next,list,time+40);
    sequence.order=trace.filter(step=>step.type==='enemy').map(step=>step.enemy.id);
    sequence.completed=[];
  }
  // Reference rules provide exact ordered hit snapshots. Reuse the existing actors,
  // contact effects and audio; these beats never execute gameplay or spend a card.
  function presentReference(previous,next,trace,card,isEndTurn=false) {
    const list=[];let time=0,confirmCard=true;
    const cardTemplate=card?previous.combat.cardLibrary[card.name]||card:null;
    if(isEndTurn)G.audio?.playUiCue('turn');
    trace.forEach(step=>{
      const at=time;
      if(step.type==='discard'){
        event(list,at,()=>{setView(step.after,true);sequence.beat=null;audio('discard',step.before,step.after);});
        time+=180;return;
      }
      if(step.type!=='player'){
        time+=step.type==='enemy'?queueEnemy(list,at,step,true):queueStatus(list,at,step);
        return;
      }
      const target=step.actor,style=G.render.combatVfx?.profile(step.before,'player',cardTemplate)||'';
      const duration=390,contact=150,initial=confirmCard;
      confirmCard=false;
      event(list,at,()=>{
        setView(step.before,true);beat('player',target,card?.name||'出招',contact,duration,false,style);
        audio('player_windup',step.before,step.after,{cardTemplate,derived:step.derived,confirmCard:initial});
      });
      event(list,at+contact-75,()=>slash(step.before,'player',target,false,style));
      event(list,at+contact,()=>{
        setView(step.after,true);
        impact(step.before,step.after,target,'player',false,true,style);
        impact(step.before,step.after,'player','player');
        audio('player_hit',step.before,step.after,{cardTemplate,deferDraw:true,deferOutcome:true});
        defeat(step.before,step.after);
      });
      time+=duration;
    });
    event(list,time,()=>{setView(next,true);sequence.beat=null;audio('outcome',previous,next);});
    start(previous,next,list,time+100);sequence.order=[];sequence.completed=[];
  }
  function turnStatus(id) {
    if(!sequence?.order?.includes(id))return null;
    if(sequence.beat?.actor===id)return 'active';
    if(sequence.completed.includes(id))return 'done';
    const waiting=sequence.order.filter(key=>!sequence.completed.includes(key)&&key!==sequence.beat?.actor);
    return waiting[0]===id?'next':'waiting';
  }
  function update(delta,state) {
    const dt=Math.max(0,Number(delta)||0)*speed;
    if(reflow){
      reflow.age+=dt;
      if(state.combat.presentation){state.combat.presentation.enemyLayoutHoldMs=0;state.combat.presentation.enemyLayoutEnemyIds=null;}
      if(reflow.age>=reflow.duration)reflow=null;
    }
    notices.forEach(n=>n.age+=dt);notices=notices.filter(n=>n.age<n.duration);
    for(const [id,f] of flashes){f.age+=dt;if(f.age>=f.duration)flashes.delete(id);}
    if(shakes.length){shakes.forEach(s=>s.age+=dt);shakes=shakes.filter(s=>s.age<s.duration);}
    if(banner){banner.age+=dt;if(banner.age>=banner.duration)banner=null;}
    if(!sequence)return;
    if(!ownsAudio(state)){clear();return;}
    sequence.age+=dt;
    while(sequence && sequence.cursor<sequence.events.length && sequence.events[sequence.cursor].at<=sequence.age) {
      const item=sequence.events[sequence.cursor++];item.run();
    }
    if(sequence.age>=sequence.duration){
      const cardsMoving=state.referenceView&&Object.keys(A.getActiveCardMoveCardIds('combat')).length>0;
      if(!cardsMoving)sequence=null;
    }
  }
  function getMotion(id) {
    const b=sequence?.beat;if(!b||b.actor!==id||reduced)return {x:0,y:0};
    const elapsed=sequence.age-b.start,progress=clamp(elapsed/b.contact);
    const smooth=motion=>{if(!b.fromMotion||elapsed>=60)return motion;const t=1-Math.pow(1-clamp(elapsed/60),3);return {x:b.fromMotion.x+(motion.x-b.fromMotion.x)*t,y:b.fromMotion.y+(motion.y-b.fromMotion.y)*t};};
    // A shot kicks the shooter back from the player (muzzle flash follows this offset in combatVfx).
    if(b.firearm){const a=elapsed-b.contact,kick=a<=0?0:a<45?a/45:Math.exp(-(a-45)/95);return smooth({x:-facing(id,b)*kick*11,y:-kick*2});}
    if(b.target===id)return smooth({x:0,y:-Math.sin(clamp(elapsed/b.duration)*Math.PI)*3});
    // Gather, then lunge hard toward the target and hold a beat at contact before drawing back.
    const direction=facing(id,b),windup=clamp(progress/.38),strike=clamp((progress-.38)/.62),heavy=b.attackStyle==='heavy',scale=id==='player'?1:.82,pull=(heavy?14:10)*scale,reach=(heavy?66:48)*scale;
    const forward=elapsed<=b.contact?progress<.38?-pull*Math.sin(windup*Math.PI/2):(-pull+(reach+pull)*(1-Math.pow(1-strike,3))):reach*Math.exp(-clamp((elapsed-b.contact-40)/260)*5);
    return smooth({x:forward*direction,y:elapsed<=b.contact?Math.sin(progress*Math.PI)*2:-Math.exp(-clamp((elapsed-b.contact)/210)*4)*2});
  }
  // Which way an actor strikes: toward its target. Pincer formations place some foes left of the player.
  function facing(id,b){
    if(id==='player')return enemy(sequence.view,b.target)?.refSide==='left'?-1:1;
    return enemy(sequence.view,id)?.refSide==='left'?1:-1;
  }
  function flashOverlay(id){
    const f=flashes.get(id);if(!f)return null;
    return {color:'#fff2dc',alpha:f.peak*Math.pow(1-clamp(f.age/f.duration),2)};
  }
  function paintActor(ctx,id,frame,paint){
    const overlay=flashOverlay(id),W=G.render.woodcut;
    const draw=overlay&&W?.withFigureOverlay?()=>W.withFigureOverlay(overlay,paint):paint;
    const b=sequence?.beat;if(!b||b.actor!==id||reduced||b.firearm){draw();return;}
    const elapsed=sequence.age-b.start,t=clamp(elapsed/b.duration),direction=facing(id,b),angle=Math.sin(t*Math.PI*1.2)*direction*.03;
    ctx.save();const x=frame.x+frame.width*.5,y=frame.y+frame.height*.95;ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1,1-Math.sin(t*Math.PI)*.008);ctx.translate(-x,-y);draw();ctx.restore();
  }
  function actorAlpha(id) {
    const b=sequence?.beat;return !b||b.actor===id||b.target===id?1:.88;
  }
  function text(ctx,value,x,y,size,color) {
    ctx.font='600 '+size+'px "KGame Sans", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=color;ctx.shadowColor='#080908';ctx.shadowBlur=5;ctx.fillText(value,x,y);
  }
  function render(ctx,state) {
    ctx.save();
    const b=sequence?.beat;
    if(b) {
      const actor=b.actor==='player'?null:enemy(state,b.actor);
      if(actor) {
        const box=S.getEnemyLayoutBoxes(state).find(box=>box.enemy.id===b.actor);
        if(box) {
          ctx.strokeStyle='#cfb489';ctx.lineWidth=1.7;ctx.shadowBlur=0;
          ctx.beginPath();ctx.arc(box.x+box.width/2,box.y+10,28,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp((sequence.age-b.start)/b.duration));ctx.stroke();
        }
      }
    }
    notices.forEach(n=>{
      if(n.tone==='hurt'){if(!numberPass)hurtNumber(ctx,n);return;}
      const progress=clamp(n.age/n.duration),pop=reduced?1:1+.24*Math.max(0,1-n.age/150);
      ctx.globalAlpha=Math.min(1,(1-progress)*3);
      text(ctx,n.text,n.x,n.y-(reduced?0:Math.sin(progress*Math.PI/2)*22),Math.round((n.tone==='block'?17:n.tone==='status'?15:14)*pop),
        {block:'#ced3be',quiet:'#aaa795',status:'#d6c398'}[n.tone]||'#e1ad98');
    });ctx.restore();
  }
  // Hosts that draw contact effects after the scene (a falling foe dissolves there) call this last,
  // so damage figures stay above everything; without it they are drawn with the other readouts.
  let numberPass=false;
  function renderNumbers(ctx) {
    numberPass=true;
    for(const n of notices)if(n.tone==='hurt')hurtNumber(ctx,n);
  }
  // Large damage figure: one short settle as it lands (pressed down like a seal), a hold, then a slight
  // drift up and away from the blow while it fades. Reduced motion keeps the size and fade only.
  function hurtNumber(ctx,n) {
    // Drift follows the full life, so a number cut short by the next hit fades in place instead of jumping.
    const t=n.age,k=1-Math.pow(1-clamp(t/(n.life||n.duration)),2);
    // When the next hit lands, the earlier figure eases upward out of the new one's place as it fades.
    const lift=n.leaving&&!reduced?-36*(1-Math.pow(1-clamp((t-n.leaveAge)/170),2)):0;
    const dx=reduced?0:n.side*8*k,dy=reduced?0:-18*k+lift;
    const pop=reduced?1:t<100?1.12-.12*(1-Math.pow(1-t/100,3)):1;
    const fade=n.leaving?170:300,alpha=Math.min(1,t/40,1-clamp((t-(n.duration-fade))/fade));if(alpha<=0)return;
    const size=Math.round(n.size*(window.KGAME_MOBILE?1.12:1)),base=size*.36;
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(n.x+dx,n.y+dy);ctx.scale(pop,pop);
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineJoin='round';
    ctx.font='700 '+size+'px "KGame Sans", sans-serif';
    const w=ctx.measureText(n.number).width;
    ctx.shadowColor='rgba(0,0,0,.72)';ctx.shadowBlur=8;ctx.shadowOffsetY=2;
    ctx.lineWidth=Math.max(4,size*.15);ctx.strokeStyle=n.player?'#300906':'#2a0f0a';ctx.strokeText(n.number,-w/2,base);
    ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    const face=ctx.createLinearGradient(0,-size*.5,0,size*.4);
    if(n.player){face.addColorStop(0,'#ffd4c2');face.addColorStop(1,'#dc6c52');}else{face.addColorStop(0,'#fff6e6');face.addColorStop(1,'#e2c39e');}
    ctx.fillStyle=face;ctx.fillText(n.number,-w/2,base);
    // The unit (气血) and any cause (毒伤) stay small beside the figure.
    ctx.font='600 '+Math.round(size*.36)+'px "KGame Sans", sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#120a07';ctx.fillStyle='#dac4a4';
    if(n.suffix){ctx.strokeText(n.suffix,w/2+5,base-1);ctx.fillText(n.suffix,w/2+5,base-1);}
    if(n.prefix){const pw=ctx.measureText(n.prefix).width;ctx.strokeText(n.prefix,-w/2-pw-6,base-1);ctx.fillText(n.prefix,-w/2-pw-6,base-1);}
    ctx.restore();
  }
  S.feedback={presentCard,presentTurn,presentReference,update,getView,getMotion,paintActor,actorAlpha,render,clear,finish,ownsAudio,turnStatus,layoutBox,acceptsCards,inputHand,shakeOffset,flashOverlay,renderNumbers,
    reflowOwns:enemies=>!!reflow&&liveKey(enemies)===reflow.key,
    attentionBeat:()=>sequence?.beat?{...sequence.beat,age:sequence.age-sequence.beat.start}:null,
    hasVisuals:()=>!!sequence||!!reflow||!!banner||notices.length>0||flashes.size>0||shakes.length>0,
    isBusy:()=>!!sequence||!!reflow,
    setOptions:options=>{speed=options.speed===2?2:1;reduced=!!options.reduced;},
    isReducedMotion:()=>reduced,
    debug:()=>({busy:!!sequence,kind:sequence?.kind||null,cardCount:sequence?.cardCount||0,age:sequence?.age||0,duration:sequence?.duration||0,
      actor:sequence?.beat?.actor||null,label:sequence?.beat?.label||null,
      view:sequence?{hp:sequence.view.player.hp,block:sequence.view.player.block,turn:sequence.view.combat.turn,
        hand:sequence.view.combat.hand.map(c=>c.id),enemies:sequence.view.combat.enemies.map(e=>({id:e.id,hp:e.hp,block:e.block,intent:e.intentLabel}))}:null,
      reflow:reflow?{age:reflow.age,duration:reflow.duration,ids:[...reflow.from.keys()]}:null,
      notices:notices.map(n=>n.text),flashes:[...flashes.keys()],shake:shakeOffset(),speed,reduced})};
})();
