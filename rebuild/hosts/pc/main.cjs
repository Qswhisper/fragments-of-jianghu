'use strict';
const {app,BrowserWindow,Menu,protocol,session,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {createGameHandler}=require('./game-protocol.cjs');
const {openSaveStore}=require('./save-store.cjs');
const verify=process.argv.includes('--kgame-verify'),verifyWindow=verify&&process.argv.includes('--kgame-verify-window'),dataArg=process.argv.find(a=>a.startsWith('--kgame-data='));
const bundle=process.env.KGAME_REFERENCE_BUNDLE||process.env.KGAME_S3_BUNDLE||path.resolve(process.resourcesPath,'..');
const profile=dataArg?.slice(13)||path.join(app.getPath('appData'),'FragmentsOfJianghu','production-v1');
if(!path.isAbsolute(profile))throw Error('Profile must be absolute');
fs.mkdirSync(profile,{recursive:true});app.setPath('userData',profile);
app.setAppUserModelId('com.kgame.jianghu.desktop');
if(verify){app.commandLine.appendSwitch('mute-audio');if(verifyWindow)app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');else app.commandLine.appendSwitch('headless');}
protocol.registerSchemesAsPrivileged([{scheme:'jianghu',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
let service,window;
const saveFile=path.join(profile,'reference-saves.json');
let saveStore;
ipcMain.on('kgame-app-quit',e=>{if(e.senderFrame.url.startsWith('jianghu://game/rebuild/product.html'))app.quit();});
ipcMain.on('kgame-storage-load',e=>{
  try{
    if(!e.senderFrame.url.startsWith('jianghu://game/'))throw Error('Invalid origin');
    // A failed open leaves the store unset so the retry page can read again.
    saveStore??=openSaveStore(saveFile);
    e.returnValue=saveStore.load();
  }catch{e.returnValue={ok:false,error:'Save unavailable'};}
});
ipcMain.on('kgame-storage-write',(e,key,value)=>{
  try{
    if(!e.senderFrame.url.startsWith('jianghu://game/'))throw Error('Invalid origin');
    if(!saveStore)throw Error('Save unavailable');
    e.returnValue=saveStore.write(key,value);
  }catch(error){e.returnValue={ok:false,error:error.message};}
});
async function main(){
  Menu.setApplicationMenu(null);
  const game=path.join(bundle,'game'),manifest=JSON.parse(fs.readFileSync(path.join(bundle,'game-manifest.json'),'utf8'));
  service=spawn(path.join(bundle,'rules','KGame.Rebuild.exe'),[],{windowsHide:true,env:{...process.env,KGAME_CONTENT_ROOT:game,KGAME_BIND_URL:'http://127.0.0.1:0',KGAME_PARENT_PID:String(process.pid)},stdio:['ignore','pipe','pipe']});
  service.stderr.on('data',d=>process.stderr.write(d));
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('Rule service startup timed out')),30000);service.once('error',reject);service.once('exit',code=>reject(Error('Rule service exited: '+code)));service.stdout.on('data',d=>{log+=d;const match=/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(log);if(match){clearTimeout(timer);resolve(match[1]);}});});
  const assets=createGameHandler(game,manifest);
  if(verify)app.kgameS3={servicePid:service.pid,base,bundle};
  protocol.handle('jianghu',async request=>{
    const url=new URL(request.url);
    if(url.hostname!=='game')return new Response(null,{status:403});
    if(url.pathname.startsWith('/api/')){
      if(!['GET','POST'].includes(request.method))return new Response(null,{status:403});
      const response=await fetch(base+url.pathname,{method:request.method,headers:{'Content-Type':'application/json'},body:request.method==='POST'?await request.text():undefined});
      return new Response(await response.text(),{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    }
    return assets(request);
  });
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!d.url.startsWith('jianghu://game/')&&!d.url.startsWith('data:')&&!d.url.startsWith('blob:jianghu://game/')}));
  // The minimum applies to the play area, excluding the native window frame.
  const width=1600,height=900;
  window=new BrowserWindow({width,height,useContentSize:true,...(verifyWindow?{x:-20000,y:-20000,skipTaskbar:true,focusable:false}:{}),title:'江湖残卷',icon:path.join(__dirname,'brand_icon.png'),show:!verify,backgroundColor:'#101411',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,devTools:verify,backgroundThrottling:!verify,offscreen:verify&&!verifyWindow}});
  const [outerW,outerH]=window.getSize(),[innerW,innerH]=window.getContentSize();
  window.setMinimumSize(width+outerW-innerW,height+outerH-innerH);
  if(innerW<width||innerH<height)window.setContentSize(width,height);
  if(!verify){
    const display=require('electron').screen.getDisplayMatching(window.getBounds());
    if(display.workAreaSize.width<window.getSize()[0]||display.workAreaSize.height<window.getSize()[1]){
      if(display.size.width>=width&&display.size.height>=height)window.setFullScreen(true);
    }
  }
  if(verify&&!verifyWindow){window.webContents.setFrameRate(60);window.webContents.startPainting();}if(verifyWindow)window.showInactive();
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('jianghu://game/'))e.preventDefault();});
  window.on('closed',()=>app.quit());
  await window.loadURL('jianghu://game/rebuild/product.html');
  if(verify)app.kgameS3.entryLoaded=true;
}
if(app.requestSingleInstanceLock()){
  app.on('second-instance',()=>{if(window&&!verify){if(window.isMinimized())window.restore();window.focus();}});
  app.whenReady().then(main).catch(e=>{console.error(e);app.exit(1);});
}else app.quit();
app.on('before-quit',()=>{session.defaultSession.flushStorageData();service?.kill();});
app.on('window-all-closed',()=>app.quit());
