import { BASE_VIEWPORT, HD_VIEWPORT } from './desktop-viewport.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createVerificationOutput} from './verification-output.mjs';
import {startReference, referenceAction} from './reference-actions.mjs';
import {canonical} from './reference-regent-actions.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = fileURLToPath(await createVerificationOutput('product-experience'));
const report = {scope:'Current source product UI, isolated damaged imports and controlled combat with real C# Session.Apply. Headless muted system browser. No natural-build or physical-device claim.', checks:[], errors:[], missing:[]};
let service, stopped, browser, activePage, log = '';
try {
  const build = await new Promise((resolve,reject) => {
    const child = spawn('dotnet',['build','tests/product-experience-host/ProductExperience.csproj','--artifacts-path',path.join(out,'build'),'--disable-build-servers','--nologo','-v','quiet'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let output = '';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);child.once('error',reject);child.once('exit',code=>resolve({code,output}));
  });
  await fs.writeFile(path.join(out,'build.log'),build.output);assert.equal(build.code,0,'Fixture build failed');
  const assembly = path.join(out,'build/bin/ProductExperience/debug/ProductExperience.dll');
  service = spawn('dotnet',[assembly],{cwd:root,windowsHide:true,env:{...process.env,KGAME_CONTENT_ROOT:root},stdio:['ignore','pipe','pipe']});
  stopped = new Promise(resolve=>service.once('exit',resolve));
  service.stdout.on('data',d=>log+=d);service.stderr.on('data',d=>log+=d);
  const base = await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Experience host startup timed out')),30000);
    service.once('error',e=>{clearTimeout(timer);reject(e);});service.once('exit',c=>{clearTimeout(timer);reject(Error('Experience host exited '+c));});
    service.stdout.on('data',()=>{const m=/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(log);if(m){clearTimeout(timer);resolve(m[1]);}});
  });
  report.service={pid:service.pid,base};
  try{browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});}
  catch(error){if(!/not found|doesn't exist|ENOENT/i.test(error.message))throw error;browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});}
  async function open(touch=false){
    const context=await browser.newContext({viewport:BASE_VIEWPORT,hasTouch:touch,isMobile:touch});
    const page=await context.newPage();page.setDefaultTimeout(20000);
    activePage=page;
    const images=[];
    page.on('request',r=>{if(r.resourceType()==='image')images.push(r.url());});
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/api/run'))report.missing.push(r.url());});
    await page.goto(base+'/rebuild/product.html',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'踏入九城',exact:true}).waitFor();
    const ready=()=>page.waitForFunction(()=>KGameReference.getView()&&document.querySelector('#busy').hidden&&!KGameSceneHandoff.debug().active&&!G.render.sceneEntry.active()&&!G.render.journeyMotion.debug().transition);
    const snap=()=>page.evaluate(()=>({view:KGameReference.getView(),save:JSON.parse(localStorage.getItem(KGameReference.saveKey))}));
    const click=async p=>{const b=await page.locator('#game-canvas').boundingBox();if(touch)await page.touchscreen.tap(b.x+p.x*b.width/1280,b.y+p.y*b.height/720);else await page.mouse.click(b.x+p.x*b.width/1280,b.y+p.y*b.height/720);};
    return{context,page,ready,snap,click,images};
  }
  const flow=await open(),{page,ready,snap}=flow;
  const atlases=await page.evaluate(()=>G.render.journeyAtlas.paths.map(p=>new URL(p,document.baseURI).href));
  const atlasRequests=()=>flow.images.filter(url=>atlases.includes(url));
  assert.deepEqual(atlasRequests(),[],'The menu should not fetch route art');
  await startReference(page,'ironclad','AUDIT110020');await ready();
  assert.deepEqual(atlasRequests(),[atlases[0]],'Only the first map should start loading during the opening');
  for(let i=0;i<8&&(await snap()).view.phase!=='Map';i++){await referenceAction(page);await ready();}
  const original=await snap();assert.equal(original.view.phase,'Map');
  assert.deepEqual(atlasRequests(),[atlases[0]],'Map handoff must reuse the opening request');
  assert.ok(await page.evaluate(()=>G.render.assets.getImageEntry(G.render.journeyAtlas.paths[0]).image.naturalWidth>0));
  report.checks.push('First map fetched once after the menu and before departure, with art ready at handoff');
  await page.locator('#open-pause').click();await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'导入行程记录',exact:true}).click();
  const choose=async save=>{await page.getByLabel('选择行程记录',{exact:true}).setInputFiles({name:'audit-save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});};
  for(const [name,patch] of [
    ['damaged-route-container',{routeVisits:{}}],['damaged-route-entry',{routeVisits:[null]}],['damaged-reading-container',{seenActs:{}}],
    ['damaged-story-container',{storyReads:{}}],['damaged-nemesis-container',{nemesis:{id:null,encounters:{}}}],
    ['damaged-history-entry',{initialContinuity:{history:[null]}}],['damaged-action-entry',{actions:[null]}]
  ]){
    await choose({...original.save,...patch});await page.waitForFunction(()=>document.querySelector('.import-status').textContent.includes('行程记录不完整'));
    assert.equal(await page.locator('.import-confirm').isDisabled(),true,name);
    assert.deepEqual((await snap()).save,original.save,name+' must preserve the current save');
    report.checks.push(name+': rejected before confirmation; current save preserved');
  }
  await page.screenshot({path:path.join(out,'01-damaged-import-rejected.png')});
  await choose({...original.save,actions:[{action:999,target:-1}]});await page.locator('.import-confirm:not([disabled])').waitFor();
  await page.getByRole('button',{name:'导入并继续',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.import-status').textContent==='未能导入。原行程已保留。');
  assert.deepEqual((await snap()).save,original.save);assert.equal(await page.locator('#reader').evaluate(e=>e.open),true);
  report.checks.push('Rejected rule replay leaves current save and import dialog intact');
  // Older exported records may omit presentation metadata entirely.
  const minimal=Object.fromEntries(['schema','rules','character','seed','actions'].map(k=>[k,original.save[k]]));
  await choose(minimal);await page.locator('.import-confirm:not([disabled])').waitFor();await page.getByRole('button',{name:'导入并继续',exact:true}).click();await ready();
  assert.deepEqual(canonical((await snap()).view),canonical(original.view));
  report.checks.push('Valid minimal record imports and replays the same rule state');
  await page.locator('#open-pause').click();await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'导入行程记录',exact:true}).click();
  await choose(original.save);await page.locator('.import-confirm:not([disabled])').waitFor();await page.getByRole('button',{name:'导入并继续',exact:true}).click();await ready();
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'再续前路',exact:true}).click();await ready();
  assert.deepEqual(canonical((await snap()).view),canonical(original.view));
  report.checks.push('Valid full record survives import and browser reload/resume');
  // Continue the same real user flow after import instead of booting multiple
  // resource-heavy source pages. Native Android supplies the touch-host check.
  {
    const touch=false,f=flow,{page,ready,snap,click}=f;
    await page.evaluate(async()=>{await KGameReference.start('ironclad','AUDITPOTION');KGameReference.onboarding.disable();});await ready();
    const points=await page.evaluate(()=>{const s=KGameReference.getState(),h=G.scenes.combat.getHandLayoutBoxes(s)[0],e=G.scenes.combat.getEnemyLayoutBoxes(s)[0];return{hand:{x:h.centerX,y:h.centerY},enemy:{x:e.x+e.width*.5,y:e.y+e.height*.45}};});
    const selection=()=>page.evaluate(()=>{
      const c=KGameReference.getState().combat;
      return {slot:c.hand.findIndex(x=>x.id===c.selectedCardId),reader:document.querySelector('#reader').open};
    });
    const selectHand=async()=>{await click(points.hand);assert.deepEqual(await selection(),{slot:0,reader:false});};
    const cancelled=async()=>{
      assert.deepEqual(await selection(),{slot:-1,reader:false});
      assert.equal((await snap()).view.revision,0);
    };
    await selectHand();await click({x:400,y:200});await cancelled();
    if(!touch){await selectHand();await page.keyboard.press('Escape');await cancelled();}
    await selectHand();await click(points.enemy);await ready();
    const pending=await snap();assert.equal(pending.view.combat.selection.kind,'DiscardToDrawPileTop');
    await page.setViewportSize(HD_VIEWPORT);const tray=await page.locator('#combat-choice').boundingBox();assert.ok(tray.y>=0&&tray.y+tray.height<=HD_VIEWPORT.height,'Pending choice stays inside the resized viewport');await page.setViewportSize(BASE_VIEWPORT);
    await page.locator('#open-pause').click();await page.getByRole('button',{name:'药囊',exact:true}).click();
    const use=page.getByRole('button',{name:'使用',exact:true});assert.equal(await use.isDisabled(),true);
    assert.match(await page.locator('#reader').innerText(),/先完成当前选牌/);
    await use.evaluate(b=>b.click());assert.deepEqual((await snap()).view,pending.view);
    await page.screenshot({path:path.join(out,(touch?'03-touch':'02-pc')+'-pending-potion-disabled.png')});
    await page.locator('#reader-close').click();await page.getByRole('button',{name:'继续行程',exact:true}).click();
    await page.locator('[data-combat-choice="1"]').click();await page.getByRole('button',{name:'确认置顶',exact:true}).click();await ready();
    assert.equal((await snap()).view.combat.selection,null);assert.equal((await snap()).view.combat.draw[0].key,'DEFEND_IRONCLAD');
    // Combat medicine lives in the always-visible belt; its seal opens the same medicine reader.
    await page.locator('#combat-belt .belt-item.potion:not(.empty)').first().click();assert.equal(await page.getByRole('button',{name:'使用',exact:true}).isEnabled(),true);
    await page.getByRole('button',{name:'使用',exact:true}).click();await ready();const used=await snap();
    assert.equal(used.view.potions[0],0);assert.equal(used.view.combat.block,12);
    const end=await page.evaluate(()=>G.scenes.combat.debugGetLayout().endTurn);await click({x:end.x+end.width/2,y:end.y+end.height/2});await ready();
    assert.equal((await snap()).view.combat.turn,used.view.combat.turn+1);
    report.checks.push((touch?'1600x900 touch':'1600x900 mouse')+': blank tap and Escape each cancel without spending the card; pending potion cannot choose a card; explicit choice completes; potion gives 12 block and is consumed; end-turn works');
    await f.context.close();
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);report.passed=true;
}catch(error){report.failure=error.stack;process.exitCode=1;await activePage?.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});}
finally{
  await browser?.close();if(service&&service.exitCode===null)service.kill();if(stopped)await stopped;
  await fs.writeFile(path.join(out,'service.log'),log);await fs.writeFile(path.join(out,'summary.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:!!report.passed,checks:report.checks.length,output:out,failure:report.failure}));
}
