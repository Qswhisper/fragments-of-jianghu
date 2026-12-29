/* Current-r8 reading aids. Never mutate a native rule view or saved run. */
(() => {
  'use strict';
  // r8 or later, as rules-version.js reads it.
  const palette={paper:{resource:'#123d52',attack:'#6d201e',guard:'#164a34',queue:'#43315d',status:'#5b4217',category:'#3c3f3b',debuff:'#672735',value:'#5e2c18'},dark:{resource:'#8ed0df',attack:'#f0a49a',guard:'#a3d0ad',queue:'#c7b7e8',status:'#e8cc8f',category:'#c7c7c2',debuff:'#e6aeb3',value:'#ead5a3'}};
  let words={terms:[],cards:{}},terms=[],pattern=/$^/g;
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
  const escape=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function configure(copy){
    words=copy;terms=[...(copy.terms||[])].sort((a,b)=>b.term.length-a.term.length);
    pattern=new RegExp(terms.map(t=>escape(t.term)).join('|')+'|[0-9]+(?:\\.[0-9]+)?','g');
  }
  function ranges(value,theme='paper'){
    const text=String(value||''),result=[];pattern.lastIndex=0;let match;
    while((match=pattern.exec(text))){
      const entry=terms.find(t=>t.term===match[0]),tone=entry?.tone||'value';
      const color=match[0]==='余势'?(theme==='paper'?'#63400c':'#edd097'):palette[theme][tone]||palette[theme].status;
      result.push({start:match.index,end:pattern.lastIndex,color,tone,term:entry?.term});
    }
    return result;
  }
  function rich(node,value){
    const text=String(value??'');let cursor=0;
    for(const r of ranges(text,'dark')){
      node.append(document.createTextNode(text.slice(cursor,r.start)));
      const strong=el('strong',text.slice(r.start,r.end),'reading-term reading-'+r.tone);
      if(r.term)strong.dataset.readingTerm=r.term;
      if(r.term==='余势')strong.classList.add('reading-stars');
      node.append(strong);cursor=r.end;
    }
    node.append(document.createTextNode(text.slice(cursor)));return node;
  }
  function paragraph(value,cls){return rich(el('p',null,cls),value);}
  function setup(body){body.classList.add('r8-reading');body.closest('dialog')?.classList.add('clarity-reading');}
  function block(section){const node=el('section',null,'reading-block');node.append(rich(el('h3'),section.title),paragraph(section.text));return node;}
  function definitions(body,value){
    const found=new Set(ranges(value).filter(r=>r.term).map(r=>r.term));
    if(found.has('压阵重手'))found.delete('主招');
    const chosen=words.terms.filter(t=>found.has(t.term));if(!chosen.length)return;
    const section=el('section',null,'reading-definitions'),list=el('dl');section.append(el('h3','本牌关键词'));
    for(const term of chosen){const row=el('div');row.append(rich(el('dt'),term.term),el('dd',term.text));list.append(row);}
    section.append(list);body.append(section);
  }
  function item(body,description){setup(body);for(const line of String(description||'').split('\n'))if(line.trim())body.append(paragraph(line));definitions(body,description);}
  function resource(body,combat,legacy){
    setup(body);
    body.append(paragraph('当前体力 '+combat.energy+' · 当前余势 '+combat.stars,'reading-current'));
    const grid=el('div',null,'reading-grid');for(const section of words.regent.sections)grid.append(block(section));body.append(grid);
    const blades=[...combat.hand,...combat.draw,...combat.discard,...combat.exhaust].filter(c=>c.key==='SOVEREIGN_BLADE');
    if(blades.length){
      const section=el('section',null,'reading-blades');section.append(el('h3','本场已有的主招'));
      blades.forEach(c=>section.append(paragraph(legacy.bladeLabel+' · 牌面伤害 '+c.damage+' · 本场整招加成 '+c.blade.growth+(c.blade.allEnemies?' · '+legacy.bladeAoELabel:'')+(c.blade.blockAfter?' · '+legacy.bladeBlockLabel:'')+' · 打出 '+(1+c.replay)+' 次')));
      body.append(section);
    }
  }
  function prepared(body,queue,legacy){
    setup(body);
    const copy=words.prepared,used=queue.queue.length;
    const top=el('div',null,'route-tally'),slots=el('div',null,'route-slots');
    top.append(el('span','已布置 '+used+' / '+queue.capacity+' 路'),slots);
    const focus=el('details',null,'route-focus');
    focus.append(el('summary','熟练 '+(queue.focus>0?'+':'')+queue.focus),paragraph(copy.focus));
    for(const section of copy.exceptions)focus.append(block(section));
    const grid=el('div',null,'prepared-list');
    const head=el('div',null,'route-labels');
    head.append(el('span','入列次序'),el('span','每回合自动发动'),el('span','激发后移出'));
    const describe=(text,n)=>{
      const line=el('p'),[left,right]=text.split('{value}');
      line.append(document.createTextNode(left),el('b',String(n)),document.createTextNode(right||''));
      return line;
    };
    for(let i=0;i<queue.capacity;i++){
      const orb=queue.queue[i],socket=el('span',null,'route-socket');
      if(orb)socket.classList.add('filled');
      else{socket.classList.add('prepared-detail');socket.title=legacy.emptyLabel;socket.dataset.order=String(i+1);}
      slots.append(socket);
      if(!orb)continue;
      const part=el('section',null,'prepared-detail route-row'),wording=copy.orbs[orb.type];
      part.dataset.order=String(i+1);part.dataset.passive=String(orb.passive);part.dataset.evoke=String(orb.evoke);
      const name=el('h3'),img=el('img');img.alt='';img.src='assets/ui/prepared-20261214/'+orb.type+'.webp';
      name.append(img,el('span',legacy.orbs[orb.type].name));
      if(!i)name.append(el('small','先入'));
      const auto=el('div',null,'route-auto'),evoke=el('div',null,'route-evoke');
      const passive=orb.type==='Dark'?'蓄伤增加 {value} 点':wording.passiveText;
      auto.append(el('small',wording.timing==='回合开始'?'回初':'回末'),describe(passive,orb.passive));
      evoke.append(describe(wording.evokeText,orb.evoke));
      part.append(name,auto,evoke);grid.append(part);
    }
    body.append(top,focus);
    if(used)body.append(head,grid);
    else body.append(el('p',queue.capacity?'尚未布招，先入的一路会排在最前。':'暂无可用的招路位置。','route-empty'));
    const basics=el('details',null,'route-explain');
    basics.append(el('summary','布置、自动发动与激发'));
    for(const section of copy.sections)basics.append(block(section));
    body.append(basics);
  }
  window.KGameReadingClarity={configure,active:rules=>!!window.KGameRules?.modern(rules),ranges,rich,item,definitions,resource,prepared,getCopy:()=>structuredClone(words),palette};
})();
