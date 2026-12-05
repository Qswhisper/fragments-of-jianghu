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
  return {stride,positions,page};
})();
