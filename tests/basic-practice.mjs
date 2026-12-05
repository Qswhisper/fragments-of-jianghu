import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createVerificationOutput} from './verification-output.mjs';
import {clickRegentMove,canonical} from './reference-regent-actions.mjs';
import {referenceAction} from './reference-actions.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),out=fileURLToPath(await createVerificationOutput('basic-practice'));
const report={scope:'Isolated source practice: real rule results, failed attempts, checkpoints, replay and actual mouse interactions. No human learning claim.',checks:[],errors:[]};
let service,browser,stdout='',stderr='';
const check=(name)=>report.checks.push(name);
try{
  let assembly=process.argv[process.argv.indexOf('--assembly')+1];
  if(!process.argv.includes('--assembly')){
    const artifacts=path.join(out,'build');
    const build=await new Promise((resolve,reject)=>{const p=spawn('dotnet',['build','rebuild/engine/KGame.Rebuild.csproj','--artifacts-path',artifacts,'--disable-build-servers','--nologo','-v','quiet'],{cwd:root,windowsHide:true});let log='';p.stdout.on('data',d=>log+=d);p.stderr.on('data',d=>log+=d);p.on('error',reject);p.on('exit',code=>resolve({code,log}));});
    await fs.writeFile(path.join(out,'build.log'),build.log);assert.equal(build.code,0);assembly=path.join(artifacts,'bin/KGame.Rebuild/debug/KGame.Rebuild.dll');
  }
  service=spawn('dotnet',[assembly],{cwd:root,windowsHide:true,env:{...process.env,KGAME_CONTENT_ROOT:root,KGAME_BIND_URL:'http://127.0.0.1:0',KGAME_PARENT_PID:String(process.pid)}});
  service.stdout.on('data',d=>stdout+=d);service.stderr.on('data',d=>stderr+=d);
  const base=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Host timeout')),30000);service.on('error',reject);service.stdout.on('data',()=>{const m=/Now listening on: (http:\/\/127.0.0.1:\d+)/.exec(stdout);if(m){clearTimeout(t);resolve(m[1]);}});});
  report.service={pid:service.pid,base,assembly};
  const request=async(name,data,status=200)=>{const r=await fetch(base+'/api/'+name,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;};
  let v=await request('practice',{});
  const command=async(kind,extra={})=>v=await request('practice-step',{id:v.id,revision:v.revision,kind,...extra});
  const move=async(key)=>{const index=key==='end'?v.combat.hand.length:v.combat.hand.findIndex(c=>c.key===key);return command('move',{action:index,target:key==='STRIKE_IRONCLAD'||key==='IRON_WAVE'?0:-1});};
  await request('practice-step',{id:v.id,revision:v.revision,kind:'move',action:1},400);check('Unavailable lesson action rejected');
  await move('STRIKE_IRONCLAD');assert.equal(v.combat.energy,2);assert.equal(v.combat.enemies[0].hp,24);assert.equal(v.combat.discard.length,1);
  await move('DEFEND_IRONCLAD');assert.equal(v.combat.block,5);await command('answer',{value:8});assert.equal(v.practice.stage,'predict');await command('answer',{value:3});await move('end');
  assert.equal(v.hp,77);assert.equal(v.combat.block,0);assert.equal(v.combat.energy,3);assert.equal(v.combat.hand.length,5);assert.equal(v.combat.draw.length,0);assert.equal(v.combat.discard.length,3);check('8 attack minus 5 block loses 3 HP; energy and piles settle correctly');
  await command('continue');await move('end');assert.equal(v.combat.hand.length,5);assert.equal(v.combat.draw.length,3);assert.equal(v.combat.discard.length,0);check('Discard actually shuffles into draw pile');
  await command('continue');await move('end');assert.equal(v.practice.stage,'failed');assert.equal(v.practice.lost,9);check('Premature end does not pass independent practice');
  await command('retry');await move('DEFEND_IRONCLAD');await move('STRIKE_IRONCLAD');await move('DEFEND_IRONCLAD');await move('end');assert.equal(v.practice.stage,'passed');assert.equal(v.practice.lost,0);assert.equal(v.practice.dealt,6);check('Changed hand independently blocks 9 and deals damage');
  await command('continue');await move('STRIKE_IRONCLAD');
  for(let i=0;i<5&&v.practice.stage==='loot';i++)await command('move',{action:0});
  assert.equal(v.practice.stage,'reward');assert.equal(v.rewards.cards[0].key,'IRON_WAVE');await command('move',{action:0});assert.equal(v.deck.length,9);await command('continue');
  assert.equal(v.combat.hand[0].key,'IRON_WAVE');assert.equal(v.combat.hand.length+v.combat.draw.length+v.combat.discard.length,9);await move('IRON_WAVE');assert.equal(v.practice.stage,'done');assert.equal(v.combat.block,5);assert.equal(v.combat.enemies[0].hp,25);check('Reward adds one card to same deck and next fight executes its damage and block');
  const replay=await request('practice',{commands:v.practice.history});assert.deepEqual(canonical(replay),canonical(v));
  await request('practice-step',{id:v.id,revision:0,kind:'retry'},409);check('Full command replay matches and stale revisions rejected');
  report.completed=v;
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-timer-throttling']});
  const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>report.errors.push(e.message));page.setDefaultTimeout(30000);
  const ready=()=>page.waitForFunction(()=>window.KGameReference?.getView()&&document.querySelector('#busy').hidden&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.render.journeyMotion.debug().transition&&!G.scenes.combat.feedback.isBusy());
  const state=()=>page.evaluate(()=>KGameReference.getView());
  report.coach=[];
  async function auditCoach(){
    await page.waitForFunction(()=>!document.querySelector('#basic-practice').hidden&&document.querySelector('#basic-practice').dataset.stage===KGameReference.getView().practice.stage);
    const lesson=(await state()).practice,stage=lesson.stage,variant=stage==='predict'?stage+'-'+(lesson.answer<0?'question':'answer-'+lesson.answer):stage;
    if(report.coach.some(x=>x.variant===variant))return;
    for(const size of [{width:1280,height:720},{width:800,height:450},{width:640,height:360}]){
      await page.setViewportSize(size);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const layout=await page.evaluate(()=>{const p=document.querySelector('.practice-coach'),r=p.getBoundingClientRect(),f=p.querySelector('.practice-facts');return{stage:document.querySelector('#basic-practice').dataset.stage,text:[...p.querySelectorAll('p:not([hidden])')].map(x=>x.innerText).join(''),highlights:p.querySelectorAll('strong').length,overflow:p.scrollHeight-p.clientHeight,horizontal:p.scrollWidth-p.clientWidth,buttons:[...p.querySelectorAll('button')].map(b=>{const a=b.getBoundingClientRect();return{label:b.textContent,inside:a.top>=r.top&&a.bottom<=r.bottom+1};}),figures:f.hidden?[]:[...f.querySelectorAll('.practice-figure strong')].map(x=>x.textContent)};});
      if(['attack','block','cycle','recycled','passed','finish','reward','newcard'].includes(stage))assert.deepEqual(layout.figures,[],stage+' must focus on its operation, not duplicate card/HUD values');
      if(['predict','settled','failed','next'].includes(stage))assert.ok(layout.figures.length>0,stage+' needs values for reasoning or comparison');
      assert.ok([...layout.text].length<=50,JSON.stringify({size,layout}));assert.ok(layout.highlights>0,JSON.stringify({size,layout}));assert.ok(layout.overflow<=1&&layout.horizontal<=1,JSON.stringify({size,layout}));assert.ok(layout.buttons.every(b=>b.inside),JSON.stringify({size,layout}));report.coach.push({stage,variant,size,...layout});
      if(['predict','settled','challenge','done'].includes(stage))await page.screenshot({path:path.join(out,`focus-${variant}-${size.width}.png`)});
    }
    await page.setViewportSize({width:1280,height:720});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }
  await page.goto(base+'/rebuild/product.html',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'踏入九城',exact:true}).click();await page.getByRole('button',{name:'入城',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'先练基础（推荐）',exact:true}).count(),0);check('First journey goes directly to professions; isolated legacy practice remains a technical compatibility route');
  const normal={schema:1,rules:'kgame-wuxia-0.107.1-r8',character:'silent',seed:'PRACTICESAFE',actions:[]};
  await page.evaluate(s=>{localStorage.setItem('kgame-reference-v1',JSON.stringify(s));localStorage.setItem('kgame-reference-v1-continuity',JSON.stringify({attempt:3}));},normal);
  await page.goto(base+'/rebuild/product.html?practice=1',{waitUntil:'domcontentloaded'});await ready();await page.locator('#basic-practice:not([hidden])').waitFor();
  await auditCoach();
  await page.screenshot({path:path.join(out,'01-guided-attack.png')});
  const uiMove=async(key)=>{const v=await state(),i=key==='end'?v.combat.hand.length:v.combat.hand.findIndex(c=>c.key===key);await clickRegentMove(page,{action:i,target:key==='STRIKE_IRONCLAD'||key==='IRON_WAVE'?0:-1});await ready();await auditCoach();};
  const uiCommand=async(label)=>{await page.getByRole('button',{name:label,exact:true}).click();await ready();await auditCoach();};
  await uiMove('STRIKE_IRONCLAD');await uiMove('DEFEND_IRONCLAD');await uiCommand('8 点');assert.equal((await state()).practice.stage,'predict');await uiCommand('3 点');await uiMove('end');assert.equal((await state()).hp,77);
  await page.screenshot({path:path.join(out,'02-settlement.png')});
  const checkpoint=canonical(await state());await page.reload({waitUntil:'domcontentloaded'});await ready();assert.deepEqual(canonical(await state()),checkpoint);check('Actual UI actions and reload restore exact lesson checkpoint');
  await uiCommand('看牌堆循环');await uiMove('end');await uiCommand('我来试一回合');await page.screenshot({path:path.join(out,'03-independent.png')});
  await uiMove('end');assert.equal((await state()).practice.stage,'failed');await uiCommand('重试这一回合');await uiMove('STRIKE_IRONCLAD');await uiMove('DEFEND_IRONCLAD');await uiMove('DEFEND_IRONCLAD');await uiMove('end');await uiCommand('继续收尾');await uiMove('STRIKE_IRONCLAD');
  for(let i=0;i<5&&(await state()).practice.stage==='loot';i++){await referenceAction(page,0);await ready();await auditCoach();}
  await page.screenshot({path:path.join(out,'04-reward.png')});await referenceAction(page,0);await ready();await auditCoach();await uiCommand('带进下一场');await uiMove('IRON_WAVE');await page.screenshot({path:path.join(out,'05-complete.png')});
  await page.getByRole('button',{name:'选择流派入城',exact:true}).click();await page.getByRole('button',{name:'贴身短打',exact:true}).waitFor();
  for(const name of ['吹命刀','下三滥','外家横练','贴身短打'])assert.equal(await page.getByRole('button',{name,exact:true}).count(),1);
  const isolation=await page.evaluate(()=>({save:JSON.parse(localStorage.getItem('kgame-reference-v1')),carry:JSON.parse(localStorage.getItem('kgame-reference-v1-continuity')),status:JSON.parse(localStorage.getItem('kgame-reference-v1-practice-status')),hints:JSON.parse(localStorage.getItem('kgame-reference-v1-onboarding'))}));assert.deepEqual(isolation.save,normal);assert.deepEqual(isolation.carry,{attempt:3});assert.equal(isolation.status.completed,true);assert.ok(!isolation.hints.seen.includes('stars')&&!isolation.hints.seen.includes('prepared'));check('Completion preserves normal run/carry and all four professions; class hints still unread');
  await page.goto(base+'/rebuild/product.html?practice=1',{waitUntil:'domcontentloaded'});await ready();assert.equal((await state()).practice.stage,'done');await uiCommand('从头再练');assert.equal((await state()).practice.stage,'attack');
  await page.setViewportSize({width:800,height:450});await page.screenshot({path:path.join(out,'06-compact.png')});await page.getByRole('button',{name:'退出练习',exact:true}).click();await page.getByRole('button',{name:'再续前路',exact:true}).waitFor();check('Replay, restart and exit remain available alongside an existing journey');
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.failure=e.stack;process.exitCode=1;}
finally{await browser?.close();if(service&&!service.killed)service.kill();await fs.writeFile(path.join(out,'host.log'),stdout+stderr);await fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({out,passed:!!report.passed,checks:report.checks,failure:report.failure}));}
