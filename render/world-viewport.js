 








(function(){
 'use strict';
 const stage=document.getElementById('game-canvas');
 const shell=document.getElementById('game-shell');if(!stage||!shell)return;
 const backdrop=document.createElement('canvas');backdrop.id='world-backdrop';backdrop.setAttribute('aria-hidden','true');
 // The product shell is a clipped 16:9 box: the backdrop sits behind it in the page instead.
 (document.documentElement.dataset.kgameProduct?document.body:shell).prepend(backdrop);
 const brush=backdrop.getContext('2d',{alpha:false});
 let mode='',entryKind='',signature='',view={width:1280,height:720},last=null,painted='',stateKey='',frame='';
 
 let edgePlan={left:0,right:0};
 const records=new Map();
 function begin(state,{picture=false}={}){
  const b=stage.getBoundingClientRect(),scale=b.width/1280;
  const width=innerWidth/scale,height=innerHeight/scale;
  const opening=state.scene==='arrival'||state.scene==='title'&&state.title?.mode!=='report'||state.scene==='combat'&&!state.map?.currentNodeId;
  // `entry` is the product's still entry pages (main menu, style choice); the opening cinematics stay unextended.
  const nextMode=picture?'stage':state.scene==='entry'?'entry':opening?'':state.scene==='map'&&!state.referencePassage&&!G.journeyPassage?.active(state)?'atlas':state.scene==='combat'?'combat':state.scene==='reward'?'reward':state.scene==='shop'?'shop':state.scene==='rest'?'rest':state.scene==='map'?'passage':state.scene==='event'||state.scene==='title'?'story':state.scene;
  entryKind=state.scene==='entry'?state.entry||'':'';
  const nextKey=[nextMode,entryKind,state.map?.actNumber,state.event?.eventId,state.map?.passage?.act].join(':');
  if(nextKey!==stateKey){last=null;painted='';stateKey=nextKey;edgePlan={left:0,right:0};}
  mode=nextMode;view={width:Math.max(1280,width),height:Math.max(720,height)};
  signature=[mode,view.width.toFixed(2),view.height.toFixed(2)].join(':');
  backdrop.hidden=!mode||(view.width<1282&&view.height<722);
 
  const nextFrame=backdrop.hidden?'':view.width.toFixed(1)+'x'+view.height.toFixed(1);
  if(nextFrame!==frame){frame=nextFrame;shell.classList.toggle('world-wide',!!frame);}
  if(backdrop.hidden)return;
  // A new scene starts dark until its own art is drawn (never the previous scene's picture).
  paint(last);
 }
 



 const held=document.createElement('canvas');held.width=320;held.height=180;const heldBrush=held.getContext('2d');
 function holdAtEdges(c,paintLayer){
  const W=held.width,H=held.height;
  heldBrush.setTransform(1,0,0,1,0,0);heldBrush.clearRect(0,0,W,H);heldBrush.setTransform(W/1280,0,0,H/720,0,0);paintLayer(heldBrush);
  const sx=(view.width-1280)/2,sy=(view.height-720)/2;
  c.drawImage(held,0,0,W,H,0,0,1280,720);
  if(sx>.5){c.drawImage(held,0,0,1,H,-sx-1,0,sx+1,720);c.drawImage(held,W-1,0,1,H,1280,0,sx+1,720);}
  if(sy>.5){
   c.drawImage(held,0,0,W,1,0,-sy-1,1280,sy+1);c.drawImage(held,0,H-1,W,1,0,720,1280,sy+1);
   if(sx>.5)for(const [x,y,dx,dy] of [[0,0,-sx-1,-sy-1],[W-1,0,1280,-sy-1],[0,H-1,-sx-1,720],[W-1,H-1,1280,720]])c.drawImage(held,x,y,1,1,dx,dy,sx+1,sy+1);
  }
 }
 function shade(c,record){
  const kind=record?.shade||(mode==='entry'?'entry-'+entryKind:mode);
  if(kind==='entry-menu'){
   // The main menu's left shade (rebuild/ui/heritage.js), continued.
   const g=c.createLinearGradient(0,0,1280,0);g.addColorStop(0,'#04060726');g.addColorStop(.45,'#04060700');g.addColorStop(1,'#04060700');c.fillStyle=g;c.fillRect(-2000,-2000,5280,4720);
  }
  if(kind==='combat'){
   // The battlefield's own shade (art/realistic-combat/presentation.js), held at its frame-edge value beyond the frame.
   holdAtEdges(c,b=>{
    b.fillStyle='rgba(15,22,29,.19)';b.fillRect(0,0,1280,720);
    const edge=b.createRadialGradient(663,325,155,640,340,760);edge.addColorStop(0,'rgba(5,8,11,.10)');edge.addColorStop(.62,'rgba(5,8,11,.40)');edge.addColorStop(1,'rgba(4,6,8,.92)');b.fillStyle=edge;b.fillRect(0,0,1280,720);
    const ground=b.createLinearGradient(0,390,0,720);ground.addColorStop(0,'rgba(6,8,10,0)');ground.addColorStop(.47,'rgba(6,8,10,.70)');ground.addColorStop(1,'rgba(5,7,9,.96)');b.fillStyle=ground;b.fillRect(0,390,1280,330);
   });
  }else if(kind==='story'&&!edgePlan.left&&!edgePlan.right){
   const edge=c.createLinearGradient(0,0,1280,0);edge.addColorStop(0,'rgba(5,9,12,.06)');edge.addColorStop(.52,'rgba(5,9,12,.05)');edge.addColorStop(1,'rgba(5,9,12,.38)');c.fillStyle=edge;c.fillRect(-2000,-2000,5280,4720);
  }else if(kind==='stage'){
   // The story page's own shade (.story-stage-shade), continued past the right edge.
   const edge=c.createLinearGradient(0,0,1280,0);edge.addColorStop(.43,'rgba(16,20,19,0)');edge.addColorStop(.54,'rgba(16,20,19,.125)');edge.addColorStop(.68,'rgba(16,20,19,.70)');edge.addColorStop(1,'rgba(16,20,19,.80)');c.fillStyle=edge;c.fillRect(-2000,-2000,5280,4720);
  }else if(kind==='shop'){
 
   if(!G.journeyBar?.on?.()){const g=c.createLinearGradient(0,0,0,150);g.addColorStop(0,'#080f14bf');g.addColorStop(1,'#080f1400');c.fillStyle=g;c.fillRect(-2000,-2000,5280,2150);}
  }else if(kind==='passage'){
   const g=c.createLinearGradient(620,0,1280,0);g.addColorStop(0,'rgba(5,9,12,0)');g.addColorStop(.30,'rgba(5,9,12,.34)');g.addColorStop(1,'rgba(5,9,12,.58)');c.fillStyle=g;c.fillRect(620,-2000,2660,4720);
  }else if(kind==='atlas'){
   // The map sheet's washes (journey-atlas.js) continued: the reading panel's paper on the left, the light wash on
   // the right, both fading further into plain paper towards the outer edge, and the dark ribbon across the top.
   const wash=c.createLinearGradient(0,0,1280,0);wash.addColorStop(0,'#c9b99de6');wash.addColorStop(.23,'#c9b99d80');wash.addColorStop(.36,'#c9b99d00');c.fillStyle=wash;c.fillRect(-2000,-2000,5280,4720);
   c.fillStyle='#c8b89b38';c.fillRect(310,-2000,2970,4720);
 
   // The wash starts clear at the sheet's edge and only reaches paper at the screen's edge.
   // It used to start at 40% and be near-opaque a third of the way out, a hard band on 20:9 phones.
   const sx=(view.width-1280)/2,sy=(view.height-720)/2;
   const out=c.createLinearGradient(1280,0,Math.max(1281,1280+sx),0);out.addColorStop(0,'#c4b49600');out.addColorStop(.5,'#c4b4963d');out.addColorStop(1,'#c4b496b3');c.fillStyle=out;c.fillRect(1280,-2000,2000,4720);
   if(view.height>721)for(const [from,to] of [[0,-sy],[720,720+sy]]){const g=c.createLinearGradient(0,from,0,to);g.addColorStop(0,'#c4b49600');g.addColorStop(.5,'#c4b4963d');g.addColorStop(1,'#c4b496b3');c.fillStyle=g;c.fillRect(-2000,from?720:-2000,5280,2000);}
   if(!G.journeyBar?.on?.())c.fillStyle='#222920',c.fillRect(-2000,-2000,5280,2082);
  }
 
  if(edgePlan.left)c.fillStyle='rgba(7,10,11,'+edgePlan.left+')',c.fillRect(-2000,-2000,2000,4720);
  if(edgePlan.right)c.fillStyle='rgba(7,10,11,'+edgePlan.right+')',c.fillRect(1280,-2000,2000,4720);
 

  if(G.journeyBar?.on?.()){
   const H=G.journeyBar.shadeHeight(),g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#070a0bb3');g.addColorStop(.48,'#070a0b6b');g.addColorStop(1,'#070a0b00');
   c.fillStyle='#070a0bb3';c.fillRect(-2000,-2000,5280,2000);c.fillStyle=g;c.fillRect(-2000,0,5280,H);
  }
 }
 function paint(record){
  const key=[signature,record?.path,record?.filter,JSON.stringify(record?.options),record?.shade,innerWidth,innerHeight,devicePixelRatio,!!G.journeyBar?.on?.(),edgePlan.left,edgePlan.right].join('|');if(key===painted)return;
  const density=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*density),h=Math.round(innerHeight*density);
  if(backdrop.width!==w||backdrop.height!==h){backdrop.width=w;backdrop.height=h;}
  brush.setTransform(w/view.width,0,0,h/view.height,(view.width-1280)/2*w/view.width,(view.height-720)/2*h/view.height);
  brush.fillStyle=mode==='atlas'?'#b9aa8d':'#101619';brush.fillRect(-view.width,-view.height,view.width*3,view.height*3);
  if(record){extend(brush,record);shade(brush,record);}
  else if(mode==='atlas')shade(brush,null);
  painted=key;
 }
 // The picture's place in the 1280x720 frame, as render/assets.js drawSourceCover (and CSS object-fit:cover) put it.
 function frameRect(image,options={}){
  const iw=image.naturalWidth||image.width||1,ih=image.naturalHeight||image.height||1;
  const zoom=typeof options.zoom==='number'?Math.max(1,Math.min(2,options.zoom)):1;
  const scale=Math.max(1280/iw,720/ih)*zoom,w=iw*scale,h=ih*scale;
  return {x:-(w-1280)*(options.focusX??.5),y:-(h-720)*(options.focusY??.5),w,h};
 }
 


 function extend(c,record){
  const {image,options={},filter='none'}=record,r=frameRect(image,options),k=c.getTransform().a,atlas=mode==='atlas';
  c.save();
 

  // The map's extension is its crisp mirror, so the sheet runs on past its
  // edge with no seam (a mirror meets the frame pixel for pixel); shade() fades it into paper towards the screen's edge.
  // The 34px blur left a crisp-to-soft seam at the frame on 20:9 phones. Other scenes keep theirs.
  c.filter=atlas?(filter&&filter!=='none'?filter:'none'):(filter&&filter!=='none'?filter+' ':'')+'blur('+(22*k).toFixed(1)+'px) brightness(.94) saturate(.88)';
  c.globalAlpha=options.alpha??1;
  for(const i of [-1,0,1])for(const j of [-1,0,1]){
   c.save();c.translate(i>0?2560:0,j>0?1440:0);c.scale(i?-1:1,j?-1:1);c.drawImage(image,r.x,r.y,r.w,r.h);c.restore();
  }
  c.restore();
  if(atlas)return;
 
  const sx=(view.width-1280)/2,sy=(view.height-720)/2,tone=a=>'rgba(6,9,11,'+a+')';
  if(sx>.5)for(const [from,to] of [[0,-sx],[1280,1280+sx]]){const g=c.createLinearGradient(from,0,to,0);g.addColorStop(0,tone(0));g.addColorStop(1,tone(.36));c.fillStyle=g;c.fillRect(Math.min(from,to),-sy-1,sx+.5,view.height+2);}
  if(sy>.5)for(const [from,to] of [[0,-sy],[720,720+sy]]){const g=c.createLinearGradient(0,from,0,to);g.addColorStop(0,tone(0));g.addColorStop(1,tone(.36));c.fillStyle=g;c.fillRect(-sx-1,Math.min(from,to),view.width+2,sy+.5);}
 }
 function cover(c,path,image,x,y,w,h,options){
  if(!mode||x!==0||y!==0||w!==1280||h!==720||backdrop.hidden)return false;
  // Only physical scene art is expanded. Full-screen textures/effects never
  // become a backdrop, and portraits/cards are never sampled or duplicated.
  if(mode==='atlas'){
   if(!/assets\/journey\/route-/.test(path))return false;
   const record={path,image,options:options||{},filter:c.filter||'none'};last=record;paint(record);return false;
  }
  const journey=/assets\/journey\//.test(path)&&!/(route-|material|paper|texture)/.test(path);
  if(!journey&&(!/assets\/(journey|ui)\//.test(path)||!/(background|battle-|event-|report-|shop-interior|nemesis-|rest-background|events-|art-refresh-|art-feedback-|scenes-feedback-|chapters-)/.test(path)))return false;
 
  const record={path,image,options:options||{},filter:c.filter||'none'};last=record;records.set(signature+'|'+path,record);if(records.size>32)records.delete(records.keys().next().value);paint(record);return false;
 }
 // A DOM picture (the story page's art element), painted with the same geometry its CSS variables give it.
 function picture(image){
  if(backdrop.hidden||mode!=='stage'||!(image?.naturalWidth||image?.width))return;
  const record={path:'picture:'+(image.currentSrc||image.src),image,options:{},filter:'none',shade:'stage'};last=record;paint(record);
 }
 function restore(path){if(backdrop.hidden)return;const record=records.get(signature+'|'+path);if(record){last=record;paint(record);}}
 function edges(plan){const next={left:+plan?.left||0,right:+plan?.right||0};if(next.left===edgePlan.left&&next.right===edgePlan.right)return;edgePlan=next;if(!backdrop.hidden&&last)paint(last);}
 G.render.worldViewport={begin,cover,picture,restore,edges,get signature(){return signature;},debug:()=>({mode,signature,view,path:last?.path,visible:!backdrop.hidden,artOnly:true,retainedRecords:records.size,frame,edges:edgePlan})};
})();
