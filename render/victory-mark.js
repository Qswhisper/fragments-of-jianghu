/* Original ink lettering. Its clock follows the existing outcome sound/RAF. */
(function(){
  'use strict';
  const path='assets/ui/victory-ink-v1/atlas.png',A=G.render.assets,U=G.render.canvasUtils,M=G.render.journeyMotion;
  const clamp=n=>Math.max(0,Math.min(1,n));let mark=null;
  // A small opening pair, then the large verdict. Original ink shapes remain.
  const composition=[{x:573,y:205,size:126,tone:'#b5a58a'},{x:700,y:205,size:126,tone:'#b5a58a'},{x:527,y:378,size:274,tone:'#e3d2af'},{x:765,y:375,size:290,tone:'#e3d2af'}];
  if(!window.KGAME_PRODUCT_MODE)A.getImageEntry(path);
  G.render.realisticCombat.assetPaths.push(path);
  const defeatPath='assets/ui/defeat-ink-v1/atlas.png';
  // Tight bounds of the four original brush shapes in the approved 1254² sheet.
  const defeatGlyphs=[
    {crop:[111,112,477,515],x:536,y:312,size:167,tone:'#d2cbb9'},
    {crop:[678,101,501,509],x:732,y:303,size:187,tone:'#d2cbb9'},
    {crop:[106,732,478,427],x:581,y:463,size:83,tone:'#a99d8c'},
    {crop:[674,710,483,468],x:691,y:459,size:91,tone:'#a99d8c'}
  ];
  if(window.KGAME_PRODUCT_MODE)G.render.realisticCombat.assetPaths.push(defeatPath);
  const beat=G.audio.playCombatBeat;
  G.audio.playCombatBeat=function(type,previous,next,...args){
    if(type==='outcome'&&next.combat?.result==='victory'&&mark?.token!==next.combat.feedbackToken)mark={age:0,token:next.combat.feedbackToken};
    return beat.call(this,type,previous,next,...args);
  };
  const update=M.update,reset=M.reset,change=M.change;
  M.update=function(dt,s){update(dt,s);if(mark)mark.age+=Math.max(0,dt);};
  M.reset=function(s){mark=null;return reset(s);};M.change=function(a,b){if(a.scene!==b.scene)mark=null;return change(a,b);};
  function glyph(i){const entry=A.getImageEntry(path);if(!entry.loaded)return null;const img=entry.image,w=img.width/2,h=img.height/2;
    return U.cachedLayer('victory-ink-hierarchy:'+A.getRevision()+':'+i,240,240,2,c=>{c.drawImage(img,(i%2)*w,Math.floor(i/2)*h,w,h,0,0,240,240);c.globalCompositeOperation='source-in';c.fillStyle=composition[i].tone;c.fillRect(0,0,240,240);});
  }
  function defeat(c,s){
    if(!window.KGAME_PRODUCT_MODE||s.combat.result!=='defeat')return false;
    if(G.scenes.combat.feedback.isBusy())return true;
    const motion=G.render.combatDeparture.loss(s);
    if(!motion&&!M.disabled())return true;
    const source=A.getImageEntry(defeatPath);
    if(!source.loaded)return false;
    const time=motion?.time??570;
    const ramp=(start,end)=>{const n=clamp((time-start)/(end-start));return n*n*(3-2*n);};
    const fade=1-ramp(700,930);
    c.save();
    const wash=c.createRadialGradient(640,340,78,640,340,575);
    wash.addColorStop(0,'#090c0e9a');wash.addColorStop(.65,'#090c0e55');wash.addColorStop(1,'#090c0e00');
    c.globalAlpha*=ramp(40,400)*fade;c.fillStyle=wash;c.fillRect(0,0,1280,720);
    c.restore();
    defeatGlyphs.forEach(({crop,x,y,size,tone},i)=>{
      const amount=(i<2?ramp(55,395):ramp(210,510))*fade;
      if(!amount)return;
      const g=U.cachedLayer('defeat-ink:'+A.getRevision()+':'+i,200,200,2,brush=>{
        const scale=200/Math.max(crop[2],crop[3]),w=crop[2]*scale,h=crop[3]*scale;
        brush.drawImage(source.image,...crop,(200-w)/2,(200-h)/2,w,h);
        brush.globalCompositeOperation='source-in';brush.fillStyle=tone;brush.fillRect(0,0,200,200);
      });
      c.save();c.globalAlpha*=amount;
      c.drawImage(g,x-size/2,y-size/2+8*ramp(40,440),size,size);c.restore();
    });
    const brush=A.getImageEntry('assets/ui/combat_health_blood_brush_gpt4ovip_transparent_02_cropped.png');
    if(brush.loaded&&fade){c.save();c.globalAlpha*=ramp(320,540)*fade*.40;c.drawImage(brush.image,551,499,178,7);c.restore();}
    return true;
  }
  function render(c,s){
    if(s.combat.result!=='victory')return;
    if(!mark&&G.scenes.combat.feedback.isBusy())return;
    const reduced=M.disabled(),age=mark?.age??600,depart=s.combat.presentation?.transitionMs??520;
    // The last hit can finish one frame before the reward clock starts.
    // During that gap transitionMs is still its initial zero.
    const waiting=s.referenceView&&s.combat.presentation?.pendingScene!=='reward';
    const fade=waiting||G.scenes.combat.feedback.isBusy()?1:clamp(depart/150),ready=reduced||!mark;
    c.save();const wash=c.createRadialGradient(640,350,90,640,350,510);wash.addColorStop(0,'#080c1058');wash.addColorStop(.65,'#080c1030');wash.addColorStop(1,'#080c1000');c.globalAlpha=fade;c.fillStyle=wash;c.fillRect(0,0,1280,720);
    for(let i=0;i<4;i++){
      const t=ready?1:clamp((age-i*98)/115);if(!t)continue;
      const image=glyph(i);if(!image)continue;const {x,y,size}=composition[i],ease=1-Math.pow(1-t,3),scale=ready?1:1+(1-ease)*(i<2?.12:.24);
      c.save();c.globalAlpha=fade*Math.min(1,t*3);c.translate(x,y+(ready?0:(1-ease)*-12));c.scale(scale,scale);c.rotate(ready?0:(1-ease)*(i%2?.025:-.025));c.drawImage(image,-size/2,-size/2,size,size);c.restore();
    }
    const finish=ready?1:clamp((age-310)/160),brush=A.getImageEntry('assets/ui/combat_health_blood_brush_gpt4ovip_transparent_02_cropped.png');c.globalAlpha=fade*finish*.76;if(brush.loaded)c.drawImage(brush.image,435,484,400,12);c.restore();
  }
  G.render.victoryMark={render,defeat,prepareDefeat:()=>A.getImageEntry(defeatPath).image.decode().catch(()=>{}),
    debug:()=>({active:!!mark,age:mark?.age??null,visibleLetters:mark?(M.disabled()?4:Math.min(4,Math.max(0,Math.ceil(mark.age/98)))):0,text:'破敌得胜'})};
})();
