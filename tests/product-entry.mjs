import { BASE_VIEWPORT } from './desktop-viewport.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createVerificationOutput} from './verification-output.mjs';
import {referenceAction} from './reference-actions.mjs';
import {canonical} from './reference-regent-actions.mjs';

// Build the current source in isolation: a retained binary can hide entry regressions.
const root = fileURLToPath(new URL('../', import.meta.url));
const output = await createVerificationOutput('product-entry');
const out = fileURLToPath(output);
const report = {scope:'Current source HTTP product entry, four profession buttons, one rule choice and browser reload/resume. Isolated headless muted Chrome; no native disk, device performance or human experience claim.', errors:[], failedRequests:[]};
let service, stopped, browser, stdout = '', stderr = '';

async function run(command, args, log) {
  const result = await new Promise((resolve, reject) => {
    const child = spawn(command, args, {cwd:root, windowsHide:true, stdio:['ignore','pipe','pipe']});
    let text = '';
    child.stdout.on('data', data => text += data);
    child.stderr.on('data', data => text += data);
    child.once('error', reject);
    child.once('exit', code => resolve({code, text}));
  });
  await fs.writeFile(path.join(out, log), result.text);
  assert.equal(result.code, 0, command + ' failed; see ' + path.join(out, log));
}

try {
  await run(process.execPath, ['tests/check-runtime.mjs','--entry','rebuild/product.html'], 'syntax.log');
  const artifacts = path.join(out, 'build');
  await run('dotnet', ['build','rebuild/engine/KGame.Rebuild.csproj','--artifacts-path',artifacts,'--disable-build-servers','--nologo','-v','quiet'], 'build.log');
  const assembly = path.join(artifacts, 'bin','KGame.Rebuild','debug','KGame.Rebuild.dll');
  await fs.access(assembly);
  service = spawn('dotnet', [assembly], {cwd:root, windowsHide:true, env:{...process.env, KGAME_CONTENT_ROOT:root, KGAME_BIND_URL:'http://127.0.0.1:0', KGAME_PARENT_PID:String(process.pid)}, stdio:['ignore','pipe','pipe']});
  stopped = new Promise(resolve => service.once('exit', resolve));
  service.stdout.on('data', data => stdout += data);
  service.stderr.on('data', data => stderr += data);
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Product rule host startup timed out')), 30000);
    service.once('error', error => {clearTimeout(timer); reject(error);});
    service.once('exit', code => {clearTimeout(timer); reject(Error('Product rule host exited: ' + code));});
    service.stdout.on('data', () => {
      const match = /Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
      if (match) {clearTimeout(timer); resolve(match[1]);}
    });
  });
  report.service = {pid:service.pid, base, assembly};
  report.entries = [];
  for (const entry of ['/', '/rebuild/product.html', '/rebuild/play.html']) {
    const response = await fetch(base + entry), html = await response.text();
    assert.equal(response.status, 200, entry);
    const product = html.includes('data-kgame-product="1"');
    assert.equal(product, entry !== '/rebuild/play.html', entry);
    report.entries.push({entry, status:response.status, product});
  }
  assert.equal((await fetch(base + '/.env')).status, 404);
  try {browser = await chromium.launch({channel:'chrome', headless:true, args:['--mute-audio']});}
  catch (error) {
    if (!/not found|doesn't exist|ENOENT/i.test(error.message)) throw error;
    browser = await chromium.launch({channel:'msedge', headless:true, args:['--mute-audio']});
  }
  const page = await browser.newPage({viewport:BASE_VIEWPORT});
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('response', response => {if (response.status() >= 400) report.failedRequests.push({url:response.url(), status:response.status()});});
  const ready = () => page.waitForFunction(() => KGameReference.getView() && document.querySelector('#busy').hidden && !KGameSceneHandoff.debug().active && !G.render.sceneEntry.active() && !G.render.journeyMotion.debug().transition);
  const snapshot = () => page.evaluate(() => ({view:KGameReference.getView(), save:JSON.parse(localStorage.getItem(KGameReference.saveKey))}));
  await page.goto(base + '/rebuild/product.html', {waitUntil:'domcontentloaded'});
  await page.getByRole('button', {name:'踏入九城', exact:true}).click();
  assert.equal(await page.getByRole('button', {name:'直接选择流派', exact:true}).count(),0);
  await page.getByRole('button', {name:'贴身短打', exact:true}).waitFor();
  report.professions = ['吹命刀','下三滥','外家横练','贴身短打'];
  for (const name of report.professions) assert.equal(await page.getByRole('button', {name, exact:true}).count(), 1);
  // Include a tap on the default school and quick changes before the reader opens.
  report.schoolCues = [];
  for (const [i, style] of ['blade','dirty','iron','combo'].entries()) {
    await page.getByRole('button', {name:report.professions[i], exact:true}).click();
    const cue = await page.evaluate(() => G.audio.getDebugState().history
      .filter(e => e.name === 'audio:asset_sfx').at(-1)?.meta);
    assert.equal(cue?.src, 'assets/audio/sfx/impact-v3/' + (style === 'dirty' ? 'dart' : style) + '.wav');
    report.schoolCues.push(cue.src);
  }
  const starter = page.locator('#reader[open].starter-reading');
  for (let i = 0; i < 2; ++i) {
    await page.getByRole('button', {name:'起手招式', exact:true}).click();
    await starter.locator('.cards canvas[data-art-ready="true"]').nth(3).waitFor();
    assert.match(await starter.innerText(), /贴身短打/);
    assert.equal(await starter.locator('.cards canvas').count(), 4);
    await starter.locator('#reader-close').click();
  }
  await page.getByRole('button', {name:'行程种子', exact:true}).click();
  await page.locator('#seed').fill('CONTINUE110020');
  await page.getByRole('button', {name:'确定', exact:true}).click();
  await page.getByRole('button', {name:'入城', exact:true}).click();
  await ready();
  assert.equal(await page.evaluate(() => KGameReference.productMode), true);
  assert.equal((await snapshot()).view.rules, 'kgame-wuxia-0.107.1-r16');
  assert.equal((await snapshot()).view.character, 'defect');
  for (let i = 0; i < 8 && (await snapshot()).save.actions.length === 0; i++) {
    await referenceAction(page);
    await ready();
  }
  const before = await snapshot();
  assert.equal(before.save.actions.length, 1, 'One real rule choice must be persisted');
  await page.screenshot({path:path.join(out, 'started.png')});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button', {name:'再续前路', exact:true}).click();
  await ready();
  const after = await snapshot();
  assert.deepEqual(canonical(after.view), canonical(before.view));
  assert.deepEqual(after.save.actions, before.save.actions);
  report.resume = {before, after, equal:true, kind:'Same isolated browser context reload; not a native process cold restore'};
  report.presentation = await page.evaluate(() => KGameReference.presentationRevision);
  await page.screenshot({path:path.join(out, 'restored.png')});
  // This exported r10 sequence reaches a different hand on A0. A default-level
  // preflight used to reject it even though normal resume worked.
  const fifth = {schema:1, character:'regent', seed:'POSTASCENSION', rules:'kgame-wuxia-0.107.1-r10', ascension:5,
    actions:[[0,-1],[0,-1],[0,-1],[0,0],[0,0],[0,0],[0,-1],[1,-1],[0,0],[0,-1],[0,-1],[2,-1]].map(([action,target])=>({action,target}))};
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'设置',exact:true}).click();
  await page.getByRole('button',{name:'导入行程记录',exact:true}).click();
  const chooseFile = s => page.locator('#reader input[type=file]').setInputFiles({
    name:'journey.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(s))
  });
  await chooseFile({...fifth,ascension:11});
  await page.locator('.import-status').filter({hasText:'行程记录不完整'}).waitFor();
  assert.equal(await page.locator('.import-confirm').isDisabled(),true);
  assert.equal((await snapshot()).save.seed, before.save.seed);
  await chooseFile(fifth);
  await page.locator('.import-confirm').click();
  await ready();
  const restored = await snapshot();
  assert.equal(restored.view.hp,53);
  assert.equal(restored.view.ascension,5);
  assert.equal(restored.save.rules,fifth.rules);
  assert.deepEqual(restored.save.actions,fifth.actions);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'再续前路',exact:true}).click();
  await ready();
  assert.deepEqual(canonical((await snapshot()).view),canonical(restored.view));
  report.fifthImport = {revision:restored.view.revision, hp:restored.view.hp, equal:true};

  // Unlocking a warrant used to shrink every school's row, including locked
  // schools. Keep the kit accurate and the street clear at touch size.
  const touch = await browser.newPage({viewport:BASE_VIEWPORT,hasTouch:true,isMobile:true,deviceScaleFactor:1});
  touch.on('pageerror', error => report.errors.push(error.message));
  await touch.goto(base+'/rebuild/product.html');
  const tap = name => touch.getByRole('button',{name,exact:true}).tap();
  const street = async () => {
    await touch.locator('#entry-ui.street-preparation[data-art-ready="true"]').waitFor();
    return touch.evaluate(() => G.render.stylePreparation.debug());
  };
  await tap('踏入九城');
  const first = await street();
  const centers = state => state.layout.rows.map(r=>r.center);
  assert.deepEqual(centers(first),[277,364,451,544]);
  assert.equal(first.description.length,2);
  await touch.evaluate(()=>localStorage.setItem(KGameReference.saveKey+'-ascension',
    JSON.stringify({schema:1,levels:{ironclad:5,silent:10,regent:0,defect:1}})));
  await touch.reload();
  await tap('踏入九城');
  for(const [i,level] of [5,10,0,1].entries()){
    await tap(report.professions[i]);
    const sheet=await street();
    assert.deepEqual(centers(sheet),centers(first));
    assert.equal(sheet.warrant.level,level);
    assert.equal(sheet.description.length,1);
    assert.equal(sheet.opening.level,level);
    if(level===10){
      await tap('起手招式');
      const text=await touch.locator('#reader[open].starter-reading').innerText();
      for(const stat of ['56/70','13 张','药位 2','烙印'])assert.ok(text.includes(stat),stat);
      await touch.locator('#reader-close').tap();
    }
  }
  assert.equal(await touch.evaluate(()=>localStorage.getItem(KGameReference.saveKey)),null);
  await touch.context().close();

  // Reach a defeat with legal inputs, then read the last turn on a detached
  // session. Incomplete runs have no exchange and the original can still finish.
  async function post(path,body){
    const res=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(res.status,200,path);
    return res.json();
  }
  const journey={character:'silent',seed:'BR8000002',rules:'kgame-wuxia-0.107.1-r14',
    actions:[0,0,0,2,0,0].map(action=>({action,target:-1}))};
  let runView=await post('run',journey);
  assert.deepEqual(await post('read-last-exchange',journey),{exchange:null});
  for(let i=0;i<40&&runView.phase==='Combat';i++){
    const action=runView.combat.selection?runView.actions[0]:runView.combat.hand.length;
    const move={action,target:-1};
    runView=await post('step',{id:runView.id,revision:runView.revision,...move});
    journey.actions.push(move);
  }
  assert.ok(runView.defeatFight);
  const result=await post('read-last-exchange',journey);
  assert.deepEqual(await post('read-last-exchange',journey),result);
  assert.equal(result.exchange.turn,runView.defeatFight.turn);
  assert.equal(result.exchange.hp,runView.hp);
  assert.ok(result.exchange.steps.some(x=>x.kind==='enemy-contact'&&x.changes.some(c=>c.after.hp===0&&!c.foe)));
  report.lastExchange={turn:result.exchange.turn,steps:result.exchange.steps.length};
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.failedRequests, []);
  report.passed = true;
} catch (error) {
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (service && service.exitCode === null) service.kill();
  if (stopped) await stopped;
  await fs.writeFile(path.join(out, 'service.log'), stdout + stderr);
  await fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({passed:!!report.passed, output:out, presentation:report.presentation, failure:report.failure}));
}
