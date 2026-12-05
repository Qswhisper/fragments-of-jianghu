/* Presentation-only guidance over witnessed C# results. Never submits an action. */
(() => {
  'use strict';
  const RULES='kgame-wuxia-0.107.1-r8';
  const lessons=[
    {id:'intent',title:'看清来招',text:'敌人头顶显示下一步动作。「攻」「枪」下的数字表示伤害；3×2 是每次3点、连续两次。点敌人可细看。'},
    {id:'cost',title:'出招与体力',text:'牌面左上角是费用，左下角是剩余体力。攻击牌拖向敌人，自身招式向上拖出；也可先点牌，再点目标。'},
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
    let enabled=!!hooks.enabledByDefault,seen=new Set();
    try{const saved=JSON.parse(localStorage.getItem(key)||'null');if([1,2].includes(saved?.schema)&&typeof saved.enabled==='boolean'&&Array.isArray(saved.seen)){enabled=saved.enabled;seen=new Set(saved.seen.filter(id=>byId.has(id)));}}catch{}
    const layer=node('div','onboarding-layer');layer.id='onboarding-layer';layer.hidden=true;
    const focus=node('div','onboarding-focus');focus.setAttribute('aria-hidden','true');
    const panel=node('aside','onboarding-coach');panel.setAttribute('aria-label','行路提示');
    const heading=node('div','onboarding-heading'),title=node('h2'),close=node('button','onboarding-close','收起引导');close.type='button';close.title='关闭自动提示，可从行路手册重新开启';
    const body=node('p'),visual=node('div','onboarding-visual');body.setAttribute('aria-live','polite');heading.append(title,close);panel.append(heading,visual,body);layer.append(focus,panel);hooks.shell.append(layer);
    let model=null,runId='',combatKey='',played=0,active=null,feedback=null,geometry='',emptyDraw=false,preparedExplained=false;
    const persist=()=>{try{localStorage.setItem(key,JSON.stringify({schema:2,enabled,seen:[...seen]}));}catch{hooks.storageError?.();}};
    const remember=(...ids)=>{let changed=false;for(const id of ids)if(!seen.has(id)){seen.add(id);changed=true;}if(changed)persist();};
    const clear=()=>{active=null;layer.hidden=true;geometry='';};
    const eligible=()=>enabled&&model?.rules===RULES;
    function choose(){
      const state=hooks.getState(),c=model.combat;
      if(model.phase!=='Combat'||state?.scene!=='combat'||c?.selection)return null;
      if(feedback)return 'result';
      const selected=c.hand[hooks.selected?.()??-1];
      if(model.character==='regent'&&!seen.has('stars')&&selected&&(selected.starCost>0||selected.starX))return 'stars';
      if(!seen.has('cost'))return 'cost';
      if(model.character==='defect'&&!seen.has('prepared')&&seen.has('turn')&&c.prepared?.queue?.length)return 'prepared';
      const incoming=c.enemies.some(e=>e.hp>0&&e.intent.attacks),canBlock=c.hand.some((card,i)=>model.actions.includes(i)&&card.block>0);
      if(!seen.has('block')&&incoming&&canBlock&&played>0)return 'block';
      if(!seen.has('turn')&&played>0)return 'turn';
      if(model.character==='regent'&&!seen.has('stars')&&c.hand.some(card=>card.starCost>0||card.starX))return 'stars';
      if(!seen.has('shuffle')&&emptyDraw)return 'shuffle';
      return null;
    }
    function words(id){
      if(id==='result')return feedback;
      if(id==='cost'){
        const card=model.combat.hand[hooks.selected?.()??-1];
        if(card)return {title:'使出这一招',text:card.target==='AnyEnemy'?'拖向对手，松手出招。':'向上拖出，松手使招。'};
        return {title:'拖牌出招',text:'攻击牌拖向对手；自身招式向上拖出。'};
      }
      if(id==='block')return {title:'架势挡伤',text:'防御招式立起架势，抵挡这回合来招。'};
      if(id==='turn')return {title:'出手完毕，结束回合',text:'点右下角结束回合，无须用尽体力。'};
      const short={shuffle:'抽牌不足时，弃牌会洗回再抽。',stars:'先看余势费用，再拖牌出招。',prepared:'先入招路的招式，会先被激发。'};return {...byId.get(id),text:short[id]||byId.get(id)?.text};
    }
    const icons={enemy:'<path d="M12 4l8 7-8 17-8-17z"/><path d="M8 12h8M12 8v10"/>',shield:'<path d="M4 5l8-3 8 3v9c0 6-8 12-8 12S4 20 4 14z"/><path d="M8 13l3 3 6-7"/>',pile:'<path d="M5 2h16v22H5zM2 7v20h16"/>',turn:'<path d="M5 8a10 10 0 111 16M5 2v7h7"/>',star:'<path d="M12 1l3 8 8 1-6 6 2 9-7-5-7 5 2-9-6-6 8-1z"/>'};
    function badge(kind,label,value){const b=node('div','lesson-badge '+kind),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 26 30');svg.setAttribute('aria-hidden','true');svg.innerHTML=icons[kind]||icons.pile;b.append(svg,node('strong',null,String(value)),node('small',null,label));return b;}
    function figure(id){
      const f=node('div','lesson-figure lesson-'+id),c=model?.combat,hand=c?.hand||model?.deck||[],selected=hand[hooks.selected?.()??-1];
      const card=id==='block'?hand.find(x=>x.block>0):id==='stars'?(hand.find(x=>x.starCost>0||x.starX)||hand[0]):selected||hand.find(x=>x.target==='AnyEnemy')||hand[0];
      const arrow=()=>node('span','lesson-arrow','→');
      const sample=()=>{const wrap=node('div','lesson-sample');if(card)hooks.card(card,wrap);else wrap.append(badge('pile','招式','1'));return wrap;};
      if(id==='cost'||id==='block'||id==='stars'){
        f.append(sample(),arrow());
        if(id==='cost'){const enemy=c?.enemies.find(x=>x.hp>0);f.append(badge(card?.target==='AnyEnemy'?'enemy':'shield',card?.target==='AnyEnemy'?'拖向对手':'向上拖出',card?.target==='AnyEnemy'?(enemy?.intent?.attacks?'攻 '+enemy.intent.damage:'来招'):'↑'));}
        if(id==='block')f.append(badge('shield','增加架势','+'+(card?.block||5)));
        if(id==='stars')f.append(badge('star','余势费用',card?.starX?'X':card?.starCost||0));
        const cost=node('div','lesson-payment');cost.append(node('strong',null,(card?.cost===-1?'X':Math.max(0,card?.cost||0))+' 体力'),node('small',null,c?'牌左上角 · 现有 '+c.energy:'示例牌费'));f.append(cost);
      }else if(id==='result'){
        for(const part of (feedback?.text||'').replace(/[。；]$/,'').split('；')){const b=node('div','lesson-change'),m=part.match(/^([^\d]+)(.*)$/);b.append(node('small',null,m?.[1]||part),node('strong',null,(m?.[2]||'').replace('（与体力分开）','')));f.append(b);}
      }else if(id==='turn'){f.append(badge('turn','对手行动','结束'),arrow(),badge('pile','恢复体力 · 抽牌','新回合'));}
      else if(id==='shuffle'){f.append(badge('pile','弃牌堆',c?.discard?.length??'弃牌'),arrow(),badge('pile','洗回抽牌堆','抽取'));}
      else if(id==='prepared'){const q=c?.prepared?.queue||[];for(let i=0;i<Math.max(2,Math.min(3,q.length));i++){if(i)f.append(arrow());const b=node('div','lesson-queue');b.append(node('strong',null,String(i+1)),node('small',null,i===0?'先激发':i===1?'随后':'再后'));f.append(b);}}
      else if(id==='reward'){f.append(badge('pile','临阵所得','新招'),arrow(),badge('pile','收入牌组','以后抽到'));}
      else f.append(badge('enemy','下一步攻击','例：攻 6'),arrow(),badge('shield','提前应对','挡伤'));
      return f;
    }
    function target(id){
      if(model.phase!=='Combat')return null;
      const state=hooks.getState(),layout=G.scenes.combat.debugGetLayout();
      if(id==='turn')return layout.endTurn;
      if(id==='shuffle')return layout.drawPile;
      if(id==='block')return {x:45,y:470,width:205,height:82};
      if(id==='stars')return {x:40,y:465,width:250,height:105};
      if(id==='prepared'){
        const bar=document.querySelector('#prepared-actions');if(bar&&!bar.hidden){const r=bar.getBoundingClientRect(),c=hooks.canvas.getBoundingClientRect();return{x:(r.x-c.x)*1280/c.width,y:(r.y-c.y)*720/c.height,width:r.width*1280/c.width,height:r.height*720/c.height};}
      }
      if(id==='cost'){
        const enemy=G.scenes.combat.getEnemyLayoutBoxes(state).find(b=>b.enemy.hp>0);if(enemy){const a=window.KGAME_MOBILE?G.render.mobileCombat.intentAnchor(enemy):{x:enemy.x+enemy.width/2,y:enemy.y+10};return{x:a.x-31,y:Math.max(5,a.y-31),width:62,height:62};}
      }
      return null;
    }
    function position(){
      const c=hooks.canvas.getBoundingClientRect(),s=hooks.shell.getBoundingClientRect(),reward=model.phase==='CardReward';
      const width=Math.min(c.width*(reward?.285:.40),reward?350:500),left=c.x-s.x+c.width*.025,top=c.y-s.y+c.height*(reward?.16:.15);
      const b=target(active),stamp=JSON.stringify([left,top,width,b]);if(stamp===geometry)return;geometry=stamp;
      Object.assign(panel.style,{left:left+'px',top:top+'px',width:width+'px'});
      focus.hidden=!b;if(b)Object.assign(focus.style,{left:(c.x-s.x+b.x*c.width/1280)+'px',top:(c.y-s.y+b.y*c.height/720)+'px',width:b.width*c.width/1280+'px',height:b.height*c.height/720+'px'});
    }
    function observe(view,before=null,action=null){
      if(!view){model=null;feedback=null;clear();return;}
      if(view.id!==runId){runId=view.id;combatKey='';played=0;feedback=null;preparedExplained=false;clear();}
      model=view;
      const c=view.phase==='Combat'?view.combat:null,old=before?.phase==='Combat'?before.combat:null;
      if(c){const nextKey=view.act+':'+view.floor+':'+c.encounter;if(nextKey!==combatKey){combatKey=nextKey;played=0;feedback=null;clear();}}
      if(before&&Number.isInteger(action)&&eligible()){
        if(old&&!old.selection&&action>=0&&action<old.hand.length){
          const card=old.hand[action],gainedBlock=!!c&&c.block>old.block,firstCost=!seen.has('cost'),firstBlock=gainedBlock&&!seen.has('block'),firstStars=(card.starCost>0||card.starX)&&!seen.has('stars');played++;remember('intent','cost');
          if(gainedBlock)remember('block');if(card.starCost>0||card.starX)remember('stars');
          if(c){
            const oldQueue=JSON.stringify(old.prepared?.queue),newQueue=JSON.stringify(c.prepared?.queue),firstQueue=oldQueue!==newQueue&&view.character==='defect'&&!seen.has('prepared')&&preparedExplained;if(firstQueue)remember('prepared');
            const life=old.enemies.reduce((n,e)=>n+Math.max(0,e.hp),0)-c.enemies.reduce((n,e)=>n+Math.max(0,e.hp),0);
            const changes=['体力 '+old.energy+' → '+c.energy];if(firstStars)changes.push('余势 '+old.stars+' → '+c.stars+'（与体力分开）');if(c.block!==old.block)changes.push('架势 '+old.block+' → '+c.block);if(life>0)changes.push('对手气血减少 '+life);
            if(firstCost||firstBlock||firstStars||firstQueue)feedback={title:firstStars?'余势用于这一招':gainedBlock?'架势已立':'这一招已使出',text:changes.join('；')+'。',remaining:3,at:0};
          }
        }else if(old&&!old.selection&&action===old.hand.length){
          const firstTurn=!seen.has('turn');remember('turn');
          if(c){
            if(!seen.has('shuffle')&&old.draw.length===0&&old.discard.length>0&&c.draw.length>0){remember('shuffle');feedback={title:'弃牌洗回，再供抽取',text:'气血 '+old.hp+' → '+c.hp+'；体力 '+c.energy+'/'+c.maxEnergy+'，手牌 '+c.hand.length+' 张。',remaining:3.2,at:0};}
            else if(firstTurn)feedback={title:'又轮到你出招',text:'气血 '+old.hp+' → '+c.hp+'；体力 '+c.energy+'/'+c.maxEnergy+'，手牌 '+c.hand.length+' 张。',remaining:3.2,at:0};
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
      const cue=JSON.stringify([id,text.text,hooks.selected?.(),model.combat?.energy,model.combat?.hand.map(c=>c.id)]);if(panel.dataset.cue!==cue){panel.dataset.cue=cue;active=id;title.textContent=text.title;body.textContent=id==='result'?'':text.text;body.hidden=!body.textContent;visual.replaceChildren(figure(id));geometry='';}
      if(id==='prepared')preparedExplained=true;
      layer.dataset.lesson=id;layer.hidden=false;position();
    }
    function disable(){enabled=false;feedback=null;persist();clear();}
    close.onclick=disable;
    return {observe,update,figure,disable,enable(){enabled=true;persist();},rewardLead:canSkip=>enabled&&!seen.has('reward')?'最多选一式收入牌组，后续交锋有机会抽到。'+(canSkip?'也可本次不收。':''):'最多选择一张加入牌组。',guide:()=>hooks.guide(),restart(){enabled=true;seen=new Set();feedback=null;preparedExplained=false;clear();persist();},lessons:()=>lessons.map(l=>({...l,seen:seen.has(l.id)})),debug:()=>({key,enabled,seen:[...seen],active,played,visible:!layer.hidden,phase:model?.phase||null,emptyDraw,feedback:feedback?{title:feedback.title,text:feedback.text}:null})};
  };
})();
