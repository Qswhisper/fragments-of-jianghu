import { BASE_VIEWPORT, PC_VIEWPORTS, checkGameCanvas } from './desktop-viewport.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createVerificationOutput} from './verification-output.mjs';
import {featureNativePC} from './feature-native-pc.mjs';
import {referenceAction} from './reference-actions.mjs';
import {clickRegentMove,canonical} from './reference-regent-actions.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const arg=(n,d)=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:d;
const baseline=process.argv.includes('--baseline');
const out=process.argv.includes('--output')?path.resolve(root,arg('--output')):fileURLToPath(await createVerificationOutput('onboarding-redesign'));
if(process.argv.includes('--output'))await fs.mkdir(out,{recursive:false});
const report={scope:'Native Windows offscreen renderer; hidden muted isolated profile; one controlled seed paired against 110027; actual mouse input and actual C# settlements. No human-comprehension or physical Android performance claim.',baseline,checks:[],errors:[],checkpoints:{}};
const nativeBundle=arg('--native-bundle',null);
const native=nativeBundle?featureNativePC(chromium,path.resolve(nativeBundle),path.join(out,'profile'),report):null;
let page,browser,service,stdout='';
try{
 if(native)({page}=await native.launch());
 else{
  report.scope='Current source normal journey by mouse in hidden muted system Chrome; isolated profile, real C# settlements, browser reload. No native cold-resume claim.';
  const artifacts=path.join(out,'build');const build=await new Promise((resolve,reject)=>{const p=spawn('dotnet',['build','rebuild/engine/KGame.Rebuild.csproj','--artifacts-path',artifacts,'--disable-build-servers','--nologo','-v','quiet'],{cwd:root,windowsHide:true});let log='';p.stdout.on('data',d=>log+=d);p.stderr.on('data',d=>log+=d);p.once('error',reject);p.once('exit',code=>resolve({code,log}));});await fs.writeFile(path.join(out,'build.log'),build.log);assert.equal(build.code,0);
  service=spawn('dotnet',[path.join(artifacts,'bin/KGame.Rebuild/debug/KGame.Rebuild.dll')],{cwd:root,windowsHide:true,env:{...process.env,KGAME_CONTENT_ROOT:root,KGAME_BIND_URL:'http://127.0.0.1:0',KGAME_PARENT_PID:String(process.pid)}});service.stdout.on('data',d=>stdout+=d);
  const base=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Host timeout')),30000);service.once('error',reject);service.stdout.on('data',()=>{const m=/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);if(m){clearTimeout(t);resolve(m[1]);}});});
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});page=await browser.newPage({viewport:BASE_VIEWPORT});page.on('pageerror',e=>report.errors.push(e.message));await page.goto(base+'/rebuild/product.html',{waitUntil:'domcontentloaded'});
 }
 const press=n=>page.getByRole('button',{name:n,exact:true}).click();
 const ready=()=>page.waitForFunction(()=>KGameReference.getView()&&document.querySelector('#busy').hidden&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.render.journeyMotion.debug().transition&&!G.scenes.combat.feedback.isBusy()&&!G.render.rewardDraftMotion.locksControls(KGameReference.getState()));
 // Current source is tested at DPR 1. Historical bundles retain their original raster.
 const checkRaster=async size=>{
  await checkGameCanvas(page);
  if(baseline||native)return;
  await page.waitForFunction(({width,height})=>{
   const c=document.querySelector('#game-canvas'),t=c.getContext('2d').getTransform();
   return c.width===width&&c.height===height&&c.logicalWidth===1280&&c.logicalHeight===720&&
    c.renderScale===width/1280&&t.a===c.renderScale&&t.d===c.renderScale;
  },size,{timeout:5000});
 };
 const shot=async n=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await checkRaster(page.viewportSize());await page.screenshot({path:path.join(out,n+'.png')});};
 const checkpoint=async n=>report.checkpoints[n]=canonical(await page.evaluate(()=>KGameReference.getView()));
 await page.waitForFunction(()=>!KGameSceneHandoff.debug().active&&G.render.assets.getImageEntry(G.render.journeyEntry.paths.menu).loaded);
 await shot('01-menu');await press('设置');await shot('02-settings');if(!baseline)assert.equal(await page.locator('.settings-onboarding').count(),0);await page.locator('#reader-close').click();
 await press('踏入九城');
 if(baseline){await page.getByRole('button',{name:'直接选择流派',exact:true}).waitFor();await shot('03-entry');await press('直接选择流派');}
 else{await page.getByRole('button',{name:'入城',exact:true}).waitFor();assert.equal(await page.locator('#reader[open]').count(),0);}
 await page.waitForFunction(()=>document.querySelector('#entry-ui').dataset.artReady==='true'&&!KGameSceneHandoff.debug().active&&!KGameEntryMotion.debug().kind);
 assert.equal(await page.locator('[data-style]:not(:disabled)').count(),4);await shot('04-professions');
 await press('行程种子');await page.locator('#seed').fill('925287068194');await press('确定');await press('入城');await ready();await shot('05-opening');
 await referenceAction(page);await ready();await shot('06-contact');await referenceAction(page,1);await ready();await referenceAction(page);await ready();await shot('07-map');
 await page.locator('[data-reference-action="route-1:1"]').click();await shot('08-route-preview');await press('前往此处');await ready();await checkpoint('combat');
 await page.waitForFunction(()=>!document.querySelector('#onboarding-layer').hidden);await shot('09-combat');
 if(!baseline){
  for(const size of [...PC_VIEWPORTS].reverse()){
   await page.setViewportSize(size);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await checkRaster(size);
   const layout=await page.locator('.onboarding-coach').evaluate(p=>{
    const r=p.getBoundingClientRect();
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:p.scrollWidth-p.clientWidth,viewport:[innerWidth,innerHeight]};
   });
   assert.ok(layout.left>=0&&layout.right<=size.width+1&&layout.top>=0&&layout.bottom<size.height*.76&&layout.overflow<=1,JSON.stringify(layout));
   (report.layouts??=[]).push(layout);
   if(size.width===BASE_VIEWPORT.width)await shot('09-combat-1600');
  }
  report.checks.push('Notes fit 1600, 1920 and 2560 widths without covering the hand or action controls');
  if(!native)report.checks.push('Canvas backing pixels follow window size through combat, spoils and card choice');
 }
 const move=async key=>{const v=await page.evaluate(()=>KGameReference.getView()),i=key==='end'?v.combat.hand.length:v.combat.hand.findIndex(c=>c.key===key);assert.ok(i>=0);await clickRegentMove(page,{action:i,target:key!=='end'&&v.combat.hand[i].target==='AnyEnemy'?v.combat.enemies.findIndex(e=>e.hp>0):-1});await ready();};
 await move('STRIKE_IRONCLAD');await checkpoint('attack');await shot('10-attack');
 await move('DEFEND_IRONCLAD');await checkpoint('defend');await shot('11-defend');
 await move('end');await checkpoint('turn');await shot('12-turn');
 for(let n=0;n<50;n++){
  const v=await page.evaluate(()=>KGameReference.getView());if(v.phase!=='Combat')break;
  const legal=v.actions.filter(i=>i<v.combat.hand.length),i=legal.find(i=>v.combat.hand[i].target==='AnyEnemy')??legal[0]??v.combat.hand.length;
  await clickRegentMove(page,{action:i,target:i<v.combat.hand.length&&v.combat.hand[i].target==='AnyEnemy'?v.combat.enemies.findIndex(e=>e.hp>0):-1});await ready();
 }
 assert.equal((await page.evaluate(()=>KGameReference.getView())).phase,'RelicReward');await checkpoint('spoils');await shot('13-spoils');
 await referenceAction(page,1);await ready();await page.waitForFunction(()=>KGameReference.getState()?.reward?.mode==='card'&&document.querySelector('[data-reference-action^="choice-"]'));await checkpoint('cards');await shot('14-card-choice');
 if(!baseline&&!native){
  // This draft mixes tagged and untagged cards. Check the painted paper, not
  // just the hitboxes, which stay aligned even if a sheet covers the bottom rail.
  const margins=await page.evaluate(()=>{
   const c=document.querySelector('#game-canvas'),ctx=c.getContext('2d'),box=c.getBoundingClientRect();
   const scale=c.width/box.width;
   return Array.from(document.querySelectorAll('[data-reference-action^="choice-"]'),button=>{
    const b=button.getBoundingClientRect(),w=b.width*scale;
    const bottom=Math.round((b.bottom-box.top)*scale),depth=Math.round(w*.12);
    const x=Math.round((b.left-box.left)*scale+w*.25),span=Math.round(w*.5);
    const pixels=ctx.getImageData(x,bottom-depth,span,depth).data;
    for(let row=depth-1;row>=0;row--){
     let paper=0;
     for(let col=0;col<span;col++){
      const i=4*(row*span+col);
      if(pixels[i]>150&&pixels[i+1]>110)paper++;
     }
     if(paper>span/2)return depth-1-row;
    }
    return -1;
   });
  });
  assert.equal(margins.length,3);
  assert.ok(Math.min(...margins)>0&&Math.max(...margins)-Math.min(...margins)<=2,JSON.stringify(margins));
  report.draftMargins=margins;
  report.checks.push('Tagged and untagged draft cards keep the same exposed bottom rail');
 }
 await referenceAction(page,1);await ready();await checkpoint('new-card');await shot('15-new-card');
 if(!baseline){
  if(process.argv.includes('--compare')){const prior=JSON.parse(await fs.readFile(path.resolve(root,arg('--compare')),'utf8'));for(const [name,v]of Object.entries(report.checkpoints))assert.deepEqual(v,prior.checkpoints[name],name+' rules diverged');report.checks.push('Seven real rule checkpoints and choices match 110027 exactly');}
  assert.equal(await page.locator('.onboarding-next').count(),0);
  await page.locator('#open-pause').click();await press('行路手册');await shot('16-handbook');
  assert.equal(await page.getByRole('button',{name:/基础练习|特色机制练习/}).count(),0);
  await press('关闭自动提示');await page.locator('#reader-close').click();await page.locator('#reader-close').click().catch(()=>{});
  const before=canonical(await page.evaluate(()=>KGameReference.getView()));if(native){await native.close();({page}=await native.launch());}else await page.reload({waitUntil:'domcontentloaded'});await press('再续前路');await ready();
  assert.deepEqual(canonical(await page.evaluate(()=>KGameReference.getView())),before);assert.equal(await page.evaluate(()=>KGameReference.onboarding.debug().enabled),false);await shot('17-cold-restored');
  report.checks.push('Single handbook entry, no acknowledgement buttons, closed guidance and '+(native?'real native cold resume':'browser reload')+' preserved');
 }
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.failure=e.stack;process.exitCode=1;await page?.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});}
finally{if(native)await native.close();else await browser?.close();if(service?.exitCode===null)service.kill();await fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({out,passed:!!report.passed,checks:report.checks,failure:report.failure}));}
