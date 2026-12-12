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
  const page = await browser.newPage({viewport:{width:1280,height:720}});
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
  await page.getByRole('button', {name:'贴身短打', exact:true}).click();
  await page.getByRole('button', {name:'行程种子', exact:true}).click();
  await page.locator('#seed').fill('CONTINUE110020');
  await page.getByRole('button', {name:'确定', exact:true}).click();
  await page.getByRole('button', {name:'入城', exact:true}).click();
  await ready();
  assert.equal(await page.evaluate(() => KGameReference.productMode), true);
  assert.equal((await snapshot()).view.rules, 'kgame-wuxia-0.107.1-r10');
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
