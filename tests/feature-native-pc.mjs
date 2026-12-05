import assert from 'node:assert/strict';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';

// Each invocation owns a hidden, muted native process and a fresh save profile.
export function featureNativePC(chromium,bundle,profile,report){
 let child,browser,stopped;
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const port=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 return {
  async launch(){
   const debugPort=await port(),env={...process.env};for(const k of ['ELECTRON_RUN_AS_NODE','KGAME_REFERENCE_BUNDLE','KGAME_S3_BUNDLE'])delete env[k];
   child=spawn(path.join(bundle,'江湖残卷.exe'),['--kgame-verify','--kgame-data='+profile,'--remote-debugging-port='+debugPort,'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],{cwd:bundle,env,windowsHide:true,stdio:['ignore','ignore','pipe']});
   stopped=new Promise(r=>child.once('exit',r));const row={pid:child.pid,port:debugPort,stderr:''};(report.nativeLaunches??=[]).push(row);child.stderr.on('data',d=>row.stderr+=d);
   for(let i=0;i<150;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debugPort,{timeout:700});break;}catch{assert.equal(child.exitCode,null);await pause(150);}}
   assert.ok(browser);const context=browser.contexts()[0];for(let i=0;i<300&&!context.pages().length;i++){assert.equal(child.exitCode,null);await pause(100);}assert.ok(context.pages().length,'Native game page startup');
   const page=context.pages()[0];page.setDefaultTimeout(60000);page.on('pageerror',e=>report.errors.push(e.message));await page.setViewportSize({width:1280,height:720});await page.getByRole('button',{name:'踏入九城',exact:true}).waitFor();
   const hidden=spawnSync((process.env.PWSH_PATH||'pwsh'),['-NoProfile','-Command',`(Get-Process -Id ${child.pid}).MainWindowHandle.ToInt64()`],{windowsHide:true,encoding:'utf8'});assert.equal(hidden.status,0);assert.equal(Number(hidden.stdout.trim()),0);row.hidden=true;return {browser,page};
  },
  async close(){if(child?.exitCode===null)child.kill();if(stopped)await stopped;await browser?.close().catch(()=>{});child=browser=null;}
 };
}
