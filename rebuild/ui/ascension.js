 





window.KGameAscension=(()=>{
  'use strict';
  const numerals=['〇','一','二','三','四','五','六','七','八','九','十'];
  const none={name:'寻常行程',line:'不担缉令，照常送卷。'};
  const untried='尚未送成一趟，无缉令可担。';
  // One rule per level; levels stack, so N道缉令 carries every level up to N.
  const levels=[
    {name:'强敌四伏',line:'每程强敌路标由五处增至八处。'},
    {name:'带伤上路',line:'开局气血八成，暗桩只补所缺八成。'},
    {name:'盘缠吃紧',line:'战后所得铜钱约少四分之一。'},
    {name:'药囊减格',line:'药囊由三格减为两格。'},
    {name:'逃犯烙印',line:'开局多一张逃犯烙印，打不出，撤不掉。'},
    {name:'撤招加价',line:'黑市撤招一百文起，每回加五十文。'},
    {name:'奇招难求',line:'战后可选的稀有招式约少一半。'},
    {name:'皮糙肉厚',line:'各路对手气血更厚。'},
    {name:'出手更狠',line:'各路对手出手更狠，伤人更重。'},
    {name:'连闯两关',line:'末程关底连战两场，中间不领赏、不回血。'}
  ];
  const unlockLine={first:'追缉处下了缉令，下回可担。',more:'追缉处又添一令，下回可担。',topTitle:'十道俱破',top:'十道缉令之下，残卷仍已送达。'};
  const seamWords={big:'休想过江',small:'又一名头目领人杀到'};
  const max=10,clamp=n=>Math.max(0,Math.min(max,Number.isInteger(n)?n:0));
  const label=n=>(n=clamp(n))>0?numerals[n]+'道缉令':none.name;
  const level=n=>levels[clamp(n)-1]||null;
  // The style page: what the picker shows for the chosen level, given how far this style has been unlocked.
  function words(chosen,unlocked){
    if(clamp(unlocked)<1)return {label:none.name,name:'',line:untried,locked:true};
    const n=Math.min(clamp(chosen),clamp(unlocked)),l=level(n);
    return {label:label(n),name:l?.name||'',line:l?.line||none.line,locked:false};
  }
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  // 追缉报录: the warrants this run carries, listed under the pursuit head's tally.
  function pursuit(parent,n){
    n=clamp(n);if(!n||!parent)return;
    const box=el('details','pursuit-warrants');box.append(el('summary',null,'担'+numerals[n]+'道缉令'));
    const list=el('ol');levels.slice(0,n).forEach((l,i)=>{const item=el('li');item.append(el('b',null,numerals[i+1]+' · '+l.name),el('span',null,l.line));list.append(item);});
    box.append(list);parent.append(box);
  }
  // 此行账簿: the level under the style line and, when this win raised the unlock, a stamp naming the new warrant.
  function ledger(content,{level:n=0,won=false,raised=0}={}){
    const hero=content?.querySelector('.ledger-outcome'),style=hero?.querySelector('.ledger-style');if(!style)return null;
    n=clamp(n);raised=clamp(raised);
    if(n)style.after(el('div','ledger-warrant',label(n)));
    let note=null;
    if(won&&raised>n)note=['第'+numerals[raised]+'道缉令',raised===1?unlockLine.first:unlockLine.more];
    else if(won&&n===max)note=[unlockLine.topTitle,unlockLine.top];
    if(!note)return null;
    const stamp=el('div','ledger-unlock'+(raised>n?' fresh':''));stamp.setAttribute('role','status');
    const seal=el('span','ledger-unlock-seal','缉');seal.setAttribute('aria-hidden','true');
    const text=el('div');text.append(el('strong',null,note[0]),el('span',null,note[1]));stamp.append(seal,text);
    (hero.querySelector('.ledger-warrant')||style).after(stamp);
    return stamp;
  }
  // Level 10: the first final gate falls and the second walks straight in. A short ink veil with one line covers the
  // swap of enemies (the client would otherwise pop the new name plates in before their figures), then lifts.
  function secondGate(before,next){
    if(before?.phase!=='Combat'||next?.phase!=='Combat'||before.bossChain?.stage!==1||next.bossChain?.stage!==2)return null;
    const shell=document.querySelector('#game-shell');if(!shell)return null;
    const reduced=window.KGameSceneHandoff?.reduced?.()??matchMedia('(prefers-reduced-motion: reduce)').matches;
    const veil=el('div','ascension-seam');veil.setAttribute('role','status');
    const big=el('strong',null,seamWords.big),small=el('span',null,seamWords.small);veil.append(big,small);
    let skip=null,watchdog=0;const wait=ms=>new Promise(r=>{const t=setTimeout(r,ms);skip=()=>{clearTimeout(t);r();};});
    const dispose=()=>{clearTimeout(watchdog);removeEventListener('keydown',key,true);veil.remove();};
    veil.addEventListener('pointerdown',e=>{e.preventDefault();skip?.();});
    const key=e=>{if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();skip?.();}};
    return {
      // A failed step never reaches reveal(); the veil then lifts by itself.
      async cover(){shell.append(veil);addEventListener('keydown',key,true);watchdog=setTimeout(dispose,9000);
        if(reduced){veil.classList.add('on','still');return;}
        await new Promise(requestAnimationFrame);veil.classList.add('on');await wait(380);},
      async reveal(){
        veil.classList.add('words');await wait(reduced?900:1250);
        veil.classList.remove('on');veil.classList.add('off');await wait(reduced?0:420);dispose();}
    };
  }
  return {max,numeral:n=>numerals[clamp(n)],label,level,words,levels:levels.slice(),pursuit,ledger,secondGate};
})();
