/* Read-only projection of the shared C# queue. This module never resolves a rule. */
window.KGamePreparedActions = function({open}) {
  const strip=document.createElement('button');strip.id='prepared-actions';strip.type='button';strip.hidden=true;
  document.querySelector('#game-shell').append(strip);
  let current=null,words=null,fingerprint='';
  const plain=s=>String(s||'').replace(/\[\/?(?:blue|gold|red|green|purple|orange|pink|gray|grey|yellow|white)\]/gi,'');
  strip.onclick=()=>{if(current)open(current,words);};
  return {update(queue,copy,active){
    strip.hidden=!active||!queue;if(strip.hidden)return;
    current=queue;words=copy;const key=JSON.stringify(queue);if(key===fingerprint)return;fingerprint=key;
    strip.ariaLabel=plain(copy.helpTitle);strip.replaceChildren();
    const heading=document.createElement('span');heading.className='prepared-heading';
    heading.textContent=copy.queueLabel+' '+queue.queue.length+'/'+queue.capacity+' · '+copy.focusLabel+' '+queue.focus+' ↗';strip.append(heading);
    const marks=document.createElement('span');marks.className='prepared-marks';
    for(let i=0;i<queue.capacity;i++){
      const o=queue.queue[i],mark=document.createElement('span');mark.className='prepared-mark';
      mark.textContent=String(i+1).padStart(2,'0')+' '+(o?copy.orbs[o.type].name:copy.emptyLabel);
      if(o){const values=document.createElement('small');values.textContent=o.passive+' / '+o.evoke;mark.append(values);}
      marks.append(mark);
    }
    if(!queue.capacity){const empty=document.createElement('span');empty.textContent=copy.capacityLabel+' 0';marks.append(empty);}
    strip.append(marks);
  }};
};
