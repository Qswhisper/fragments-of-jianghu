/* Human-selected street composition and Song typography. Presentation only. */
G.render.stylePreparation=(()=>{
  'use strict';
  const W=1672,H=941,paths={base:'assets/journey/entry-20261116/street-preparation-tone-c.png',wood:'assets/ui/combat_panel_rotten_wood_plank_gpt4ovip_01.png'};
  const layout={title:{x:1118,y:148},subtitle:{x:1124,y:204},rows:[{x:1109,y:239,w:465,h:76,center:277},{x:1109,y:326,w:465,h:76,center:364},{x:1109,y:413,w:465,h:76,center:451},{x:1109,y:506,w:465,h:76,center:544}],description:{x:1127,y:625,w:490,h:82,lineHeight:32},primary:{x:1170,y:800,w:362,h:82},loadout:{x:1160,y:723,w:182,h:60},seed:{x:1393,y:723,w:158,h:60},back:{x:57,y:48,w:146,h:60}};
 


  const compact={title:{x:1118,y:136},subtitle:{x:1124,y:190},rows:[{x:1109,y:222,w:465,h:66,center:255},{x:1109,y:294,w:465,h:66,center:327},{x:1109,y:366,w:465,h:66,center:399},{x:1109,y:438,w:465,h:66,center:471}],description:{x:1127,y:528,w:490,h:76,lineHeight:32},warrant:{x:1109,y:620,w:465,h:56,center:648},warrantLine:{y:694},less:{x:1109,y:606,w:112,h:98},more:{x:1462,y:606,w:112,h:98},primary:layout.primary,loadout:layout.loadout,seed:layout.seed,back:layout.back};
  let active=layout;
  // Complete contiguous excerpts from the existing profession introductions.
  const copy={ironclad:['曾为北地镖师，习外门硬功，','持重刃正面对敌。'],silent:['出身市井暗巷，擅寸铁与药粉，','借取舍周旋换取先机。'],regent:['镖局硬功之底，借余势衔接整招，','以压阵重手制敌。'],defect:['拳掌肘膝随势而发，在快手、护架、','蓄重、调息与扫打之间轮转应敌。']};
  const colour={text:'#e6dcc8',selected:'#f2e7ce',muted:'#c1b69f',body:'#d6cbb6',red:'#a94d40'};
  let current=null,pending=0,observer=null,background=null,debugState=null;
  addEventListener('resize',()=>{if(current)request();});
  function stop(){cancelAnimationFrame(pending);pending=0;observer?.disconnect();observer=null;if(current){current.entry.classList.remove('street-preparation');delete current.entry.dataset.artReady;}current=null;}
  function drawText(ctx,value,x,y,{family='KGame Song',size=23,minimum=12.5,weight=400,tint=colour.text,align='left',tracking=0,sample=value}={}){
    size=Math.max(size,minimum/current.ratio);ctx.font=weight+' '+size+'px "'+family+'"';ctx.textBaseline='alphabetic';ctx.textAlign='left';
    const m=ctx.measureText(sample),baseline=y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,chars=[...value];
    const width=chars.reduce((n,ch)=>n+ctx.measureText(ch).width,0)+Math.max(0,chars.length-1)*tracking;
    if(align==='center')x-=width/2;ctx.fillStyle=tint;ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=2;ctx.shadowOffsetY=1;
    for(const ch of chars){ctx.fillText(ch,x,baseline);x+=ctx.measureText(ch).width+tracking;}ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    return {width,sourceSize:size,cssSize:size*current.ratio,inkHeight:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent};
  }
  function cover(ctx,image,x,y,w,h){const k=Math.max(w/image.width,h/image.height),sw=w/k,sh=h/k;ctx.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,x,y,w,h);}
  function request(){cancelAnimationFrame(pending);pending=requestAnimationFrame(paint);}
  function paint(){
    pending=0;const c=current;if(!c||!c.entry.isConnected||c.entry.hidden)return;
    const assets=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,G.render.assets.getImageEntry(p)]));
    if(Object.values(assets).some(e=>!e.loaded)||!G.fonts.settled){request();return;}
    if(!background){background=document.createElement('canvas');background.width=W;background.height=H;const b=background.getContext('2d');b.drawImage(assets.base.image,0,0,W,H);}
    const rect=c.canvas.getBoundingClientRect();c.ratio=rect.width/W;const ctx=c.canvas.getContext('2d'),s=1280/W;
    ctx.save();ctx.setTransform(c.canvas.width/1280,0,0,c.canvas.height/720,0,0);ctx.fillStyle='#101112';ctx.fillRect(0,0,1280,720);
 

    G.render.worldViewport?.begin({scene:'entry',entry:'styles'});
    const wide=!!G.render.worldViewport?.cover(ctx,paths.base,assets.base.image,0,0,1280,720,{});
    ctx.translate(0,(720-H*s)/2);ctx.scale(s,s);if(!wide)ctx.drawImage(background,0,0);
    function layer(name,painter,index=0){
      const alpha=window.KGameEntryMotion?.styleAlpha(name,index)??1;
      ctx.save();ctx.globalAlpha*=alpha;
      try{return painter();}finally{ctx.restore();}
    }
    const title=layer('heading',()=>{
      const metric=drawText(ctx,'选择流派',active.title.x,active.title.y,{size:48,minimum:26,weight:600,tracking:2});
      drawText(ctx,'流派与起手招式',active.subtitle.x,active.subtitle.y,{size:22,minimum:12.5,tint:colour.muted,tracking:2});
      return metric;
    });
    const names=[];
    c.options.forEach((o,i)=>layer('row',()=>{const g=active.rows[i],selected=o.id===c.selected;
      if(selected)layer('selection',()=>{const shade=ctx.createLinearGradient(g.x,0,g.x+g.w,0);shade.addColorStop(0,'rgba(5,5,4,.47)');shade.addColorStop(.72,'rgba(5,5,4,.22)');shade.addColorStop(1,'rgba(5,5,4,0)');ctx.fillStyle=shade;ctx.fillRect(g.x,g.y,g.w,g.h);const edge=ctx.createLinearGradient(g.x,0,g.x+g.w,0);edge.addColorStop(0,'rgba(154,136,106,.25)');edge.addColorStop(1,'rgba(154,136,106,0)');ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(g.x,g.y+.5);ctx.lineTo(g.x+g.w,g.y+.5);ctx.moveTo(g.x,g.y+g.h-.5);ctx.lineTo(g.x+g.w,g.y+g.h-.5);ctx.stroke();ctx.fillStyle=colour.red;ctx.fillRect(g.x,g.center-20,5,40);},i);
      else if(c.hover===o.id){ctx.fillStyle='rgba(226,208,173,.045)';ctx.fillRect(g.x,g.y,g.w,g.h);}
      drawText(ctx,String(i+1).padStart(2,'0'),1127,g.center,{size:23,minimum:12,tint:selected?colour.selected:colour.muted,sample:'0123456789'});
      if(o.id==='ironclad')drawText(ctx,'初学推荐',1460,g.center,{size:19,minimum:11,tint:colour.muted});
      names.push(drawText(ctx,o.name,1181,g.center,{size:42,minimum:22,weight:selected?600:500,tint:selected?colour.selected:colour.text,tracking:2.4,sample:'吹命刀下三滥外家横练贴身短打'}));
    },i));
    const selected=c.options.find(o=>o.id===c.selected),lines=copy[c.selected]||[selected.description.split('。')[0]+'。'],d=active.description,body=[];
    const size=Math.max(23,12.5/c.ratio),lineHeight=Math.max(d.lineHeight,18.5/c.ratio);
    layer('description',()=>lines.forEach((line,i)=>{ctx.font='400 '+size+'px "KGame Song"';const m=ctx.measureText(line),top=d.y+i*lineHeight;ctx.fillStyle=colour.body;ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=2;ctx.fillText(line,d.x,top+m.actualBoundingBoxAscent);ctx.shadowBlur=0;body.push({text:line,width:m.width,top,bottom:top+m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,cssSize:size*c.ratio});}));
    // The warrant picker: ‹ 三道缉令 · 盘缠吃紧 › and the rule it adds. Arrows only where there is a step to take.
    const warrant=c.ascension?layer('description',()=>{
      const a=c.ascension,w=a.words,g=active.warrant,cx=g.x+g.w/2;
      ctx.strokeStyle='rgba(171,151,117,.22)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(g.x+18,g.y-9.5);ctx.lineTo(g.x+g.w-18,g.y-9.5);ctx.stroke();
      const chevron=(key,dir,box)=>{const enabled=dir<0?a.level>0:a.level<a.unlocked;if(w.locked)return;
        const x=box.x+box.w/2+(dir<0?-14:14),y=g.center,hover=c.hover===key,down=c.down===key,k=Math.max(1,9/(12*current.ratio));
        if(enabled&&(hover||down)){ctx.fillStyle=down?'rgba(0,0,0,.26)':'rgba(214,198,166,.06)';ctx.fillRect(box.x,g.y,box.w,g.h);}
        ctx.strokeStyle=!enabled?'rgba(193,182,159,.2)':hover?colour.selected:colour.muted;ctx.lineWidth=2.2*k;ctx.lineCap='round';ctx.lineJoin='round';
        ctx.beginPath();ctx.moveTo(x-dir*7*k,y-12*k);ctx.lineTo(x+dir*5*k,y);ctx.lineTo(x-dir*7*k,y+12*k);ctx.stroke();};
      chevron('less',-1,active.less);chevron('more',1,active.more);
      const sizeA=Math.max(27,13.5/current.ratio),sizeB=Math.max(23,12.5/current.ratio);
      ctx.font='600 '+sizeA+'px "KGame Song"';const wa=ctx.measureText(w.label).width+2*[...w.label].length;
      const tail=w.name?' · '+w.name:'';ctx.font='400 '+sizeB+'px "KGame Song"';const wb=tail?ctx.measureText(tail).width:0;
      const x0=cx-(wa+wb)/2,head=drawText(ctx,w.label,x0,g.center,{size:27,minimum:13.5,weight:600,tint:w.locked||!a.level?colour.muted:colour.selected,tracking:2,sample:'缉令寻常'});
      if(tail)drawText(ctx,tail,x0+wa,g.center,{size:23,minimum:12.5,tint:colour.muted,sample:'缉令寻常'});
      const line=drawText(ctx,w.line,cx,active.warrantLine.y,{size:20,minimum:11.5,tint:w.locked?colour.muted:colour.body,align:'center'});
      return {label:w.label,name:w.name,line:w.line,level:a.level,unlocked:a.unlocked,head,lineWidth:line.width};
    }):null;
    function secondary(label,g,key){const hover=c.hover===key,down=c.down===key;if(hover||down){ctx.fillStyle=down?'rgba(0,0,0,.28)':'rgba(214,198,166,.055)';ctx.fillRect(g.x,g.y,g.w,g.h);}drawText(ctx,label,g.x+g.w/2,g.y+g.h/2+(down?1:0),{family:'KGame Sans',size:24,minimum:13,weight:500,tint:hover?colour.selected:colour.muted,align:'center'});}
    layer('tools',()=>{secondary('起手招式 ↗',active.loadout,'loadout');secondary('行程种子',active.seed,'seed');ctx.strokeStyle='rgba(171,151,117,.28)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(1360,733);ctx.lineTo(1360,768);ctx.stroke();});
    layer('start',()=>{const p=active.primary,pressed=c.down==='start',hover=c.hover==='start';ctx.fillStyle='#0b0a09';ctx.fillRect(p.x-1,p.y-1,p.w+2,p.h+2);cover(ctx,assets.wood.image,p.x,p.y,p.w,p.h);ctx.fillStyle=pressed?'rgba(8,7,6,.85)':hover?'rgba(8,7,6,.68)':'rgba(8,7,6,.77)';ctx.fillRect(p.x,p.y,p.w,p.h);ctx.strokeStyle=hover?'rgba(203,180,139,.62)':'rgba(170,147,108,.30)';ctx.lineWidth=1.2;ctx.strokeRect(p.x+.6,p.y+.6,p.w-1.2,p.h-1.2);ctx.strokeStyle='rgba(195,171,133,.08)';ctx.lineWidth=1;ctx.strokeRect(p.x+5.5,p.y+5.5,p.w-11,p.h-11);if(pressed){ctx.fillStyle='rgba(0,0,0,.34)';ctx.fillRect(p.x+1,p.y+1,p.w-2,6);}
    drawText(ctx,'入城',p.x+p.w/2,p.y+p.h/2+(pressed?1.5:0),{family:'KGame Sans',size:42,minimum:25,weight:650,tint:colour.selected,align:'center',tracking:6});});
    layer('back',()=>secondary('← 返回',active.back,'back'));ctx.restore();
    c.entry.dataset.artReady='true';debugState={renderer:'street-preparation',selected:c.selected,assets:paths,fontsLoaded:G.fonts.loaded,layout:active,title,names,description:body,warrant,canvas:{width:c.canvas.width,height:c.canvas.height,cssWidth:rect.width,cssHeight:rect.height},hover:c.hover,down:c.down};
  }
  function hit(c,g,label,cls,key,fn){const b=document.createElement('button');b.type='button';b.className='preparation-hit '+cls;b.setAttribute('aria-label',label);b.textContent=label;Object.assign(b.style,{left:g.x/W*100+'%',top:g.y/H*100+'%',width:g.w/W*100+'%',height:g.h/H*100+'%'});for(const [event,value] of [['pointerenter',key],['pointerleave',null]])b.addEventListener(event,()=>{c.hover=value;c.down=null;request();});b.addEventListener('pointerdown',()=>{c.down=key;request();});for(const event of ['pointerup','pointercancel','blur'])b.addEventListener(event,()=>{c.down=null;request();});b.addEventListener('click',fn);c.entry.append(b);return b;}
  function show(args){
    stop();const entry=document.querySelector('#entry-ui'),canvas=document.querySelector('#game-canvas'),shell=document.querySelector('#game-shell');entry.hidden=false;entry.replaceChildren();entry.className='cinematic-entry reference-styles street-preparation';entry.dataset.artReady='false';Object.assign(entry.style,{inset:'0',width:'100%',height:'100%'});shell.dataset.entry='styles';
    active=args.ascension?compact:layout;
    const c=current={...args,entry,canvas,ratio:canvas.getBoundingClientRect().width/W,hover:null,down:null};
    args.options.forEach((o,i)=>{const b=hit(c,active.rows[i],o.name,'entry-school'+(o.id===args.selected?' selected':''),o.id,()=>args.select(o.id));b.dataset.style=o.id;b.setAttribute('aria-pressed',String(o.id===args.selected));b.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();args.select(args.options[(i+(e.key==='ArrowDown'?1:args.options.length-1))%args.options.length].id,true);}};});
    const detail=document.createElement('p');detail.className='preparation-accessible';detail.textContent=(copy[args.selected]||[args.options.find(o=>o.id===args.selected).description]).join('');detail.id='style-preparation-description';detail.setAttribute('aria-live','polite');entry.append(detail);
    const a=args.ascension;
    if(a){
      const said=document.createElement('p');said.className='preparation-accessible';said.id='style-preparation-warrant';said.setAttribute('aria-live','polite');said.textContent=a.words.label+(a.words.name?'：'+a.words.name+'。':'。')+a.words.line;entry.append(said);
      if(!a.words.locked)for(const [g,label,cls,key,dir] of [[active.less,'少担一道缉令','entry-warrant-less','less',-1],[active.more,'多担一道缉令','entry-warrant-more','more',1]]){
        const b=hit(c,g,label,cls,key,()=>a.change(dir));b.disabled=dir<0?a.level<=0:a.level>=a.unlocked;b.setAttribute('aria-describedby','style-preparation-warrant');
        b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();a.change(e.key==='ArrowLeft'?-1:1,true);}};}
    }
    for(const [g,label,cls,key,fn] of [[active.loadout,'起手招式','entry-loadout','loadout',args.loadout],[active.seed,'行程种子','entry-seed','seed',args.seed],[active.primary,'入城','entry-start','start',args.start],[active.back,'返回','entry-back','back',args.back]])hit(c,g,label,cls,key,fn);
    observer=new ResizeObserver(request);observer.observe(shell);G.fonts.ready.then(request);paint();
  }
  async function prepare(){await Promise.allSettled([...Object.values(paths).map(p=>G.render.assets.getImageEntry(p).image.decode()),G.fonts.ready]);}
  return {show,stop,prepare,debug:()=>debugState,repaint(){cancelAnimationFrame(pending);paint();}};
})();
