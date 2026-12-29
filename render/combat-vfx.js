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
  function grain(e,i){return (Math.sin((i+1)*127.1+(e.pattern??e.variant??0)*311.7)*43758.5453)%1;}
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
    if(still()||reduced())return true;
    const p=clamp(e.ageMs/e.durationMs),reveal=ease(e.ageMs/105),alpha=Math.min(1,e.ageMs/24)*Math.pow(1-p,1.35);
    const style=e.attackStyle||'blade',x=e.contactX??e.toX,y=e.contactY??e.toY,sign=e.toX<e.fromX?-1:1;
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
    }else if(style==='heavy'){
      // Low, broad folds that open out with the impact, then break into grit.
      ctx.scale(sign,1);ctx.rotate(.12);ctx.globalAlpha=alpha*.64;
      const edge=ctx.createLinearGradient(-65,0,52,0);
      edge.addColorStop(0,'#ad865100');edge.addColorStop(.54,'#e1c28d');edge.addColorStop(1,'#c7a67b00');
      ctx.fillStyle=edge;ctx.translate(0,12);ribbon(ctx,142,-18,4.3,reveal,.79);
      ctx.translate(-6,7);ctx.globalAlpha=alpha*.38;ribbon(ctx,122,-21,1.35,reveal,.69);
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
  // All positions are local to the hit. Positive x follows the blow, including
  // on the left flank. Shape noise is stable from frame to frame.
  function streak(c,x,y,u,v,w,bend){
    const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
    const mx=x+.54*dx+nx*bend,my=y+.54*dy+ny*bend;
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(mx+nx*w,my+ny*w,u,v);
    c.quadraticCurveTo(mx-nx*w,my-ny*w,x,y);c.fill();
  }
  function haze(c,x,y,w,h,color,opacity){
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(.46,color+'75');g.addColorStop(1,color+'00');
    c.save();c.translate(x,y);c.scale(w,h);c.globalAlpha=opacity;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  // Three small transparent stamps share one grain field. Build once before
  // contact and reuse it across frames. No frame reads or gameplay RNG.
  let grainStamps;
  function prepareGrain(){
    if(grainStamps)return;
    const n=80,tones=[[225,197,155],[150,18,12],[62,44,32]];
    grainStamps=tones.map(()=>document.createElement('canvas'));
    const layers=grainStamps.map(canvas=>{
      canvas.width=canvas.height=n;
      return canvas.getContext('2d').createImageData(n,n);
    });
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=i/n-.5,y=j/n-.5,edge=clamp(1-4*(x*x+y*y));
      const noise=.56*vnoise(x*7,y*7,7)+.29*vnoise(x*18,y*18,9)+.15*hash(i,j,3);
      const a=edge*edge*clamp((noise-.24)*2.7);
      for(let k=0;k<3;k++){
        const data=layers[k].data,off=4*(j*n+i);
        for(let l=0;l<3;l++)data[off+l]=tones[k][l]*(.64+noise*.62);
        data[off+3]=255*a;
      }
    }
    grainStamps.forEach((s,i)=>s.getContext('2d').putImageData(layers[i],0,0));
  }
  function puff(c,tone,x,y,w,h,angle,alpha){
    if(alpha<.015)return;
    prepareGrain();
    c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha=alpha;
    c.drawImage(grainStamps[tone],-w,-h,2*w,2*h);c.restore();
  }
  // Small, bright chips glance off metal. A stopped blow throws them back
  // towards the striker. On a coat the same motion sheds dull fibres.
  function fragments(c,e,t,metal,heavy,parry=false){
    const count=parry?23:metal?16:heavy?32:14;
    for(let i=0;i<count;i++){
      const k=random(e,i+96),s=random(e,i+166),u=random(e,i+30);
      const p=clamp((t-u*.085)/(metal?.57+u*.38:.74+u*.24));
      if(!p||p===1)continue;
      const a=(k-.53)*(metal?2.75:4.1)+(parry||i%5===3?Math.PI:0);
      const v=(metal?152:heavy?146:93)*(.24+.76*s),dx=Math.cos(a)*v,dy=Math.sin(a)*v;
      const r=1-(1-p)*(1-p),x=dx*r,y=dy*r*.81+p*p*(metal?47:65);
      const tail=(1-p)*(metal?.22:.095)*(.55+u*.72);
      c.globalAlpha=(1-p*p)*(metal?.98:.8);
      c.fillStyle=metal?(i%3?'#ffb555':'#ffe8ac'):(i%3?'#e5d2ac':'#493022');
      streak(c,x-dx*tail,y-dy*tail-p*4,x,y,metal?1.1+u:1.2+2*u,metal?.3:s*4);
      if(metal){
        c.fillStyle='#fff7dc';c.fillRect(x-1,y-1,1.5+s,1.4);
        if(i%3===0)haze(c,x,y,8,6,'#ff9d2e',(1-p)*.84);
      }
    }
  }
  function percussion(c,e,t,heavy){
    const push=ease(t*1.7),fade=(1-t)*(1-t),snap=clamp(1-t*(heavy?3.6:3));
    c.save();c.rotate((random(e,234)-.5)*.36+(heavy?.23:-.09));
    // First compress the point of impact, then throw dust out of the folds.
    puff(c,2,9,4,85,64,0,fade);
    if(heavy){
      // A broad downward strike. Two separate curtains roll out from the
      // shoulder and a second, slower fall of dust trails the body.
      for(let i=0;i<12;i++){
        const sign=i%2?1:-1,k=random(e,i+47),s=random(e,i+98);
        const p=clamp((t-.035*(i%5))*1.23),drift=ease(p);
        const x=drift*(18+s*77),y=sign*(9+drift*(29+k*48))+p*p*49;
        puff(c,i%4===0?2:0,x,y,25+drift*46,9+drift*31,sign*(.32+k*.6),(.95-p*.9)*clamp(p*14)*(.58+k*.42));
      }
      for(let i=0;i<8;i++){
        const dir=i%2?1:-1,len=(48+random(e,i)*72)*push;
        c.fillStyle=i<4?'#ffe4b3':'#d4bb90';c.globalAlpha=fade*.87;
        streak(c,4+push*14,dir*7,12+len*random(e,i+55),dir*len,6-i*.46,-dir*(7+push*14));
      }
      puff(c,0,-18,0,94,34,-.04,snap);
    }else{
      // Close, quick fist. A tight spray of sweat travels past the target.
      puff(c,0,28*push,0,42+push*52,18+push*37,-.13,fade*.84);
      for(let i=0;i<24;i++){
        const k=random(e,73+i),s=random(e,331+i),a=(s-.6)*2.45;
        const r=(34+k*92)*push,x=r*Math.cos(a),y=r*Math.sin(a)+t*t*48;
        c.globalAlpha=clamp(1-t*1.28)*(.48+k*.52);c.fillStyle='#fff1ce';
        streak(c,x*(.82+t*.16),y*(.82+t*.16)-1,x,y,1.1+k,0);
      }
    }
    fragments(c,e,t,e.armored,heavy);
    for(let i=0;i<(heavy?6:4);i++){
      const y=(random(e,i+18)-.5)*(heavy?64:32);
      c.globalAlpha=snap*(.45+random(e,i)*.48);c.fillStyle=i%2?'#fff6df':'#d4b690';
      streak(c,-(heavy?136:93)+push*54+random(e,i+58)*24,y,20*push,y*.23,2+random(e,i)*(heavy?11:6),y*.11);
    }
    haze(c,5,0,heavy?65:38,heavy?48:29,e.armored?'#ffd793':'#ffedcb',snap);
    haze(c,3,0,25,17,'#fffbea',snap);
    c.restore();
  }
  // Separate veins follow the blade, then break up into ballistic droplets.
  // Each vein shares a heading but has its own release time and speed.
  function spray(c,e,t,style,heavy){
    const blade=style==='blade',blunt=style==='fist'||style==='heavy'||style==='blunt';
    const narrow=style==='needle'||style==='bayonet',gun=style==='firearm';
    const force=(blunt?.66:narrow?.76:1)*(heavy?1.12:1)*(e.armored?.76:1)*(.76+Math.min(15,e.hpLoss)*.024);
    const tilt=blade?(e.variant%2?.25:.63):gun?.04:blunt?-.49:-.19;
    const fade=1-clamp((t-.29)/.71),spread=1-Math.exp(-4*t);
    puff(c,1,56*spread*force,24*spread*Math.sin(tilt)+t*t*36,16+86*force*spread,14+45*force*spread,tilt,fade*(blunt?.64:.95));
    const groups=blunt?3:narrow?4:gun?5:7;
    for(let g=0;g<groups;g++){
      const heading=tilt+(random(e,g+240)-.47)*(narrow?.65:1.75)+(g===groups-1?Math.PI:0);
      const speed=(67+random(e,g+79)*111)*force,delay=random(e,g+60)*.1;
      for(let i=0;i<8;i++){
        const j=g*32+i*3,k=random(e,j+110),s=random(e,j+111),v=random(e,j+112);
        const p=clamp((t-delay-i*.009)*1.18);
        if(!p||p===1)continue;
        const stream=i===0&&g!==groups-1,a=heading+(s-.5)*(i<4?.19:.91);
        const d=speed*(stream?.98:.23+k*.94),dx=Math.cos(a)*d,dy=Math.sin(a)*d;
        const f=(heavy?101:69)*(.48+v*.69)*p*p,r=1-Math.exp(-3.8*p);
        const x=dx*r,y=dy*r+f,w=(stream?3.9: .48+v*v*2.36)*(blunt?.59:gun?.72:1)*(1-p*.39);
        const tail=(stream?.95:.09+.13*k)*(1-p)*(1-p);
        const u=x-dx*r*tail,b=y-(dy*r+f*1.7)*tail;
        c.globalAlpha=fade*(.68+.32*v);c.fillStyle='#370708';
        streak(c,u,b,x,y,w*(stream?2.2:1.58),-w);
        c.fillStyle=i%3?'#9b130f':'#760e0c';
        streak(c,u,b-.68,x,y-.68,w*(stream?1.7:1.2),-w);
        c.beginPath();c.ellipse(x,y,w*1.22,w,a,0,Math.PI*2);c.fill();
        if(w>1.07){c.fillStyle='#ec5d3d';c.globalAlpha=fade*.89;streak(c,x-w,y-w*.49,x+w*.48,y-w*.7,.84,.4);}
      }
    }
  }
  function wound(c,e,t,style,heavy){
    const blunt=style==='heavy'||style==='fist'||style==='blunt';
    if(blunt)percussion(c,e,t,heavy);
    else if(style==='powder'){
      dust(c,e,t,'#e2cba4',24,92,1);
      puff(c,0,ease(t)*28,-t*28,55+t*95,31+t*72,-.23,1-t);
      return;
    }else{
      const blade=style==='blade',gun=style==='firearm';
      c.save();c.rotate(blade?(e.variant%2?.25:.63):gun?.04:-.19);
      const len=(blade?103:gun?23:54)*(heavy?1.12:1);
      const a=1-clamp((t-.17)/.6),end=len*(.45+.55*ease(t*4));
      puff(c,1,0,6,len*1.22,gun?32:24,.07,a);
      if(gun){
        // A small entry point surrounded by torn cloth, with no blade trail.
        puff(c,2,2,0,33,27,0,a);
        fragments(c,e,t,e.armored,false);
      }else{
        c.globalAlpha=a;c.fillStyle='#340507';streak(c,-len*.82,-8,end,7,9,10);
        c.fillStyle='#b21e13';streak(c,-len*.74,-9,end,6,5,10);
        c.globalAlpha=clamp(1-t*2.6);c.fillStyle='#fff9df';streak(c,-len,-13,end+12,3,3,14);
        if(e.armored)fragments(c,e,t,true,false);
      }
      haze(c,0,0,gun?29:46,22,'#fff4db',clamp(1-4*t)*.98);c.restore();
    }
    if(e.hpLoss>0)spray(c,e,t,style,heavy);
  }
  function deflect(c,e,t){
    const fade=Math.pow(1-t,1.35);
    fragments(c,e,t,true,false,true);
    haze(c,0,0,37,29,'#ffe6aa',fade);
    c.globalAlpha=fade;c.fillStyle='#fff1d2';streak(c,-10,-35,5,36,4,-21);
    streak(c,-57,12,39,-9,3.5,1);
  }
  function renderImpact(ctx,e){
    // The dissolving figure owns a kill; no luminous HUD ring over it.
    if(e.tag==='enemy_defeat_burst')return visible(e);
    if(e.tag==='guard_break'){if(visible(e))renderGuardBreak(ctx,e);return true;}
    if(!visible(e)||!['combat_contact','parry_contact','guard_contact','status_contact'].includes(e.tag))return false;
    const p=clamp(e.ageMs/e.durationMs),calm=still()||e.calm,t=calm?.28:p,alpha=Math.min(1,(1-p)*2),style=e.attackStyle||'fist';
    const blocked=e.tag==='parry_contact',guard=e.tag==='guard_contact',status=e.tag==='status_contact';
    ctx.save();ctx.translate(e.x,e.y);
    if(guard){
      ctx.strokeStyle='#bbc7b0';ctx.globalAlpha=alpha*.48;ctx.lineWidth=1.7;
      // Two settling folds around the forearms; this is gained guard, not a hit.
      for(let i=0;i<2;i++){const r=20+i*11+(calm?0:t*8);ctx.beginPath();ctx.ellipse(0,8,r,r*.6,-.35,-2.7,-.25);ctx.stroke();}
    }else if(status){
      dust(ctx,e,t,'#bcba8d',12,32,alpha*.6);
    }else{
      ctx.scale(e.direction||1,1);
      if(calm){
        // One stationary mark. No expanding plume, flash or travelling drops.
        ctx.fillStyle=blocked?'#ead6ab':'#a63725';ctx.globalAlpha=.85*(1-p);
        streak(ctx,-28,-8,30,10,blocked?3:6,4);
      }else if(blocked)deflect(ctx,e,t);
      else wound(ctx,e,t,style,e.heavy??(style==='heavy'));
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
  // Build a small alpha mask from the same decoded portrait used by the painter.
  // Never sample the live combat canvas or request a second copy for the mask.
  const silhouettes=new Map();
  function warm(name){
    if(!grainStamps&&!still())prepareGrain();
    if(!name||silhouettes.has(name)||typeof createImageBitmap!=='function')return;
    // Same path resolution as the figure painter (woodcut names are bare).
    const path=name.includes('/')?name:'assets/woodcut/'+name+'.png',entry=G.render.assets.getImageEntry(path),size={resizeWidth:64,resizeHeight:80,resizeQuality:'medium'};
    if(!entry.loaded)return;
    silhouettes.set(name,null);
    const done=bitmap=>{
      const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
      const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);bitmap.close?.();
      const d=g.getImageData(0,0,c.width,c.height).data,a=new Uint8Array(c.width*c.height);for(let k=0;k<a.length;k++)a[k]=d[k*4+3];
      silhouettes.set(name,{w:c.width,h:c.height,a});
    };
    Promise.resolve().then(()=>createImageBitmap(entry.image,size)).then(done).catch(()=>silhouettes.set(name,false));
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
