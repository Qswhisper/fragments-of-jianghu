'use strict';
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const validKey=k=>typeof k==='string'&&/^kgame-reference-(?:v1|sample-v2-[a-z-]+)(?:-[a-z-]+)?$/.test(k);
const maxValue=8*1024*1024,maxFile=64*1024*1024;
class InvalidStore extends Error {}
function persist(file,next){
  const bytes=JSON.stringify(next);if(Buffer.byteLength(bytes,'utf8')>maxFile)throw Error('Save file too large');
  const temp=file+'.next',fd=fs.openSync(temp,'w');try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.renameSync(temp,file);
}
function openSaveStore(file){
  let values=null,recovery=null;
  // existsSync also returns false on some I/O and permission failures.
  // Only a genuinely absent file is a new installation.
  const info=fs.statSync(file,{throwIfNoEntry:false});
  if(info){
    try{
      if(!info.isFile())throw Error('Save unavailable');
      if(info.size>maxFile)throw new InvalidStore('Save file too large');
      try{values=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e instanceof SyntaxError)throw new InvalidStore('Invalid save JSON');throw e;}
      if(!values||Array.isArray(values)||typeof values!=='object')throw new InvalidStore('Invalid save dictionary');
      const entries=Object.entries(values),valid=entries.filter(([k,v])=>validKey(k)&&typeof v==='string'&&v.length<=maxValue);
      if(valid.length!==entries.length){
        if(!valid.length)throw new InvalidStore('Invalid save dictionary');
        // The outer dictionary itself has a malformed entry. Keep all valid
        // siblings and preserve the source before atomically rebuilding it.
        fs.copyFileSync(file,file+'.invalid-'+randomUUID(),fs.constants.COPYFILE_EXCL);
        values=Object.fromEntries(valid);
        persist(file,values);
        recovery='部分记录无法读取，原件已另存。其余记录仍可使用。';
      }
    }catch(e){
      if(!(e instanceof InvalidStore))throw e;
      const quarantine=file+'.invalid-'+randomUUID();fs.renameSync(file,quarantine);values=null;
      recovery='保存文件无法读取，已另存留查。可以开始新行程。';
    }
  }
  return {
    load:()=>({ok:true,values,recovery}),
    write(key,value){
      if(!validKey(key)||(value!==null&&(typeof value!=='string'||value.length>maxValue)))throw Error('Invalid save');
      const next={...values};if(value===null)delete next[key];else next[key]=value;
      persist(file,next);values=next;return {ok:true};
    }
  };
}
module.exports={openSaveStore};
