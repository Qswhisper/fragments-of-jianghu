/* Read-only rendering of the shared queue. The whole group opens the existing reader. */
window.KGamePreparedActions = function({open}) {
  const strip=document.createElement('button');
  strip.id='prepared-actions';strip.type='button';strip.hidden=true;
  strip.setAttribute('aria-haspopup','dialog');
  document.querySelector('#game-shell').append(strip);
  let current=null,words=null,fingerprint='';
  const part=(cls,text)=>{
    const n=document.createElement('span');n.className='prepared-'+cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  strip.onclick=()=>{if(current)open(current,words);};
  let lastLight='';
  function light(indices){
    const key=indices?.join(',')||'';
    if(lastLight===key)return;
    lastLight=key;
    strip.classList.toggle('playing',!!key);
    strip.querySelectorAll('.prepared-mark').forEach((m,i)=>m.classList.toggle('active',!!indices?.includes(i)));
  }
  return {update(queue,copy,active,centered=false,indices){
    strip.hidden=!active||!queue;if(strip.hidden)return;
    // In a pincer or a lesson the left flank already belongs to a foe or coach.
    if(strip.classList.contains('centered')!==!!centered)strip.classList.toggle('centered',!!centered);
    current=queue;words=copy;
    const key=JSON.stringify(queue);if(key===fingerprint){light(indices);return;}fingerprint=key;
    const {capacity,focus}=queue,used=queue.queue.length;
    const title=part('heading',copy.queueLabel);
    const order=[copy.helpTitle,'已布置 '+used+' 路，上限 '+capacity,copy.focusLabel+' '+focus];
    if(!capacity)title.append(part('limit',copy.capacityLabel+' 0'));
    if(focus)title.append(part('focus',copy.focusLabel+' '+(focus>0?'+':'')+focus));
    const marks=part('marks');
    strip.classList.toggle('wide',capacity>5||used>3||capacity===5&&used>2);
    strip.classList.toggle('extended',capacity>5);
    // Adjacent empty sockets are smaller than occupied slots and carry no redundant labels.
    const columns=Array.from({length:Math.min(5,capacity)},(_,i)=>i<used?'var(--slot)':'var(--rim)');
    marks.style.gridTemplateColumns=columns.join(' ');
    for(let i=0;i<capacity;i++){
      const o=queue.queue[i],mark=part('mark'),seal=part('seal');
      if(o){
        const def=copy.orbs[o.type],name=def.name;
        const icon=document.createElement('img');
        icon.alt='';icon.draggable=false;icon.src='assets/ui/prepared-20261214/'+o.type+'.webp';
        seal.append(icon);
        const early=o.type==='Plasma';
        const auto=part('auto',capacity>5?(early?'初':'末'):(early?'回初':'回末'));
        const evoke=part('evoke',capacity>5?'激':copy.evokeLabel);
        auto.append(part('value',(o.type==='Dark'?'+':'')+o.passive));
        evoke.append(part('value',o.evoke));
        mark.title=name+' · '+def.timing+' '+o.passive+' · '+copy.evokeLabel+' '+o.evoke;
        mark.append(seal,part('name',name),auto,evoke);
        order.push(name+'，'+def.timing+' '+o.passive+'，'+copy.evokeLabel+' '+o.evoke);
      }else{
        mark.classList.add('empty');mark.append(seal);
      }
      marks.append(mark);
    }
    strip.ariaLabel=order.join('。');
    strip.replaceChildren(title,marks);
    lastLight=null;light(indices);
  }};
};
