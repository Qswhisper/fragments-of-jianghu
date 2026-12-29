/* Opt-in combat playback for the realistic combat renderer. Rule state is committed
   once; snapshots and effects are transient, so a save never contains half a turn. */
(function () {
  'use strict';
  const S=G.scenes.combat, A=G.render.animations, P=G.render.realisticCombat;
  const copy=value=>JSON.parse(JSON.stringify(value));
  const clamp=n=>Math.max(0,Math.min(1,n));
  let sequence=null, serial=0, notices=[], banner=null, speed=1, reduced=false, reflow=null;
  // Hit feel (presentation only): directional light and a short camera shake, both keyed to the
  // same contact beat as the hit/guard/kill sounds. Reduced motion drops the shake and softens the flash.
  let flashes=new Map(), shakes=[];
  const updateEffects=A.update;
  A.update=(delta,scene)=>updateEffects(scene==='combat'?delta*speed:delta,scene);
  const enemy=(state,id)=>state.combat.enemies.find(e=>e.id===id);
  function clean(state) {
    const view=copy(state);
    // Clamp the displayed value only. Damage notices use the original delta.
    if(view.referenceView)view.player.hp=Math.max(0,view.player.hp);
    view.combat.selectedCardId=null;view.combat.inspectCardId=null;
    view.combat.inspectPresentation={cardId:null,progress:0,targetVisible:false};
    view.combat.ui.overlay=null;
    return view;
  }
  // Visual tails (bouncing damage numbers, a dissolving foe, guard shards) may finish after the rule
  // playback returns control, while the same fight goes on or the victory hand-off is still drawn.
  const lingering=e=>e.type==='defeat_echo'||e.tag==='guard_break'||e.tag==='combat_contact';
  function clear(options) {
    const linger=!!(options&&(options.continueCombat||options.preserveResultAudio));
    sequence=null;reflow=null;banner=null;notices=linger?notices.filter(n=>n.tone==='hurt'):[];
    if(!linger){flashes.clear();shakes=[];}
    G.render.combatInteraction.clear();A.clearEffects('combat',linger?lingering:undefined);G.audio?.stopCombatSfx({preserveUiAudio:true,...options});
  }
  function flash(id,peak,side=0,heavy=false){
    flashes.set(id,{age:0,duration:reduced?150:side?(heavy?215:148):160,peak:reduced?Math.min(.18,peak):peak,side,heavy});
  }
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
    if (id==='player') {
      const b=P.playerFrame({x:0,y:0},state),y=b.y+145;
      // Keep the contact and its floating guard text above the fixed strip,
      // including the shorter portrait below a prepared queue.
      return {x:b.x+186,y:state.referencePincer?Math.min(y,G.render.referenceComposition.pincerVitals().frame.y-54):y,
        preparedAbove:b.preparedAbove};
    }
    const b=S.getEnemyLayoutBoxes(state).find(b=>b.enemy.id===id);
    return b?{x:b.x+b.width/2,y:b.y+32+Math.min(310,b.height-82)*.48}:null;
  }
  function notice(text,id,state,tone='hurt',line=0,options={}) {
    const p=point(state,id);if(!p)return;
    if(tone==='hurt'){
      // Damage reads first: a large number lands at the body with one short settle, holds, then drifts a
      // little up and away from the blow as it fades. No arcs or bounces (11-28 feedback: they broke the tone).
      const parts=/^(.*?)(−\d+)(.*)$/.exec(text)||['','',text,''],amount=Math.abs(parseInt(parts[2].replace('−','-'),10))||0;
      const side=options.side||(id==='player'?-1:1);
      // Reserve independent lines until each preceding hit has faded, including at 2×.
      const occupied=notices.filter(n=>n.target===id&&n.tone==='hurt');
      const row=[0,1,2].find(i=>!occupied.some(n=>n.row===i))??0;
      // In a duel or pincer the outer shoulder is clear. In a crowd keep the
      // number close to its own body so it cannot be read against the next foe.
      const outside=id!=='player'&&state.referenceView&&(state.referencePincer||state.combat.enemies.length===1);
      const x=outside?Math.max(90,Math.min(1180,p.x+side*122)):p.x+(id==='player'?-60:0)+side*6;
      // With a queue above the hero, successive hits share a horizontal line.
      // Leave the left forearm clear for the amount absorbed by guard.
      const belowQueue=id==='player'&&p.preparedAbove;
      notices.push({text,target:id,tone,row,age:0,duration:810,life:810,
        x:belowQueue?p.x+[48,-126,160][row]:x,
        y:belowQueue?p.y-(window.KGAME_MOBILE?4:38):p.y-46-row*64,
        prefix:parts[1].trim(),number:parts[2],suffix:parts[3].trim(),size:Math.min(58,40+amount*.55),side,player:id==='player'});
      return;
    }
    const y=p.y-38+line*27+(options.dy||0),aboveEffects=id==='player'&&state.referencePincer;
    notices.push({text,target:id,x:p.x+(id==='player'?-76:0)+(options.dx||0),
      y:aboveEffects?Math.min(y,G.render.referenceComposition.pincerVitals().frame.y-22):y,aboveEffects,tone,age:0,duration:640});
  }
  function beat(actor,target,label,contact,duration,firearm=false,attackStyle='') {
    const fromMotion=actor==='player'&&sequence.beat?.actor==='player'?getMotion(actor):null;
    sequence.beat={actor,target,label,contact,duration,firearm,attackStyle,fromMotion,start:sequence.age};
  }
  function event(list,at,run,sweepHit=false) {list.push({at,run,sweepHit});}
  function start(previous,next,events,duration,kind='turn') {
    next.combat.feedbackToken=++serial;
    sequence={token:serial,kind,age:0,duration,cursor:0,events:events.sort((a,b)=>a.at-b.at),view:clean(previous),initial:previous,outcomeDelivered:false,beat:null};
    A.clearCardDrag('combat');update(0,next);
  }
  function liveKey(enemies) {return enemies.filter(e=>e.hp>0).map(e=>e.id).join('|');}
  function setView(state,moveHand=false,cardTemplate) {
    const old=sequence.view,changed=liveKey(old.combat.enemies)!==liveKey(state.combat.enemies);
    const from=changed?S.getEnemyLayoutBoxes(old):null;
    sequence.view=clean(state);
    if(moveHand){
      S.feedbackEffects.hand(old,sequence.view);
      audio('draw',old,sequence.view);
    }
    if(state.referenceWuxia)audio('status_applied',old,sequence.view,cardTemplate);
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
    const action=sequence?.beat;
    const heavy=action?.actor===sourceId&&action.weight?action.weight==='heavy':style==='heavy'||hp>=15;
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
        color:blocked&&!hp?'#d0c6a8':'#c08a76',attackStyle:style,variant,heavy,direction:side,
        // This portrait wears lamellar armour. It has no effect on the rule's block value.
        armored:id!=='player'&&was.templateId==='act5_boss_final',
        hpLoss:hp,pattern:variant+Math.abs(now.hp)*11,calm:reduced,
        durationMs:sourceId===id||reduced?218:blocked&&!hp?300:heavy?510:style==='fist'?345:420});
      if(!reduced&&sourceId!==id) {
        // Keep small contacts readable without shaking the entire HUD.
        A.spawnStagger({scene:'combat',tag:'combat_reaction',targetKey:id,sourceX:source.x,sourceY:source.y,
          targetX:p.x,targetY:p.y,amplitudeX:side*(hp?(heavy?38:12)+Math.min(8,hp*.45):5),amplitudeY:hp?(heavy?11:2):1,durationMs:heavy?365:190,contactHoldMs:heavy?82:24});
      }
      // Reserve screen displacement for a heavy impact. Ordinary hits stay local.
      if(hp){
        flash(id,sourceId===id?.36:heavy?.48:.31,sourceId===id?0:side,heavy);
        // A sweep has one launch and one camera accent. Each target still reacts.
        if(heavy&&sourceId!==id&&!(action?.strike&&action.wave&&variant>0))shake(side,3.8,126);
      }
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
    // Match the fall accent to an existing foe actually losing the last HP.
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
      from.x=to.x+Math.sign(from.x-to.x)*55;from.y=to.y-34;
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
      if(previous.referenceView&&hasTarget&&template?.type==='attack'&&!reduced)
        Object.assign(sequence.beat,{strike:true,refKey:template.refKey,direction:facing('player',sequence.beat),wave:lastContact-145});
      if(!queued)S.feedbackEffects.hand(previous,paid,{discardDelayMs:0,drawDelayMs:0});
      audio('player_windup',previous,next,{cardTemplate:template,attackStyle:style});
    });
    frames.forEach((frame,index)=>{
      const at=145+index*130,after=index===frames.length-1?next:frame.after;
      if(hasTarget&&!previous.referenceView) event(list,Math.max(0,at-90),()=>slash(frame.before,'player',id,false,style,index));
      event(list,at,()=>{
        setView(after,false,template);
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
  // A reflected hit can split a single enemy move into alternating trace
  // entries. Keep each contact and its response on the same attack timeline.
  // Only join adjacent continuations of that actor with a matching reflection.
  function counterSeries(trace,index){
    const first=trace[index];
    if(first.type!=='enemy'||first.continuation||!first.before.player.refBuffs?.some(b=>b.id==='Thorns'&&b.magnitude>0))return null;
    const hits=[];
    let last;
    for(let n=index;n<trace.length;n+=2){
      const part=trace[n],reply=trace[n+1];
      if(part.type!=='enemy'||part.enemy.id!==first.enemy.id||(n!==index&&!part.continuation)||
          part.contacts?.length!==1||reply?.type!=='player'||!reply.derived||reply.actor!==part.enemy.id)break;
      hits.push({...part.contacts[0],after:part.after,reply});
      last=part;
    }
    return hits.length?{...first,contacts:hits,after:last.after}:null;
  }
  function queueEnemy(list,at,step,short=false) {
    const actor=step.enemy,data=actor.intentData||{};
    const firearm=!!data.firearm,attacks=data.type==='attack'||!!data.damage;
    const contact=firearm?(short?240:255):(short?150:180);
    const duration=short?(firearm?570:attacks?435:315):attacks?(firearm?660:570):410;
    const spacing=firearm?240:205;
    const hits=step.contacts?.length?step.contacts:[step];
    const style=G.render.combatVfx?.profile(step.before,actor.id)||'';
    event(list,at,()=>{
      setView(step.before,short);
      beat(actor.id,attacks?'player':actor.id,actor.intentLabel,contact,duration+spacing*(hits.length-1),firearm,style);
      Object.assign(sequence.beat,{index:0,count:hits.length,spacing});
      if(!step.continuation)audio('enemy_windup',step.before,step.after,actor);
    });
    hits.forEach((hit,i)=>{
      const when=at+contact+spacing*i,last=i===hits.length-1;
      const fallen=hit.reply&&enemy(hit.before,actor.id)?.hp<=0;
      if(attacks&&!firearm&&!fallen)event(list,when-95,()=>slash(hit.before,actor.id,'player',false,style,i));
      event(list,when,()=>{
        const displayed=last?step.after:hit.after;
        sequence.beat.index=i;
        setView(displayed,short);
        audio('enemy_hit',hit.before,hit.after,{...actor,deferOutcome:true});
        if(last&&!sequence.completed.includes(actor.id))sequence.completed.push(actor.id);
        impact(hit.before,hit.after,'player',actor.id,firearm,true,style,i);
        impact(hit.before,displayed,actor.id,actor.id);
        if(firearm&&attacks&&!fallen){
          const box=S.getEnemyLayoutBoxes(hit.before).find(b=>b.enemy.id===actor.id),muzzle=P.gunMuzzle(actor,box);
          A.spawnMuzzleFlash({scene:'combat',tag:'gunshot_muzzle_flash',sourceKey:actor.id,x:muzzle.x,y:muzzle.y,
            targetX:351,targetY:335,radius:20,durationMs:240});
          if(!reduced)A.spawnShake({scene:'combat',amplitudeX:3,amplitudeY:2,durationMs:130,frequency:22});
          shake(muzzle.x<351?1:-1,3.2,150);
          slash(hit.before,actor.id,'player',true,style,i);
        }
        defeat(hit.before,displayed);
      },!!hit.reply);
      if(hit.reply)event(list,when+94,()=>{
        const {before,after}=hit.reply;
        setView(after,true);
        // The host can finish spending block on already launched hits.
        // Keep that loss but never animate a fresh attack at a fallen actor.
        if(fallen)return;
        impact(before,after,actor.id,'player',false,true,'',i);
        impact(before,after,'player','player');
        audio('player_hit',before,after,{derived:true,deferDraw:true,deferOutcome:true});
        defeat(before,after);
      },true);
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
  function queueDiscard(list,at,step,moveHand){
    const {before,after}=step;
    const loss=before.referenceView?before.player.hp-after.player.hp:0;
    event(list,at,()=>{
      setView(after,moveHand);sequence.beat=null;
      audio('discard',before,after);
      if(!moveHand)S.feedbackEffects.hand(before,after,{});
      if(loss>0){
        const cards=before.combat.hand;
        const source=cards.length&&cards.every(c=>c.refKey==='INFECTION')
          ?cards[0].name+(cards.length>1?' ×'+cards.length:''):'回合末';
        flash('player',.5);
        notice('−'+loss+' 气血','player',after);
        notice(source,'player',after,'status',1,{dy:7,dx:10});
      }else if(!moveHand)cue('敌方行动');
    });
    return loss>0?(after.player.hp<=0?900:650):(moveHand?180:260);
  }
  function presentTurn(previous,next,trace) {
    const list=[];let time=0;
    const routes=previous.referenceView?endRoutes(previous,trace):null;
    G.audio?.playUiCue('turn');
    trace.forEach(step=>{
      const group=routes?.groups.get(step);
      if(group)time+=queueRoutes(list,time,group);
      const at=time;
      if(step.type==='discard') {
        time+=queueDiscard(list,at,step,false);return;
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
  // A trace identifies targets but has no per-slot source field. Show a slot only
  // when the pre-discard snapshots agree. Adjacent changes stay one group.
  function endRoutes(previous,trace){
    const slots=previous.referencePrepared?.queue,stop=trace.findIndex(s=>s.type==='discard');
    if(!slots?.length||stop<0)return null;
    const ticks=trace.slice(0,stop),end=trace[stop].after;
    const same=s=>s.referencePrepared?.queue.length===slots.length&&slots.every((o,i)=>s.referencePrepared.queue[i].type===o.type);
    if(!same(end)||ticks.some(t=>t.type!=='player'||!t.derived||!same(t.before)||!same(t.after)))return null;
    const strikes=slots.flatMap((o,i)=>o.type==='Lightning'&&o.passive>0?[i]:[]);
    if(strikes.length!==ticks.length)return null;
    const hits=new Map();
    for(const [j,t] of ticks.entries()){
      const a=enemy(t.before,t.actor),b=enemy(t.after,t.actor);
      if(!a||!b||a.hp-b.hp+(a.block||0)-(b.block||0)!==slots[strikes[j]].passive)return null;
      hits.set(t,[strikes[j]]);
    }
    const groups=new Map();let prior=previous,from=0;
    for(const t of [...ticks,trace[stop]]){
      const after=t.type==='discard'?end:t.before;
      const to=hits.get(t)?.[0]??slots.length;
      const frost=[],dark=[];let guard=0;
      for(let i=from;i<to;i++){
        const o=slots[i];
        if(o.type==='Frost'&&o.passive>0){guard+=o.passive;frost.push(i);}
        if(o.type==='Dark'&&after.referencePrepared.queue[i].stored>prior.referencePrepared.queue[i].stored)dark.push(i);
      }
      const guardVisible=guard>0&&after.player.block-prior.player.block===guard;
      const indices=guardVisible?[...frost,...dark]:dark;
      if(indices.length)groups.set(t,{indices,after,guard:guardVisible?guard:0});
      prior=t.after;from=to+1;
    }
    return {groups,hits};
  }
  function queueRoutes(list,at,group){
    const duration=310;
    event(list,at,()=>{
      beat('player','player','招路',90,duration);
      Object.assign(sequence.beat,{route:group.indices,weight:'derived'});
    });
    event(list,at+90,()=>{
      // Keep hand, status and loss on their own beats. Reveal only the recorded fields.
      const v=sequence.view;
      setView({...v,referencePrepared:group.after.referencePrepared,
        player:group.guard?{...v.player,block:group.after.player.block}:v.player});
      if(group.guard)notice('架势 +'+group.guard,'player',v,'block');
      audio('route_ready',v,sequence.view);
    });
    return duration;
  }
  // Reference rules provide exact ordered hit snapshots. Reuse the existing actors,
  // contact effects and audio; these beats never execute gameplay or spend a card.
  function presentReference(previous,next,trace,card,isEndTurn=false,throwCue=null) {
    const list=[];let time=0,confirmCard=true;
    const cardTemplate=card?previous.combat.cardLibrary[card.name]||card:null;
    if(isEndTurn)G.audio?.playUiCue('turn');
    const routes=isEndTurn?endRoutes(previous,trace):null;
    // Count only direct contacts from this card, never reactions or end-turn ticks.
    const strikeCount=cardTemplate&&!isEndTurn?trace.filter(s=>s.type==='player'&&!s.derived).length:0;
    let strikeIndex=0;
    for(let index=0;index<trace.length;index++){
      const step=trace[index];
      const group=routes?.groups.get(step);
      if(group)time+=queueRoutes(list,time,group);
      const at=time;
      if(step.type==='discard'){
        time+=queueDiscard(list,at,step,true);continue;
      }
      if(step.type!=='player'){
        const series=isEndTurn&&previous.referenceWuxia&&counterSeries(trace,index);
        if(series){
          time+=queueEnemy(list,at,series,true);
          index+=series.contacts.length*2-1;
          continue;
        }
        time+=step.type==='enemy'?queueEnemy(list,at,step,true):queueStatus(list,at,step);
        continue;
      }
      const target=step.actor,style=G.render.combatVfx?.profile(step.before,'player',cardTemplate)||'';
      const heavy=!step.derived&&(style==='heavy'||card?.damage>=18||card?.cost>=3);
      // Omnislice records one targeted hit followed by its spillover. Other
      // sweeps have only direct hits. Preserve separate swings and turn ticks.
      const spillover=cardTemplate?.refKey==='OMNISLICE';
      const contacts=[step],seen=new Set([target]);
      if(!isEndTurn&&!step.derived&&(spillover||cardTemplate?.cardTarget==='AllEnemies')){
        while(index+1<trace.length){
          const hit=trace[index+1];
          if(hit.type!=='player'||!!hit.derived!==spillover||seen.has(hit.actor))break;
          seen.add(hit.actor);contacts.push(hit);index++;
        }
      }
      const spacing=94,wave=spacing*(contacts.length-1),duration=(step.derived?310:heavy?434:347)+wave;
      const contact=step.derived?126:heavy?158:113,initial=confirmCard;
      confirmCard=false;
      event(list,at,()=>{
        setView(step.before,true);beat('player',target,card?.name||'出招',contact,duration,false,style);
        const b=sequence.beat;
        b.weight=step.derived?'derived':heavy?'heavy':'quick';
        b.route=routes?.hits.get(step);
        if(!isEndTurn&&!step.derived&&cardTemplate?.type==='attack'&&!reduced)
          Object.assign(b,{strike:true,refKey:cardTemplate.refKey,direction:facing('player',b),wave});
        // One released flask, even when its effect is reported once per target.
        if(!throwCue||initial)audio('player_windup',step.before,step.after,{cardTemplate,derived:step.derived,confirmCard:initial,throwCue});
      });
      contacts.forEach((hit,i)=>event(list,at+contact+spacing*i,()=>{
        if(i){setView(hit.before,true);sequence.beat.target=hit.actor;}
        setView(hit.after,true);
        // Contact, recoil, audio and HP share this event. Reactions and self
        // effects never borrow an active card's visual trail.
        if(sequence.beat?.strike&&!reduced&&!hit.derived){
          const from=enemy(hit.before,hit.actor),to=enemy(hit.after,hit.actor);
          if(from&&to&&(to.hp<from.hp||to.block<from.block))
            slash(hit.before,'player',hit.actor,false,style,i);
        }
        impact(hit.before,hit.after,hit.actor,'player',false,true,style,i);
        impact(hit.before,hit.after,'player','player');
        const direct=strikeCount&&!hit.derived;
        audio('player_hit',hit.before,hit.after,{cardTemplate,deferDraw:true,deferOutcome:true,throwCue,
          derived:hit.derived,contactIndex:direct?strikeIndex++:0,contactCount:direct?strikeCount:1,sweep:contacts.length>1});
        defeat(hit.before,hit.after);
      },contacts.length>1));
      time+=duration;
    }
    event(list,time,()=>{setView(next,true);sequence.beat=null;audio('outcome',previous,next);});
    start(previous,next,list,time+100);
    sequence.order=[...new Set(trace.filter(s=>s.type==='enemy').map(s=>s.enemy.id))];sequence.completed=[];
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
    let swept=false;
    while(sequence && sequence.cursor<sequence.events.length && sequence.events[sequence.cursor].at<=sequence.age) {
      const item=sequence.events[sequence.cursor];
      // At 2x or after a slow frame, give each target its own visible hit
      // and sound. Keep the next contact due without skipping ahead to outcome.
      if(item.sweepHit&&swept){sequence.age=item.at;break;}
      if(item.sweepHit)swept=true;
      sequence.cursor++;
      item.run();
    }
    if(sequence.age>=sequence.duration){
      const cardsMoving=state.referenceView&&Object.keys(A.getActiveCardMoveCardIds('combat')).length>0;
      if(!cardsMoving)sequence=null;
    }
  }
  // A planted figure and a short weight shift. The body releases after
  // first contact even if later contacts keep arriving across the formation.
  const cadence={
    // gather fraction, pull, reach, drop, lean (radians), settle time
    blade:[.44,3,5,4,.041,204], dirty:[.63,4,3,2,.028,166],
    iron:[.57,2,3,8,.035,249], combo:[.40,0,0,3,.046,148]
  };
  function strikeMotion(b,elapsed){
    const style=sequence.view.player.chosenStyle;
    const [wind,pull,reach,drop,lean,settle]=cadence[style]||cadence.blade;
    const heavy=b.weight==='heavy',hold=heavy?44:24,age=elapsed-b.contact;
    const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
    const phase=elapsed/b.contact,load=smooth(phase/wind),send=smooth((phase-wind)/(1-wind));
    const release=smooth((age-hold)/Math.min(settle,b.duration-b.contact-b.wave-hold));
    const follow=send*(1-release),gather=load*(1-send),k=heavy?1.13:1;
    return {x:b.direction*(reach*follow-pull*gather)*k,
      y:drop*(gather+follow*(style==='iron'?.62:.2)),
      tilt:b.direction*lean*(follow-.38*gather)*k,
      edge:send*(1-smooth(age/(heavy?121:86)))};
  }
  function getMotion(id) {
    const b=sequence?.beat;if(!b||b.actor!==id||reduced)return {x:0,y:0};
    const elapsed=sequence.age-b.start,progress=clamp(elapsed/b.contact);
    if(id==='player'&&sequence.view.referenceView){
      if(!b.strike)return {x:0,y:0};
      return strikeMotion(b,elapsed);
    }
    const smooth=motion=>{if(!b.fromMotion||elapsed>=60)return motion;const t=1-Math.pow(1-clamp(elapsed/60),3);return {x:b.fromMotion.x+(motion.x-b.fromMotion.x)*t,y:b.fromMotion.y+(motion.y-b.fromMotion.y)*t};};
    // A shot kicks the shooter back from the player (muzzle flash follows this offset in combatVfx).
    if(b.firearm){const a=elapsed-b.contact,kick=a<=0?0:a<45?a/45:Math.exp(-(a-45)/95);return smooth({x:-facing(id,b)*kick*11,y:-kick*2});}
    if(b.target===id)return smooth({x:0,y:-Math.sin(clamp(elapsed/b.duration)*Math.PI)*3});
    // Gather, then lunge hard toward the target and hold a beat at contact before drawing back.
    const direction=facing(id,b),windup=clamp(progress/.38),strike=clamp((progress-.38)/.62),heavy=b.attackStyle==='heavy',scale=id==='player'?1:.82,pull=(heavy?14:10)*scale,reach=(heavy?66:48)*scale;
    if(b.count>1&&elapsed>=b.contact){
      // Let each follow-up have its own release without resetting to idle between contacts.
      const u=(elapsed-b.contact)/b.spacing,hit=Math.min(b.count-1,Math.floor(u));
      const push=hit===b.count-1?Math.exp(-Math.max(0,u-hit-.12)*4.5):.55+.45*Math.cos((u-hit)*Math.PI*2);
      return {x:direction*reach*(hit===b.count-1?push:.4+.6*push),y:-4*push};
    }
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
    const fade=f.side&&!reduced?(f.heavy?108:76):f.duration;
    return {color:'#fff2dc',alpha:f.peak*Math.pow(1-clamp(f.age/fade),2),side:f.side};
  }
  function paintActor(ctx,id,frame,paint){
    const overlay=flashOverlay(id),W=G.render.woodcut;
    const draw=overlay&&W?.withFigureOverlay?()=>W.withFigureOverlay(overlay,paint):paint;
    const b=sequence?.beat,f=flashes.get(id);
    if(reduced){draw();return;}
    if(f?.side){
      const recoil=f.side*(f.heavy?.125:.041)*Math.pow(1-clamp(f.age/f.duration),2);
      const x=frame.x+frame.width/2,y=frame.y+frame.height*.88;
      ctx.save();ctx.translate(x,y);ctx.rotate(recoil);ctx.translate(-x,-y);draw();ctx.restore();return;
    }
    if(id==='player'&&b?.actor===id&&b.strike&&sequence.view.referenceView){
      const {tilt,edge}=strikeMotion(b,sequence.age-b.start);
      const x=frame.x+frame.width*.5,y=frame.y+frame.height*.76;
      ctx.save();ctx.translate(x,y);ctx.rotate(tilt);ctx.translate(-x,-y);
      // Catch a little reflected light on the leading sleeve, clipped by
      // the existing alpha matte. A real hit flash always has priority.
      if(!overlay&&edge>0&&W?.withFigureOverlay)
        W.withFigureOverlay({color:'#e8d1a0',alpha:.155*edge,side:-b.direction},paint);
      else draw();
      ctx.restore();return;
    }
    if(!b||b.actor!==id||b.firearm||(id==='player'&&sequence.view.referenceView)){draw();return;}
    const elapsed=sequence.age-b.start,t=clamp(elapsed/b.duration),direction=facing(id,b);
    const angle=Math.sin(t*Math.PI)*direction*.03;
    ctx.save();const x=frame.x+frame.width*.5,y=frame.y+frame.height*.95;
    ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1,1-Math.sin(t*Math.PI)*.008);ctx.translate(-x,-y);draw();ctx.restore();
  }
  function actorAlpha(id) {
    const b=sequence?.beat;return !b||b.actor===id||b.target===id?1:reduced?.87:.73;
  }
  function noticeText(ctx,n) {
    const progress=clamp(n.age/n.duration),pop=reduced?1:1+.24*Math.max(0,1-n.age/150);
    const size=Math.round((n.tone==='block'?17:n.tone==='status'?15:14)*pop);
    const y=n.y-(reduced?0:Math.sin(progress*Math.PI/2)*22);
    ctx.globalAlpha=Math.min(1,(1-progress)*3);
    ctx.font='600 '+size+'px "KGame Sans", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle={block:'#ced3be',quiet:'#aaa795',status:'#d6c398'}[n.tone]||'#e1ad98';
    ctx.shadowColor='#080908';ctx.shadowBlur=5;
    if(n.aboveEffects){ctx.strokeStyle='#120e09';ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeText(n.text,n.x,y);}
    ctx.fillText(n.text,n.x,y);
  }
  function render(ctx,state) {
    ctx.save();
    const b=sequence?.beat;
    if(b) {
      const actor=b.actor==='player'?null:enemy(state,b.actor);
      if(actor) {
        const box=S.getEnemyLayoutBoxes(state).find(box=>box.enemy.id===b.actor);
        if(box) {
          const mobile=!!window.KGAME_MOBILE;
          const a=mobile?G.render.mobileCombat.intentAnchor(box):{x:(box.baseX??box.x)+box.width/2,y:(box.baseY??box.y)+10};
          const r=P.intentRadius(mobile,box.referenceSlots>3||!!actor.refSide)+4;
          const t=sequence.age-b.start,hit=t-b.contact-(b.index||0)*(b.spacing||0);
          ctx.strokeStyle=hit>=0&&hit<105?'#fff1c5':'#e8b870';ctx.lineWidth=3;
          ctx.shadowColor='#321708';ctx.shadowBlur=5;
          ctx.beginPath();ctx.arc(a.x,a.y,r,0,Math.PI*2);ctx.stroke();
          if(b.count>1){
            // One short segment per contact, filled on the same beat as the HP change.
            const span=Math.PI*1.2/b.count;
            for(let i=0;i<b.count;i++){
              ctx.strokeStyle=i<(b.index||0)||(i===b.index&&hit>=0)?'#ffe3a4':'#876b47';
              const angle=Math.PI*.9+span*i;
              ctx.beginPath();ctx.arc(a.x,a.y,r+6,angle+.04,angle+span-.04);ctx.stroke();
            }
          }
        }
      }
    }
    notices.forEach(n=>{
      if(n.tone==='hurt'){if(!numberPass)hurtNumber(ctx,n);return;}
      if(!n.aboveEffects||!numberPass)noticeText(ctx,n);
    });ctx.restore();
  }
  // Hosts that draw contact effects after the scene (a falling foe dissolves there) call this last,
  // so damage figures stay above everything; without it they are drawn with the other readouts.
  let numberPass=false;
  function renderNumbers(ctx) {
    numberPass=true;
    for(const n of notices){
      if(n.tone==='hurt')hurtNumber(ctx,n);
      // In a pincer, guard fragments can cross the player's smaller readout.
      else if(n.aboveEffects){ctx.save();noticeText(ctx,n);ctx.restore();}
    }
  }
  // Large damage figure: one short settle as it lands (pressed down like a seal), a hold, then a slight
  // drift up and away from the blow while it fades. Reduced motion keeps the size and fade only.
  function hurtNumber(ctx,n) {
    // Drift follows the full life, so a number cut short by the next hit fades in place instead of jumping.
    const t=n.age,k=1-Math.pow(1-clamp(t/(n.life||n.duration)),2);
    const dx=reduced?0:n.side*8*k,dy=reduced?0:-10*k;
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
    activeRoutes:()=>sequence?.beat?.route,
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
