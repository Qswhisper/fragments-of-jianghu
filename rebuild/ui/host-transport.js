/* Android carries the same C# API in-process. Browser/PC retain ordinary fetch. */
(() => {
  'use strict';
  // Native candidates acknowledge atomic disk writes before a rule action finishes.
  // Existing browser origins continue to use their existing storage unchanged.
  const nativeStorage=window.KGameStorage || (window.KGameNative?.storageLoad ? {
    load:()=>JSON.parse(KGameNative.storageLoad()),
    write:(key,value)=>JSON.parse(KGameNative.storageWrite(key,value))
  } : null);
  if(nativeStorage){
    const accepts=k=>/^kgame-reference-(?:v1|sample-v2-[a-z-]+)(?:-[a-z-]+)?$/.test(k);
    const get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
    const loaded=nativeStorage.load();if(!loaded.ok)throw Error(loaded.error);
    if(loaded.recovery)window.KGAME_STORAGE_NOTICE=loaded.recovery;
    const values=loaded.values||{};
    if(!window.KGAME_PRODUCT_MODE&&!loaded.values)for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(accepts(k)){values[k]=get.call(localStorage,k);const r=nativeStorage.write(k,values[k]);if(!r.ok)throw Error(r.error);}}
    Storage.prototype.getItem=function(k){return this===localStorage&&accepts(k)?values[k]??null:get.call(this,k);};
    Storage.prototype.setItem=function(k,v){if(this===localStorage&&accepts(k)){v=String(v);const r=nativeStorage.write(k,v);if(!r.ok)throw Error(r.error);values[k]=v;}set.call(this,k,v);};
    Storage.prototype.removeItem=function(k){if(this===localStorage&&accepts(k)){const r=nativeStorage.write(k,null);if(!r.ok)throw Error(r.error);delete values[k];}remove.call(this,k);};
  }
  window.KGameHost = {
    canExit:!!(window.KGameApp?.quit||window.KGameNative?.exit),
    exportSave(contents) {
      if(!window.KGameNative?.exportSave)return false;
      KGameNative.exportSave(contents);
      return true;
    },
    exit() {
      if(window.KGameApp?.quit){window.KGameApp.quit();return true;}
      if(window.KGameNative?.exit){window.KGameNative.exit();return true;}
      return false;
    },
    async api(path, data) {
      if (window.KGameNative?.request) {
        const reply = JSON.parse(KGameNative.request(data ? 'POST' : 'GET', path, data ? JSON.stringify(data) : ''));
        const result = JSON.parse(reply.json);
        if (reply.status < 200 || reply.status >= 300) throw Error(result.detail || result.error || reply.status);
        return result;
      }
      const r = await fetch('/api/' + path, data ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)} : {});
      const result = await r.json();
      if (!r.ok) throw Error(result.detail || result.error || r.status);
      return result;
    }
  };
})();
