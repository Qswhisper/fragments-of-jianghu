'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('KGameApp',{quit:()=>ipcRenderer.send('kgame-app-quit')});
contextBridge.exposeInMainWorld('KGameStorage',{
  load:()=>ipcRenderer.sendSync('kgame-storage-load'),
  write:(key,value)=>ipcRenderer.sendSync('kgame-storage-write',key,value)
});
