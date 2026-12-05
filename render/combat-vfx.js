/* Contact effects for the realistic battle. Finite Canvas geometry, no per-frame
   image filters, random state, rule changes or screen-sized flashes. */
(function(){
  'use strict';
  const clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>1-Math.pow(1-clamp(t),3);
  const reduced=()=>!!G.main?.getState().settings?.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Cheap per-frame check for the newer effects: the OS preference, or the playback's own reduced flag
  // (set per action from the scene hand-off, which also folds in the game's 减少动态 setting).
  const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
  const still=()=>motionQuery.matches||!!G.scenes.combat.feedback?.isReducedMotion?.();
  function profile(state,sourceId,template){
    if(sourceId==='player'){
      if(G.cards.getAttackMaterial)return G.cards.getAttackMaterial(state,template);
      const style=template?.style==='basic'?state.player.chosenStyle:template?.style||state.player.chosenStyle;
      if(style==='dirty')return template?.blind||template?.fester&&!template?.damage?'powder':'needle';
      if(style==='iron')return 'heavy';
      if(style==='combo')return 'fist';
      return 'blade';
    }
    const actor=state.combat.enemies.find(e=>e.id===sourceId),data=actor?.intentData||{};
    if(actor&&G.enemies.getAttackMaterial)return G.enemies.getAttackMaterial(actor);
    if(data.firearm)return 'firearm';
    const art=G.render.realisticCombat?.enemyArt(actor||{})||'';
    if(/bayonet|rifle|gunner|loader/.test(art))return 'bayonet';
    if(/blade|chief|reaper|han_bao|shen_lie|luo_wu|xie_qi|loyalist/.test(art))return 'blade';
    return (data.damage||0)>=13?'heavy':'fist';
  }
  function visible(e){return e.scene==='combat'&&!!G.render.woodcut?.combatPresentation;}
  function grain(e,i){return (Math.sin((i+1)*127.1+(e.variant||0)*311.7)*43758.5453)%1;}
  function random(e,i){return Math.abs(grain(e,i));}
  function ribbon(ctx,length,bend,width,reveal,tail){
    const start=Math.max(0,reveal-tail),end=reveal,steps=20;
    function edge(t,side){const thick=Math.sin(Math.PI*clamp((t-start)/Math.max(.001,end-start)))*width;return {x:(t-.5)*length,y:Math.sin(t*Math.PI)*bend+side*thick};}
    ctx.beginPath();
    for(let i=0;i<=steps;i++){const v=edge(start+(end-start)*i/steps,1);if(i)ctx.lineTo(v.x,v.y);else ctx.moveTo(v.x,v.y);}
    for(let i=steps;i>=0;i--){const v=edge(start+(end-start)*i/steps,-1);ctx.lineTo(v.x,v.y);}ctx.closePath();ctx.fill();
  }
  function renderSlash(ctx,e){
    if(!visible(e))return false;
    if(reduced())return true;
    const p=clamp(e.ageMs/e.durationMs),reveal=ease(e.ageMs/105),alpha=Math.min(1,e.ageMs/24)*Math.pow(1-p,1.35);
    const style=e.attackStyle||'blade',x=e.contactX??e.toX,y=e.contactY??e.toY,sign=e.sourceKey==='player'?1:-1;
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=alpha;
    if(style==='firearm'){
      const dx=e.toX-e.fromX,dy=e.toY-e.fromY,angle=Math.atan2(dy,dx),distance=Math.hypot(dx,dy);
      ctx.translate(-x,-y);ctx.translate(e.fromX,e.fromY);ctx.rotate(angle);
      const head=distance*clamp(e.ageMs/38),tail=Math.max(0,head-46);
      const light=ctx.createLinearGradient(tail,0,head||1,0);light.addColorStop(0,'#bba48600');light.addColorStop(1,'#e2c6a3');
      ctx.strokeStyle=light;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(tail,0);ctx.lineTo(head,0);ctx.stroke();
    }else if(style==='blade'){
      ctx.rotate(sign*(.63+(e.variant%2?-.38:0)));ctx.scale(sign,1);
      const light=ctx.createLinearGradient(-95,-14,90,22);light.addColorStop(0,'#a5a79d00');light.addColorStop(.38,'#c8d1c4');light.addColorStop(.72,'#f2edda');light.addColorStop(1,'#7f8b7b00');
      ctx.fillStyle='#111b1b';ctx.globalAlpha=alpha*.42;ribbon(ctx,184,18,13,reveal,.88);
      ctx.fillStyle=light;ctx.globalAlpha=alpha*.9;ribbon(ctx,174,17,5.8,reveal,.83);
      ctx.translate(0,-4);ctx.fillStyle='#e7e7d4';ctx.globalAlpha=alpha*.75;ribbon(ctx,171,20,1.1,reveal,.68);
      ctx.translate(-8,13);ctx.fillStyle='#a5b1a2';ctx.globalAlpha=alpha*.23;ribbon(ctx,159,15,2.3,reveal,.66);
    }else if(style==='bayonet'||style==='needle'){
      ctx.rotate(style==='bayonet'?sign*-.12:sign*-.24);ctx.scale(sign,1);
      const length=style==='bayonet'?128:86;ctx.fillStyle='#d5d9c5';ribbon(ctx,length,3,style==='bayonet'?2.5:1.2,reveal,.72);
      if(style==='needle'){ctx.translate(-11,8);ctx.globalAlpha=alpha*.35;ribbon(ctx,67,0,.7,reveal,.65);}
    }else if(style==='powder'){
      for(let i=0;i<15;i++){const t=clamp((e.ageMs-i*2)/170),r=random(e,i),xx=-sign*(1-t)*(65+r*25),yy=(r-.5)*42*t;ctx.globalAlpha=alpha*(.1+r*.18);ctx.fillStyle='#c3b595';ctx.beginPath();ctx.ellipse(xx,yy,1.3+t*3,1+t*2,r,0,Math.PI*2);ctx.fill();}
    }else{
      // Compressed air and fabric drag, without a blade-shaped stroke on fists.
      ctx.scale(sign,1);ctx.strokeStyle='#d2c7ac';ctx.lineCap='butt';
      for(let i=0;i<3;i++){ctx.globalAlpha=alpha*(.22-i*.05);ctx.lineWidth=1.4-i*.25;ctx.beginPath();ctx.moveTo(-70+reveal*18,-13+i*13);ctx.quadraticCurveTo(-30,-18+i*13,12+reveal*12,-10+i*10);ctx.stroke();}
    }
    ctx.restore();return true;
  }
  function dust(ctx,e,p,color,count,radius,alpha){
    ctx.fillStyle=color;
    for(let i=0;i<count;i++){
      const a=random(e,i)*Math.PI*2,spread=(.28+random(e,i+37)*.72)*radius*ease(p),drift=p*p*9;
      const x=Math.cos(a)*spread+(e.direction||1)*p*12,y=Math.sin(a)*spread*.61+drift;
      const size=(1-p)*(1.3+random(e,i+71)*3.5);
      ctx.globalAlpha=alpha*(.2+random(e,i+23)*.65)*(1-p);ctx.beginPath();ctx.ellipse(x,y,size*1.8,size,a,0,Math.PI*2);ctx.fill();
    }
  }
  function renderImpact(ctx,e){
    // The dissolving figure owns a kill; no luminous HUD ring over it.
    if(e.tag==='enemy_defeat_burst')return visible(e);
    if(e.tag==='guard_break'){if(visible(e))renderGuardBreak(ctx,e);return true;}
    if(!visible(e)||!['combat_contact','parry_contact','guard_contact','status_contact'].includes(e.tag))return false;
    const p=clamp(e.ageMs/e.durationMs),still=reduced(),t=still?.28:p,alpha=Math.min(1,(1-p)*2),style=e.attackStyle||'fist';
    const blocked=e.tag==='parry_contact',guard=e.tag==='guard_contact',status=e.tag==='status_contact';
    ctx.save();ctx.translate(e.x,e.y);
    if(guard){
      ctx.strokeStyle='#bbc7b0';ctx.globalAlpha=alpha*.48;ctx.lineWidth=1.7;
      // Two settling folds around the forearms; this is gained guard, not a hit.
      for(let i=0;i<2;i++){const r=20+i*11+(still?0:t*8);ctx.beginPath();ctx.ellipse(0,8,r,r*.6,-.35,-2.7,-.25);ctx.stroke();}
    }else if(status){
      dust(ctx,e,t,'#bcba8d',12,32,alpha*.6);
    }else if(blocked){
      ctx.rotate((e.direction||1)*.32);ctx.strokeStyle='#e5d4ad';ctx.lineCap='butt';
      const length=11+ease(t)*27;
      for(let i=0;i<6;i++){const a=-1.25+i*.49;ctx.globalAlpha=alpha*(1-t)*(.9-i*.07);ctx.lineWidth=i%2?1:1.6;ctx.beginPath();ctx.moveTo(Math.cos(a)*length*.35,Math.sin(a)*length*.35);ctx.lineTo(Math.cos(a)*length,Math.sin(a)*length);ctx.stroke();}
      ctx.globalAlpha=alpha*.6;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,10+t*8,1.8,4.5);ctx.stroke();
    }else{
      const heavy=style==='heavy',sharp=style==='blade'||style==='needle'||style==='bayonet';
      const radius=heavy?52:style==='firearm'?27:34;
      // A small contact glint resolves into irregular dust instead of HUD rings.
      if(p<.22){ctx.globalAlpha=(1-p/.22)*.64;const glow=ctx.createRadialGradient(0,0,1,0,0,heavy?23:15);glow.addColorStop(0,'#eee3c7');glow.addColorStop(.3,'#c9bea66b');glow.addColorStop(1,'#c9bea600');ctx.fillStyle=glow;ctx.fillRect(-26,-26,52,52);}
      dust(ctx,e,t,sharp?'#b8aa8c':'#b7ac94',heavy?22:13,radius,alpha*(heavy?.8:.64));
      if(sharp){ctx.rotate((e.direction||1)*.62);ctx.fillStyle='#8e4835';ctx.globalAlpha=alpha*.48;ribbon(ctx,45,3,1.5,1,1);dust(ctx,e,t,'#8b4836',5,26,alpha*.65);}
      else if(!still){ctx.strokeStyle='#d0c5ac';ctx.lineWidth=1.3;ctx.globalAlpha=alpha*(1-t)*.48;ctx.beginPath();ctx.ellipse((e.direction||1)*4,0,11+ease(t)*radius*.48,7+ease(t)*radius*.64,0,-1.45,1.45);ctx.stroke();}
    }
    ctx.restore();return true;
  }
  function renderMuzzleFlash(ctx,e){
    if(!visible(e))return false;
    if(reduced())return true;
    const p=clamp(e.ageMs/e.durationMs),angle=Math.atan2(e.targetY-e.y,e.targetX-e.x);
    // The flash rides the shooter's recoil so it stays on the muzzle; the smoke stays where it was fired.
    const kick=G.scenes.combat.feedback?.getMotion?.(e.sourceKey)||{x:0,y:0};
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(angle);
    if(p<.22){
      ctx.save();ctx.rotate(-angle);ctx.translate(kick.x,kick.y);ctx.rotate(angle);
      ctx.globalAlpha=(1-p/.22)*.88;ctx.fillStyle='#ead6ae';ctx.beginPath();ctx.moveTo(-3,-3);ctx.lineTo(21,-7);ctx.lineTo(14,-2);ctx.lineTo(35,1);ctx.lineTo(16,4);ctx.lineTo(22,8);ctx.lineTo(-3,3);ctx.closePath();ctx.fill();
      ctx.fillStyle='#f4e9cf';ctx.fillRect(-2,-1,13,2);ctx.restore();
    }
    for(let i=0;i<5;i++){
      const t=clamp(p-i*.028),r=4+t*11+i*1.5;
      ctx.globalAlpha=(1-p)*(.12-i*.012);ctx.fillStyle=i%2?'#b1ad9a':'#7d8279';ctx.beginPath();ctx.ellipse(8+ease(t)*32+i*6,-t*12+Math.sin(i*2)*7,r*1.3,r*.8,-.4,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();return true;
  }
  // Guard spent through: a pale guard plate (the tone of gained guard) shows in front of the defender,
  // cracks from the contact, then bursts into faceted shards that spray out toward the attacker's side
  // and fall. Reduced motion keeps the cracked plate and fades it in place.
  function shardPath(ctx,length,width,skew){ctx.beginPath();ctx.moveTo(length*.62,skew*width);ctx.lineTo(-length*.38,-width*.5);ctx.lineTo(-length*.3,width*.5);ctx.closePath();}
  function renderGuardBreak(ctx,e){
    const age=e.ageMs||0,p=clamp(age/e.durationMs),dir=e.direction||1,calm=still(),breakAt=60,ry=46,rx=ry*.42;
    // Local +x faces the attacker; the plate bulges toward it, its midpoint (rx,0) is the contact.
    ctx.save();ctx.translate(e.x-dir*62,e.y-14);ctx.scale(-dir,1);ctx.lineCap='round';ctx.lineJoin='round';
    if(calm||age<breakAt){
      const alpha=calm?1-p:1,crack=calm?1:clamp(age/breakAt);
      const plate=ctx.createLinearGradient(-rx,0,rx,0);plate.addColorStop(0,'#c9cdb900');plate.addColorStop(.55,'#d9dccb');plate.addColorStop(1,'#f3eedb');
      ctx.globalAlpha=alpha*.62;ctx.fillStyle=plate;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,-1.25,1.25);ctx.ellipse(-7,0,rx*.78,ry*.9,0,1.25,-1.25,true);ctx.closePath();ctx.fill();
      ctx.globalAlpha=alpha;ctx.strokeStyle='#fffaf0';ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,-1.25,1.25);ctx.stroke();
      ctx.lineWidth=1.3;
      for(let i=0;i<7;i++){
        const up=i%2?1:-1,len=crack*(16+random(e,i+9)*34);let x=rx,y=0;ctx.beginPath();ctx.moveTo(x,y);
        for(let k=1;k<=3;k++){x-=random(e,i*7+k)*len/6;y+=up*len/3*(.55+random(e,i*5+k)*.5);ctx.lineTo(x,y);}
        ctx.globalAlpha=alpha*(1-i*.07);ctx.stroke();
      }
      const g=ctx.createRadialGradient(rx,0,1,rx,0,30);g.addColorStop(0,'#fffaf0');g.addColorStop(1,'#fffaf000');ctx.globalAlpha=alpha*(calm?.35:.6*crack);ctx.fillStyle=g;ctx.fillRect(rx-30,-30,60,60);
      ctx.restore();return true;
    }
    const a=age-breakAt,life=e.durationMs-breakAt,fade=1-clamp((a-life*.4)/(life*.6));
    // Burst light and a thin shock ring at the contact.
    if(a<110){const g=ctx.createRadialGradient(rx,0,1,rx,0,46);g.addColorStop(0,'#fffaf0');g.addColorStop(.35,'#f2ead2aa');g.addColorStop(1,'#f2ead200');ctx.globalAlpha=.85*(1-a/110);ctx.fillStyle=g;ctx.fillRect(rx-46,-46,92,92);}
    if(a<180){ctx.globalAlpha=.7*(1-a/180);ctx.strokeStyle='#f6efdb';ctx.lineWidth=2.2*(1-a/180)+.6;ctx.beginPath();ctx.ellipse(rx,0,10+ease(a/180)*58,8+ease(a/180)*66,0,0,Math.PI*2);ctx.stroke();}
    for(let i=0;i<20;i++){
      const r1=random(e,i+3),r2=random(e,i+41),r3=random(e,i+83),r4=random(e,i+127),theta=-1.2+2.4*(i+.5)/20+(r1-.5)*.1;
      const bx=Math.cos(theta)*rx,by=Math.sin(theta)*ry;
      // Spray out from the contact, mostly away from the defender (toward the attacker), slowing, then falling.
      const angle=Math.atan2(by,bx-rx*.2)+(r2-.5)*.5,speed=.32+.42*r3,travel=speed*260*(1-Math.exp(-a/260));
      const x=bx+Math.cos(angle)*travel+.05*a,y=by+Math.sin(angle)*travel+.5*.001*a*a,spin=angle+(r4-.5)*.03*a;
      const length=10+r1*13,width=4+r2*4.5;
      ctx.save();ctx.translate(x,y);ctx.rotate(spin);ctx.globalAlpha=fade*(.6+.25*r4);
      ctx.fillStyle=i%3===0?'#aeb3a0':'#dfe2d1';shardPath(ctx,length,width,r3-.5);ctx.fill();
      ctx.globalAlpha=fade*(a<260?.95:.55);ctx.strokeStyle='#fffaf0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(length*.62,(r3-.5)*width);ctx.lineTo(-length*.38,-width*.5);ctx.stroke();
      ctx.restore();
    }
    ctx.restore();return true;
  }
  // A fallen foe: white flash on the killing beat, an ashen tint, a tilt back along the blow, and an
  // erosion that breaks the figure into drifting ash. One layer per fall, freed with the effect;
  // the portrait raster itself is the cached one already used for the living figure.
  function hash(x,y,s){const v=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return v-Math.floor(v);}
  function vnoise(x,y,s){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
    const a=hash(xi,yi,s),b=hash(xi+1,yi,s),c=hash(xi,yi+1,s),d=hash(xi+1,yi+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function mix(a,b,t){const p=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)),q=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));return 'rgb('+p.map((v,i)=>Math.round(v+(q[i]-v)*t)).join(',')+')';}
  const erodeFrom=80,erodeSpan=460;
  // Low-resolution alpha of each portrait, decoded once and off the main thread from the image file
  // (CPU only). A kill must never read pixels back from the GPU on the frame of the blow.
  const silhouettes=new Map();
  function warm(name){
    if(!name||silhouettes.has(name)||typeof createImageBitmap!=='function')return;
    // Same path resolution as the figure painter (woodcut names are bare).
    const path=name.includes('/')?name:'assets/woodcut/'+name+'.png',entry=G.render.assets.getImageEntry(path),size={resizeWidth:64,resizeHeight:80,resizeQuality:'medium'};
    const served=/^https?:$/.test(location.protocol);
    if(!served&&!entry.loaded)return;
    silhouettes.set(name,null);
    const done=bitmap=>{
      const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
      const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);bitmap.close?.();
      const d=g.getImageData(0,0,c.width,c.height).data,a=new Uint8Array(c.width*c.height);for(let k=0;k<a.length;k++)a[k]=d[k*4+3];
      silhouettes.set(name,{w:c.width,h:c.height,a});
    };
    // Served builds decode the file itself (CPU only); file:// review pages fall back to the loaded image.
    const source=served?fetch(path).then(r=>r.ok?r.blob():Promise.reject(Error('status'))):Promise.resolve(entry.image);
    source.then(s=>createImageBitmap(s,size)).then(done).catch(()=>silhouettes.set(name,false));
  }
  // Alpha (0–255) of the drawn figure at a layer point, from its silhouette and drawn rectangle.
  function figureAlpha(s,f,x,y){
    const u=(x-f.x)/f.width,v=(y-f.y)/f.height;if(u<0||u>1||v<0||v>1)return 0;
    const sx=Math.min(s.w-1,Math.floor((f.flip?1-u:u)*s.w)),sy=Math.min(s.h-1,Math.floor((f.top+v*(f.bottom-f.top))*s.h));
    const fade=v<=f.fadeStart?1:1-clamp((v-f.fadeStart)/(1-f.fadeStart));
    return s.a[sy*s.w+sx]*fade;
  }
  function prepareFall(e,lw,lh,dir,f,silhouette){
    const seed=Array.from(String(e.enemy?.id||e.id||'')).reduce((n,c)=>n+c.charCodeAt(0),0)%97;
    const GW=96,GH=Math.max(24,Math.round(lh*GW/lw)),s=f&&silhouette;
    const alpha=s?new Float32Array(GW*GH):null;
    if(alpha)for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)alpha[j*GW+i]=figureAlpha(s,f,(i+.5)*lw/GW,(j+.5)*lh/GH);
    // Figure bounds in grid cells; an undecoded silhouette falls back to the drawn rectangle.
    let x0=GW,x1=-1,y0=GH,y1=-1;
    if(alpha)for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)if(alpha[j*GW+i]>32){x0=Math.min(x0,i);x1=Math.max(x1,i);y0=Math.min(y0,j);y1=Math.max(y1,j);}
    if(x1<0){
      const r=f||{x:lw*.3,y:10,width:lw*.4,height:lh-20};
      x0=Math.round(r.x/lw*GW);x1=Math.round((r.x+r.width)/lw*GW);y0=Math.round(r.y/lh*GH);y1=Math.round((r.y+r.height)/lh*GH);
    }
    const tau=new Float32Array(GW*GH),seeds=[];
    for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){
      const u=clamp(dir>0?(i-x0)/Math.max(1,x1-x0):(x1-i)/Math.max(1,x1-x0)),v=clamp((j-y0)/Math.max(1,y1-y0));
      const n=.6*vnoise(i/7,j/7,seed)+.4*vnoise(i/3,j/3,seed+13);
      tau[j*GW+i]=.5*u+.4*n+.1*(1-v);
      // Without a silhouette, motes come only from the body's central column, never from empty corners.
      const solid=alpha?alpha[j*GW+i]>110:(Math.abs(u-.5)<.22&&v>.08&&v<.8&&hash(i,j,seed)>.55);
      if(solid&&hash(i,j,seed+5)>.72)seeds.push({x:(i+.5)*lw/GW,y:(j+.5)*lh/GH,tau:tau[j*GW+i],r:[hash(i,j,1),hash(i,j,2),hash(i,j,3),hash(i,j,4),hash(i,j,5),hash(i,j,6)]});
    }
    while(seeds.length>72)seeds.splice(Math.floor(hash(seeds.length,seed,9)*seeds.length),1);
    // Each mote leaves when the erosion front passes its cell.
    seeds.forEach(s=>{s.birth=erodeFrom+erodeSpan*clamp((s.tau+.06)/1.18);});
    const mask=document.createElement('canvas');mask.width=GW;mask.height=GH;
    e._fall={tau,seeds,GW,GH,mask,pixels:mask.getContext('2d').createImageData(GW,GH)};
  }
  function renderDefeat(ctx,e){
    if(!visible(e)||!e.enemy)return false;
    const P=G.render.woodcut.combatPresentation,W=G.render.woodcut,utils=G.render.canvasUtils;
    const age=(e.ageMs||0)-(e.delayMs||0);if(age<0)return true;
    const art=P.enemyArt(e.enemy),flip=P.enemyFlip(e.enemy),calm=still()||e.calm;
    const stagger=G.render.animations.getStaggerOffset('combat',e.enemy.id);
    const frame={x:e.x+stagger.x,y:e.y+32+stagger.y,width:e.width,height:Math.min(310,e.height-82),slotRole:e.slotRole};
    const white=(age<150?.92*Math.pow(1-age/150,2):0)*(calm?.5:1);
    if(calm){
      // Reduced motion: the same flash and ash, fading in place with no tilt, drift or particles.
      const t=clamp(age/(e.durationMs-(e.delayMs||0))),ash=.62*clamp(age/120);
      ctx.save();ctx.globalAlpha*=1-t;W.withFigureOverlay({color:mix('#fff4e2','#8c8373',ash/(ash+white+1e-6)),alpha:Math.min(.95,white+ash)},()=>P.figure(ctx,art,frame,flip));ctx.restore();return true;
    }
    // Away from the player: foes stand to the right, except the left wing of a pincer.
    const dir=e.enemy.refSide==='left'?-1:1;
    const density=Math.min(2,utils.density(ctx)),padX=e.width*.4+12,lw=Math.ceil(e.width+padX*2),lh=Math.ceil(frame.height+20);
    if(!e._layer||e._layer.renderScale!==density)e._layer=utils.createLayer(lw,lh,density);
    const layer=e._layer,brush=layer.getContext('2d');
    brush.setTransform(density,0,0,density,0,0);brush.globalCompositeOperation='source-over';brush.globalAlpha=1;brush.filter='none';brush.clearRect(0,0,lw,lh);
    const ash=.62*clamp(age/220),overlay={color:mix('#fff4e2','#8c8373',ash/(ash+white+1e-6)),alpha:Math.min(.95,white+ash)};
    const local={...frame,x:padX,y:10};
    W.withFigureOverlay(overlay,()=>P.figure(brush,art,local,flip));
    if(!e._fall){
      const f=W.lastFigure?.(),own=f&&(f.path===art||f.path.endsWith('/'+art+'.png'));
      warm(art);prepareFall(e,lw,lh,dir,own?f:null,silhouettes.get(art));
    }
    const T=-.06+1.18*clamp((age-erodeFrom)/erodeSpan),{tau,GW,GH,mask,pixels}=e._fall,data=pixels.data;
    if(T>-.06){
      for(let k=0;k<GW*GH;k++){data[k*4]=data[k*4+1]=data[k*4+2]=0;data[k*4+3]=255*clamp((T-tau[k])/.08);}
      mask.getContext('2d').putImageData(pixels,0,0);
      brush.globalCompositeOperation='destination-out';brush.imageSmoothingEnabled=true;brush.drawImage(mask,0,0,GW,GH,0,0,lw,lh);brush.globalCompositeOperation='source-over';
    }
    // Tilt back from the feet along the blow, sink a little, drift away from the player.
    const k=ease((age-40)/520),tilt=dir*.08*k,drift=dir*24*k,sink=14*k*k;
    const originX=frame.x-padX+drift,originY=frame.y-10+sink,pivotX=frame.x+frame.width/2+drift,pivotY=frame.y+frame.height*.95+sink;
    ctx.save();ctx.translate(pivotX,pivotY);ctx.rotate(tilt);ctx.translate(-pivotX,-pivotY);ctx.drawImage(layer,originX,originY,lw,lh);ctx.restore();
    // Ash motes released at the erosion front, carried up and away from the player.
    ctx.save();
    for(const s of e._fall.seeds){
      const a=age-s.birth,life=380+260*s.r[2];if(a<0||a>life)continue;
      const fade=(1-a/life)*Math.min(1,a/60),x=originX+s.x+dir*(.05+.09*s.r[0])*a+Math.sin(a*.012+s.r[3]*6)*5*Math.min(1,a/200),y=originY+s.y-(.02+.05*s.r[1])*a;
      const size=(1.3+2.6*s.r[4])*(1-.4*a/life);
      ctx.globalAlpha=fade*.75;ctx.fillStyle=s.r[5]<.62?'#b9ae9a':s.r[5]<.88?'#77705f':'#c89670';
      ctx.beginPath();ctx.ellipse(x,y,size*1.3,size,s.r[3]*3,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();return true;
  }
  // The fall outlasts the old 0.42 s echo: the clear after playback keeps it (dynamics.js `lingering`),
  // and the victory hand-off still draws the street while it finishes. Input timing is unchanged.
  const spawnEcho=G.render.animations.spawnDefeatEcho;
  G.render.animations.spawnDefeatEcho=function(config){
    if(!G.render.woodcut?.combatPresentation||config?.scene!=='combat')return spawnEcho(config);
    const calm=still();return spawnEcho({...config,calm,durationMs:(config.delayMs||0)+(calm?600:1150)});
  };
  G.render.combatVfx={profile,renderSlash,renderImpact,renderMuzzleFlash,renderGuardBreak,renderDefeat,warm,
    silhouetteDebug:()=>[...silhouettes].map(([path,s])=>({path,state:s===null?'pending':s===false?'failed':s.w+'x'+s.h}))};
})();
