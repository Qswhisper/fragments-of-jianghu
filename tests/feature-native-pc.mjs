import assert from 'node:assert/strict';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';

// Verify-window uses normal GPU composition in an unfocused window outside the desktop.
// The default remains the original hidden, muted offscreen verification path.
export function featureNativePC(chromium,bundle,profile,report,{verifyWindow=false}={}){
 let child,browser,stopped,inspector,row,sequence=0;
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const port=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 async function evaluateMain(expression){
  assert.ok(verifyWindow,'Main-process control requires verifyWindow');
  if(!inspector){
   for(let i=0;i<100&&!/Debugger listening on ws:/.test(row.stderr);i++)await pause(100);
   const match=row.stderr.match(/Debugger listening on (ws:\/\/[^\r\n]+)/);assert.ok(match,'Main-process inspector endpoint');
   inspector=new WebSocket(match[1]);await new Promise((resolve,reject)=>{inspector.addEventListener('open',resolve,{once:true});inspector.addEventListener('error',reject,{once:true});});
  }
  return new Promise((resolve,reject)=>{const id=++sequence;const on=e=>{const v=JSON.parse(e.data);if(v.id!==id)return;inspector.removeEventListener('message',on);if(v.error||v.result?.exceptionDetails)reject(Error(JSON.stringify(v)));else resolve(v.result.result.value);};inspector.addEventListener('message',on);inspector.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));});
 }
 const inWindow=code=>evaluateMain(`(()=>{const e=process.mainModule.require('electron'),w=e.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('jianghu://game/'));if(!w)throw Error('Game window missing');${code}})()`);
 async function getWindowState(){
  const state=await inWindow(`return {requested:e.app.commandLine.getSwitchValue('lang'),appLocale:e.app.getLocale(),systemLocale:e.app.getSystemLocale(),servicePid:e.app.kgameS3?.servicePid,bounds:w.getBounds(),content:w.getContentSize(),visible:w.isVisible(),focused:w.isFocused(),focusable:w.isFocusable(),skipTaskbar:typeof w.isSkipTaskbar==='function'?w.isSkipTaskbar():null,headless:e.app.commandLine.hasSwitch('headless'),muted:e.app.commandLine.hasSwitch('mute-audio'),offscreen:typeof w.webContents.isOffscreen==='function'?w.webContents.isOffscreen():null,occlusionSwitch:e.app.commandLine.getSwitchValue('disable-features'),nativeHandle:w.getNativeWindowHandle().readBigUInt64LE().toString()}`);
  assert.equal(state.visible,true);assert.equal(state.focused,false);assert.equal(state.focusable,false);assert.ok(state.bounds.x<=-10000&&state.bounds.y<=-10000);assert.equal(state.headless,false);assert.equal(state.muted,true);if(state.offscreen!==null)assert.equal(state.offscreen,false);assert.ok(state.occlusionSwitch.split(',').includes('CalculateNativeWinOcclusion'));
  return state;
 }
 async function setContentSize(width,height){
  assert.ok(verifyWindow,'Real resizing requires verifyWindow');assert.ok(Number.isInteger(width)&&width>=1600&&Number.isInteger(height)&&height>=900);
  const page=browser.contexts()[0].pages()[0];let requestedWidth=width,requestedHeight=height,actual;
  for(let attempt=0;attempt<8;attempt++){
   await inWindow(`w.setContentSize(${requestedWidth},${requestedHeight});return true`);
   await pause(800);actual=await page.evaluate(()=>[innerWidth,innerHeight]);
   if(actual[0]===width&&actual[1]===height)break;
   requestedWidth+=width-actual[0];requestedHeight+=height-actual[1];
  }
  assert.deepEqual(actual,[width,height],'Native page content size must match the request');
  const state=await getWindowState();(row.resizes??=[]).push({requested:[width,height],pageContent:actual,window:state});return state;
 }
 return {
  async launch(){
   const debugPort=await port(),env={...process.env};for(const k of ['ELECTRON_RUN_AS_NODE','KGAME_REFERENCE_BUNDLE','KGAME_S3_BUNDLE'])delete env[k];
   const args=['--kgame-verify','--kgame-data='+profile,'--remote-debugging-port='+debugPort,'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
   if(process.env.CHECK_LOCALE){assert.ok(['fr-FR','zh-TW','en-US','zh-CN'].includes(process.env.CHECK_LOCALE));args.unshift('--lang='+process.env.CHECK_LOCALE)}
   if(verifyWindow)args.unshift('--inspect=0','--kgame-verify-window');
   child=spawn(path.join(bundle,'江湖残卷.exe'),args,{cwd:bundle,env,windowsHide:true,stdio:['ignore','ignore','pipe']});
   stopped=new Promise(r=>child.once('exit',r));row={startedAt:Date.now(),pid:child.pid,port:debugPort,stderr:'',verifyWindow};(report.nativeLaunches??=[]).push(row);child.stderr.on('data',d=>row.stderr+=d);
   for(let i=0;i<150;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debugPort,{timeout:700});break;}catch{assert.equal(child.exitCode,null);await pause(150);}}
   assert.ok(browser);const context=browser.contexts()[0];for(let i=0;i<1200&&!context.pages().length;i++){assert.equal(child.exitCode,null);if(i===20&&verifyWindow){row.startupInspection=await evaluateMain(`(()=>{const e=process.mainModule.require('electron');return {ready:e.app.isReady(),host:e.app.kgameS3,windows:e.BrowserWindow.getAllWindows().map(w=>({id:w.id,url:w.webContents.getURL(),destroyed:w.isDestroyed()}))};})()`);row.startupTargets=await(await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();}await pause(100);}assert.ok(context.pages().length,'Native game page startup');
   const page=context.pages()[0];page.setDefaultTimeout(180000);page.on('pageerror',e=>report.errors.push(e.message));if(!verifyWindow)await page.setViewportSize({width:1600,height:900});await page.getByRole('button',{name:'踏入九城',exact:true}).waitFor();
   if(verifyWindow){assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[1600,900]);row.window=await getWindowState();return {browser,page,window:row.window};}
   const hidden=spawnSync('pwsh.exe',['-NoProfile','-Command',`(Get-Process -Id ${child.pid}).MainWindowHandle.ToInt64()`],{windowsHide:true,encoding:'utf8'});assert.equal(hidden.status,0);assert.equal(Number(hidden.stdout.trim()),0);row.hidden=true;return {browser,page};
  },
  getWindowState,
  setContentSize,
  async close(){inspector?.close();inspector=null;if(child?.exitCode===null)child.kill();if(stopped)await stopped;await browser?.close().catch(()=>{});if(row)row.exited=true;child=browser=null;}
 };
}
