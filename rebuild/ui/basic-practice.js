/* Short exercises over the shared C# rules, separate from a journey save. */
window.KGameBasicPractice = hooks => {
  const layer=document.createElement('div');layer.id='basic-practice';layer.hidden=true;
  layer.innerHTML='<div class="practice-focus" hidden></div><svg class="practice-gesture" viewBox="0 0 1280 720" aria-hidden="true"></svg><section class="practice-coach" aria-label="基础练习"><small class="practice-progress"></small><h2></h2><p class="practice-body"></p><div class="practice-facts" aria-label="关键数值" hidden></div><p class="practice-result" role="status"></p><div class="practice-actions"></div></section><button class="practice-exit" type="button">退出练习</button>';
  hooks.shell.append(layer);
  if(hooks.returnLabel)layer.querySelector('.practice-exit').textContent=hooks.returnLabel;
  const panel=layer.querySelector('section'),title=panel.querySelector('h2'),body=panel.querySelector('.practice-body'),facts=panel.querySelector('.practice-facts'),result=panel.querySelector('.practice-result'),buttons=panel.querySelector('.practice-actions'),focus=layer.querySelector('.practice-focus'),gesture=layer.querySelector('svg');
  layer.querySelector('.practice-exit').onclick=hooks.exit;
  let model=null,stamp='',geometry='',featureFocus=null;
  function button(label,kind,value){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>hooks.command(kind,value);buttons.append(b);}
  function rich(node,text){node.replaceChildren();String(text).split(/\*\*(.*?)\*\*/g).forEach((part,i)=>{if(i%2){const key=document.createElement('strong');key.textContent=part;node.append(key);}else node.append(document.createTextNode(part));});}
  function figures(rows){
    facts.replaceChildren();facts.hidden=!rows.length;
    for(const row of rows){const cell=document.createElement('span');
      if(typeof row==='string'){cell.className='practice-operator';cell.textContent=row;}
      else{cell.className='practice-figure'+(row[2]?' '+row[2]:'');const label=document.createElement('span'),value=document.createElement('strong');label.textContent=row[0];value.textContent=row[1];cell.append(label,value);}
      facts.append(cell);
    }
  }
  function describe(v){
    const p=v.practice,c=v.combat;
    featureFocus=null;
    if(p.course){
      panel.setAttribute('aria-label','特色机制练习');
      const lesson=KGameFeatureLesson(v),progress=panel.querySelector('small');featureFocus=lesson.focus;
      progress.textContent=lesson.step+' / '+lesson.total;progress.setAttribute('aria-label','特色练习第'+lesson.step+'步，共'+lesson.total+'步');
      title.textContent=lesson.title;rich(body,lesson.text);figures(lesson.values);rich(result,lesson.note);result.hidden=!lesson.note;
      buttons.replaceChildren();for(const [label,kind,value]of lesson.buttons)button(kind==='finish'&&hooks.returnLabel?hooks.returnLabel:label,kind,value);
      layer.dataset.stage=p.stage;return;
    }
    const lessons={
      attack:[1,'攻击敌人','把第一张**攻击牌**拖向**敌人**。','出牌会**消耗体力**。'],
      block:[1,'挡住伤害','把**防御牌**向上拖出。','**架势**可以抵挡伤害。'],
      predict:[2,'会掉多少气血？','只扣**未挡住的伤害**。',p.answer>=0?'还有**3点伤害**未挡住。':''],
      end:[2,'结束回合','点右下角**结束回合**。','敌人行动后，恢复体力并抽牌。'],
      settled:[2,'实际结算','架势先挡伤，余下扣**气血**。','下回合**架势清零**。'],
      cycle:[3,'抽牌堆空了','点**结束回合**，观察牌堆。','手牌先进入**弃牌堆**。'],
      recycled:[3,'弃牌洗回再抽','**弃牌堆 → 抽牌堆 → 手牌**',''],
      challenge:[4,'自己试一回合','**不掉血**，并**打中敌人**。','出牌后，点**结束回合**。'],
      failed:[4,'再试一次','重新安排**攻击和防守**。',p.lost>0?'**攻9**，一张**架势5**不够。':'防住了，还要**击中敌人**。'],
      passed:[4,'达成目标','**防住了，也打中了。**',''],
      finish:[5,'击败剩余敌人','用**攻击牌**收尾。',''],
      loot:[5,'领取奖励','领取后，再选一张**新牌**。',''],
      reward:[5,'选一张新牌','点选**横挡推掌**，再确认带走。',''],
      next:[5,'新牌留下了','新牌会带进**后面的战斗**。','下一场直接发到手里，试一试。'],
      newcard:[5,'用出刚才的新牌','把**横挡推掌**拖向**敌人**。',''],
      done:[5,'基础练习完成','选一个**流派**，开始行程。','初次上手推荐**吹命刀**。']
    };
    const [step,heading,text,note]=lessons[p.stage];
    // Show figures only when this step asks the learner to reason about them.
    // Operation steps already have the card/HUD readout; duplicating it distracts.
    const values={
      predict:[['攻',c?.enemies[0]?.intent.damage], '−', ['架势',c?.block,'guard'], '=', ['掉血','?']],
      settled:[['攻',8], '−', ['架势',5,'guard'], '=', ['掉血',p.lost]],
      failed:[['掉血',p.lost,p.lost===0?'guard':''],['伤害',p.dealt,p.dealt>0?'guard':'']],
      next:[['牌组',p.beforeDeck],'→',['牌组',v.deck.length,'guard']]
    };
    const progress=panel.querySelector('small');progress.textContent=step+' / 5';progress.setAttribute('aria-label','基础练习第'+step+'步，共5步');title.textContent=heading;rich(body,text);figures(values[p.stage]||[]);rich(result,note);result.hidden=!note;
    buttons.replaceChildren();
    if(p.stage==='predict')for(const n of [0,3,8])button(n+' 点','answer',n);
    if(['settled','recycled','passed','next'].includes(p.stage))button(({settled:'看牌堆循环',recycled:'我来试一回合',passed:'继续收尾',next:'带进下一场'})[p.stage],'continue');
    if(p.stage==='failed')button('重试这一回合','retry');
    if(p.stage==='done'){button('选择流派入城','finish');button('从头再练','restart');}
    layer.dataset.stage=p.stage;
  }
  function position(){
    if(!model?.combat){focus.hidden=true;gesture.replaceChildren();return;}
    const stage=model.practice.stage, s=hooks.state();
    let box=null,to=null;
    if(['attack','block','newcard'].includes(stage)||featureFocus&&featureFocus!=='turn'&&featureFocus!=='prepared'){
      const index=model.actions.find(i=>i<model.combat.hand.length&&(featureFocus==='attack'||!featureFocus||model.combat.hand[i].key===featureFocus));
      box=G.scenes.combat.getHandLayoutBoxes(s).find(b=>b.index===index);
      if(box){const enemy=G.scenes.combat.getEnemyLayoutBoxes(s).find(e=>e.enemy.hp>0);to=stage==='block'||featureFocus&&model.combat.hand[index].target!=='AnyEnemy'?{x:470,y:390}:enemy?{x:enemy.x+enemy.width*.5,y:enemy.y+enemy.height*.45}:null;}
    }else if(['end','cycle'].includes(stage)||featureFocus==='turn')box=G.scenes.combat.debugGetLayout().endTurn;
    else if(featureFocus==='prepared'){const r=document.querySelector('#prepared-actions').getBoundingClientRect(),cr=hooks.canvas.getBoundingClientRect();box={x:(r.x-cr.x)*1280/cr.width,y:(r.y-cr.y)*720/cr.height,width:r.width*1280/cr.width,height:r.height*720/cr.height};}
    const key=JSON.stringify([stage,box?.x,box?.y,box?.width,box?.height,to]);if(key===geometry)return;geometry=key;
    focus.hidden=!box;gesture.replaceChildren();if(!box)return;
    Object.assign(focus.style,{left:box.x/12.8+'%',top:box.y/7.2+'%',width:box.width/12.8+'%',height:box.height/7.2+'%'});
    if(to){const from={x:box.x+box.width*.5,y:Math.min(675,box.y+45)},path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',`M ${from.x} ${from.y} Q ${(from.x+to.x)/2} ${Math.min(from.y,to.y)-70} ${to.x} ${to.y}`);gesture.append(path);const dot=document.createElementNS(path.namespaceURI,'circle');dot.setAttribute('r','9');const move=document.createElementNS(path.namespaceURI,'animateMotion');move.setAttribute('path',path.getAttribute('d'));move.setAttribute('dur','3s');move.setAttribute('repeatCount','indefinite');dot.append(move);gesture.append(dot);}
  }
  return {update(v,ready){model=v;layer.hidden=!v?.practice||!ready;if(layer.hidden)return;const key=v.id+':'+v.revision;if(key!==stamp){stamp=key;describe(v);}buttons.querySelectorAll('button').forEach(b=>b.disabled=!ready);position();},debug:()=>({stage:layer.dataset.stage,visible:!layer.hidden})};
};
