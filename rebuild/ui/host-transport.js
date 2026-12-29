/* Android carries the same C# API in-process. Browser/PC retain ordinary fetch. */
(() => {
  'use strict';
  // Native candidates acknowledge atomic disk writes before a rule action finishes.
  // Existing browser origins continue to use their existing storage unchanged.
  const nativeStorage=window.KGameStorage || (window.KGameNative?.storageLoad ? {
    load:()=>JSON.parse(KGameNative.storageLoad()),
    write:(key,value)=>JSON.parse(KGameNative.storageWrite(key,value))
  } : null);
  let storageBlocked=false;
  if(nativeStorage){
    const accepts=k=>/^kgame-reference-(?:v1|sample-v2-[a-z-]+)(?:-[a-z-]+)?$/.test(k);
    const get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
    let values;
    try{
      const loaded=nativeStorage.load();
      if(loaded?.ok!==true||!('values' in loaded)||
        (loaded.values!==null&&(!loaded.values||typeof loaded.values!=='object'||Array.isArray(loaded.values))))throw Error('Save unavailable');
      if(loaded.recovery)window.KGAME_STORAGE_NOTICE=loaded.recovery;
      values=loaded.values||{};
      if(!window.KGAME_PRODUCT_MODE&&!loaded.values)for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(accepts(k)){values[k]=get.call(localStorage,k);const r=nativeStorage.write(k,values[k]);if(!r.ok)throw Error(r.error);}}
    }catch{storageBlocked=true;}
    // Never substitute an old web mirror or allow empty defaults to be written
    // after an inconclusive native load. A reload asks the same host to retry.
    function nativeKey(storage,k){
      if(storage!==localStorage||!accepts(k))return false;
      if(storageBlocked)throw Error('Save unavailable');
      return true;
    }
    Storage.prototype.getItem=function(k){return nativeKey(this,k)?values[k]??null:get.call(this,k);};
    // A committed native write cannot be rolled back by a failed web mirror.
    // Unrelated keys and browser-only origins keep normal Storage exceptions.
    Storage.prototype.setItem=function(k,v){
      if(!nativeKey(this,k))return set.call(this,k,v);
      v=String(v);
      const r=nativeStorage.write(k,v);
      if(!r.ok)throw Error(r.error);
      values[k]=v;
      try{set.call(this,k,v);}catch{/* optional mirror */}
    };
    Storage.prototype.removeItem=function(k){
      if(!nativeKey(this,k))return remove.call(this,k);
      const r=nativeStorage.write(k,null);
      if(!r.ok)throw Error(r.error);
      delete values[k];
      try{remove.call(this,k);}catch{/* optional mirror */}
    };
  }
  window.KGameHost = {
    storageBlocked,
    storageUnavailable(){
      const reader=document.querySelector('#reader'),body=document.querySelector('#reader-body');
      document.querySelector('#reader-title').textContent='暂时读不到行程';
      document.querySelector('#reader-close').hidden=true;
      document.querySelector('#journey-loading')?.remove();
      reader.addEventListener('cancel',e=>e.preventDefault());
      reader.classList.add('run-import','replace-run');
      const note=document.createElement('p'),row=document.createElement('div');
      note.textContent='请确认本机存储可用后重试。读取成功前，游戏不会写入新记录。';
      row.className='actions';
      const add=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;row.append(b);};
      add('重试读取',()=>location.reload());
      if(this.canExit)add('退出游戏',()=>this.exit());
      body.replaceChildren(note,row);
      reader.showModal();
    },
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
