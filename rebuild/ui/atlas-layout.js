/* Presentation of the reference graph on the original atlas. No game RNG,
   node types, edges or saved coordinates are changed. Adjacent pages share a row. */
G.render.referenceAtlas = (() => {
  const stride=4, levels=[620,505,389,278,152];
  const key=n=>n.x+':'+n.y;
  function hash(s){let n=2166136261;for(const c of s)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}
  function positions(nodes,act){
    const incoming=new Map();
    for(const n of nodes)for(const e of n.edges){const k=key(e);if(!incoming.has(k))incoming.set(k,[]);incoming.get(k).push(n.x);}
    const rows=new Map();
    for(const n of nodes){if(!rows.has(n.y))rows.set(n.y,[]);rows.get(n.y).push(n);}
    const result=new Map();
    for(const [row,group] of rows){
      group.sort((a,b)=>a.x-b.x);
      // Follow each branch's neighbours, with a broad changing sweep across the
      // painted geography. The logical lanes are not visible grid columns.
      const sweep=34*Math.sin(row*.89+act*.7),spread=1+.07*Math.cos(row*.73+act);
      const points=group.map(n=>{
        const neighbours=[...(incoming.get(key(n))||[]),...n.edges.map(e=>e.x)];
        const mean=neighbours.length?neighbours.reduce((a,b)=>a+b,0)/neighbours.length:n.x;
        const lane=n.x*.76+mean*.24;
        return {node:n,x:802+(lane-3)*124*spread+sweep+(hash(act+':'+key(n))%23-11)};
      });
      // Preserve route order and enough paper/touch space even on a six-way row.
      for(let i=0;i<points.length;i++)points[i].x=Math.max(i?points[i-1].x+110:405,points[i].x);
      if(points.at(-1).x>1190){points.at(-1).x=1190;for(let i=points.length-2;i>=0;i--)points[i].x=Math.min(points[i].x,points[i+1].x-110);}
      for(const p of points)result.set(key(p.node),{x:Math.round(p.x),dy:hash(key(p.node)+':'+act)%15-7});
    }
    return result;
  }
  function page(nodes,act,index,all=positions(nodes,act)){
    const first=index*stride,last=Math.min(first+stride,Math.max(...nodes.map(n=>n.y))),span=Math.max(1,last-first);
    return nodes.filter(n=>n.y>=first&&n.y<=first+stride).map(n=>{
      const p=all.get(key(n)),t=(n.y-first)*stride/span,lo=Math.floor(t),hi=Math.min(stride,lo+1);
      return {...n,screenX:p.x,screenY:levels[lo]+(levels[hi]-levels[lo])*(t-lo)+p.dy};
    });
  }
  const categories={
    1:['street','交锋'],2:['elite','强敌'],3:['rest','破庙'],4:['shop','黑市'],
    5:['event','藏物','cache'],6:['gate','关底'],7:['event','奇遇','chance'],8:['event','会面','meeting']
  };
  function direction(i,total){
    if(total===1)return '此路';
    if(i===0)return '左路';
    if(i===total-1)return '右路';
    if(total===3)return '中路';
    return '左起第 '+(i+1)+' 路';
  }
  // Follow public edges up to the first junction. A question mark stays a
  // question mark; room contents, future opponents and rewards are not inputs.
  function trail(first,graph){
    const path=[];
    let point=first;
    while(point){
      path.push(point.id);
      if(point.nextIds.length>1)return {path,fork:point.id,line:'第 '+point.tier+' 站后可改道'};
      if(point.type==='gate')return {path,fork:null,line:'沿途再无岔口'};
      const next=graph.get(point.nextIds[0]);
      if(!next||next.tier<=point.tier)break;
      point=next;
    }
    return {path,fork:null,line:''};
  }
  const departures=(v,readOnly)=>readOnly?(v.routePlan?.destinations||[]):v.routes.filter(r=>r.x!=null&&v.actions.includes(r.action));
  // A single dispatch describes the next elite only. Begin with the actual
  // destinations (including any relic-assisted move), then follow public
  // lines up to the first marked post on each path. Never roll a ? room.
  function nextPosts(v,routes=departures(v,false)){
    const graph=new Map(v.map.map(n=>[key(n),n]));
    const ahead=new Set(routes.map(key)),posts=new Set();
    for(const id of ahead){
      const n=graph.get(id);if(!n)continue;
      if(n.type===2){posts.add(id);continue;}
      for(const e of n.edges)ahead.add(key(e));
    }
    return posts;
  }
  function plan(v,{lead='',firstFight=null,visited=[],pursuit=null,order=null,guardians='',readOnly=false}={}){
    const points=positions(v.map,v.act),here=key(v.position),maxRow=Math.max(...v.map.map(n=>n.y));
    const pages=Math.max(1,Math.ceil(maxRow/stride));
    const routes=departures(v,readOnly),posts=pursuit?nextPosts(v,routes):new Set();
    const currentPage=Math.min(pages-1,Math.floor(Math.max(0,(routes[0]?.y??v.position.y)-1)/stride));
    const choices=new Set(routes.map(key)),passed=new Set(visited);
    const descriptions={5:'查看途中藏物。',8:'查看本程会面与选择。',...(guardians?{6:guardians}:{})};
    const graph=new Map();
    for(const raw of v.map){
      const [type,label,mark]=categories[raw.type]||categories[7];
      const id=key(raw),row=v.map.filter(r=>r.y===raw.y).sort((a,b)=>a.x-b.x);
      const side=direction(row.findIndex(r=>r.x===raw.x),row.length);
      const status=choices.has(id)?(readOnly?'下一站可达':'可达'):id===here?'当前所在':passed.has(id)?'已经走过':'尚不可达';
      const caption=label+' · 第 '+raw.y+' 站 · '+side+' · '+status+(raw.spoilsMark?' · 暗图藏银':'');
      const n={id,tier:raw.y,type,referenceLabel:label,referenceMark:mark,referenceCaption:caption,
        referenceDescription:posts.has(id)?pursuit:raw.type===1&&raw.y===1?firstFight:descriptions[raw.type],
        referencePursuit:posts.has(id),referenceSpoilsMark:raw.spoilsMark===true,
        nextIds:raw.edges.map(key)};
      if(!readOnly)n.action=routes.find(r=>r.x===raw.x&&r.y===raw.y)?.action;
      if(choices.has(id)){
        const left=v.routePlan?.destinations?.find(p=>key(p)===id)?.bootsLeft;
        if(Number.isInteger(left)){
          n.referenceTravelLabel=left===0?'快靴改道 · 最后一次':'快靴改道 · 用后余'+left+'次';
          n.referenceTravelCost='要用一次飞毛快靴，用后还剩 '+left+' 次。';
        }
      }
      graph.set(id,n);
    }
    const trails=new Map([...graph.values()].filter(n=>n.id!==here&&!passed.has(n.id)||choices.has(n.id)).map(n=>[n.id,trail(n,graph)]));
    const goal=[lead,guardians].filter(Boolean).join('\n');
    function project(index,selected=null){
      // A live travel action is possible only while its occupied point is
      // visible on this page. Projecting an earlier selection never travels.
      const preview=graph.has(selected)?selected:null;
      const trace=trails.get(preview);
      const nodes=page(v.map,v.act,index,points).map(raw=>{
        const n=graph.get(key(raw));
        return {...n,x:raw.screenX,y:raw.screenY,referenceFork:trails.get(n.id)?.line||''};
      });
      const pin=graph.get(preview);
      return {actNumber:v.act===3?5:v.act,nodes,actTitle:'第 '+v.act+' 程',referenceGoal:goal,referenceOrder:order,
        referenceProseOverlay:true,referenceReadOnly:readOnly,referencePage:index,
        referenceProgress:trace?.line||'本程 '+v.position.y+' / '+maxRow+' 站',referenceStatus:'',
        reachableNodeIds:[...choices],visitedNodeIds:visited,currentNodeId:here,previewNodeId:preview,completed:false,
        referencePath:trace?.path||[],referenceForkId:trace?.fork||null,
        referencePin:pin?{tier:pin.tier,label:pin.referenceLabel,caption:pin.referenceCaption,cost:pin.referenceTravelCost}:null};
    }
    return {project,routes,maxRow,pages,currentPage};
  }

  function label(n,m){
    const selected=m.previewNodeId===n.id;
    const go=!m.referenceReadOnly&&selected&&m.reachableNodeIds.includes(n.id);
    const note=[n.referenceDescription,n.referenceFork,n.referenceTravelCost,
      m.referenceReadOnly?'只看路线，不会前往。':go?'再次按下即前往。':''].filter(Boolean).join(' ');
    return {name:(go?'前往':'查看')+n.referenceCaption,description:note,selected};
  }

  // A separate drawing surface leaves the reward, merchant or rest scene and
  // every pending choice exactly where it was. No action function enters here.
  function read(parent,v,context){
    const chart=plan(v,{...context,readOnly:true,lead:'只看舆图，不在此行进。'});
    const root=document.createElement('div'),canvas=document.createElement('canvas');
    root.className='atlas-reading';
    canvas.width=1920;canvas.height=1080;canvas.setAttribute('aria-hidden','true');
    const note=document.createElement('div'),controls=document.createElement('div'),status=document.createElement('div');
    note.className='atlas-note';status.className='atlas-live';status.setAttribute('role','status');
    root.append(canvas,note,controls,status);parent.append(root);
    let index=chart.currentPage,preview=null;
    const M=G.render.journeyMaterials,path=G.render.journeyAtlas.paths[(v.act===3?5:v.act)-1];
    const art=G.render.assets.getImageEntry(path);
    function paint(map){
      const ctx=canvas.getContext('2d');
      ctx.save();ctx.setTransform(1.5,0,0,1.5,0,0);
      G.scenes.map.render({map,referenceView:true,referenceRules:v.rules,referenceCurrencyLabel:context.currency},ctx);
      M.sheet(ctx,{x:712,y:63,width:184,height:39},{alpha:.97});
      M.ink(ctx,'第 '+(index*stride)+' — '+Math.min(chart.maxRow,(index+1)*stride)+' 站',804,83,window.KGAME_MOBILE?23:20,'#402c19','center');
      ctx.restore();
      root.dataset.artReady=String(art.loaded&&!art.failed);
    }
    function turn(page){
      const next=Math.max(0,Math.min(chart.pages-1,page));
      if(next===index)return;
      index=next;G.audio.playUiCue('page');show();
    }
    function show(){
      const m=chart.project(index,preview),focus=document.activeElement?.dataset.atlasAction;
      note.textContent=m.referenceGoal;
      status.textContent='第 '+(index+1)+' 段。'+(m.referencePin?.caption||'')+' '+m.referenceProgress;
      controls.replaceChildren();
      function hit(id,name,x,y,w,h,fn,off=false,cls='atlas-node'){
        const b=document.createElement('button');b.type='button';b.className=cls;
        b.textContent=name;b.dataset.atlasAction=id;b.disabled=off;b.onclick=fn;
        Object.assign(b.style,{left:x/12.8+'%',top:y/7.2+'%',width:w/12.8+'%',height:h/7.2+'%'});
        controls.append(b);return b;
      }
      for(const n of m.nodes){
        const a=label(n,m);
        const b=hit(n.id,a.name,n.x-48,n.y-30,96,94,()=>{
          G.audio.playUiCue('stamp');preview=preview===n.id?null:n.id;show();
        });
        b.setAttribute('aria-pressed',String(a.selected));
        b.setAttribute('aria-description',a.description);
      }
      if(preview)hit('clear','取消预选',174,416,142,56,()=>{preview=null;show()});
      for(const [id,name,short,x,dest] of [['prev','前一段','前段',40,index-1],['here','回到当前位置','归位',136,chart.currentPage],['next','后一段','后段',232,index+1]]){
        const b=hit(id,short,x,644,84,63,()=>turn(dest),dest<0||dest===index||dest>=chart.pages,'atlas-page');
        b.setAttribute('aria-label',name);
      }
      if(focus){
        const buttons=[...controls.querySelectorAll('button:enabled')];
        (buttons.find(b=>b.dataset.atlasAction===focus)||buttons.find(b=>b.dataset.atlasAction==='here')||
          buttons.find(b=>b.dataset.atlasAction===preview)||buttons[0])?.focus({preventScroll:true});
      }
      paint(m);
    }
    // A decoded image may precede the cache's load event. This canvas is
    // independent of the main render loop, so repaint at actual availability.
    const repaint=()=>{if(root.isConnected)paint(chart.project(index,preview))};
    if(!art.loaded&&!art.failed)art.image.addEventListener('load',repaint,{once:true});
    show();
    G.fonts.ready.then(repaint);
    let wheelAt=0;
    root.addEventListener('wheel',e=>{
      if(e.target===note&&note.scrollHeight>note.clientHeight)return;
      e.preventDefault();
      if(Math.abs(e.deltaY)<35||performance.now()-wheelAt<260)return;
      wheelAt=performance.now();turn(index+(e.deltaY<0?1:-1));
    },{passive:false});
  }
  return {stride,positions,page,plan,label,read,nextPosts};
})();
