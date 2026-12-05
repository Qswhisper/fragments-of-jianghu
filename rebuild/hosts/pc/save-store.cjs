'use strict';
const fs=require('node:fs');
const validKey=k=>typeof k==='string'&&/^kgame-reference-(?:v1|sample-v2-[a-z-]+)(?:-[a-z-]+)?$/.test(k);
const maxValue=8*1024*1024,maxFile=64*1024*1024;
class InvalidStore extends Error {}
function openSaveStore(file){
  let values=null,recovery=null;
  if(fs.existsSync(file)){
    try{
      if(fs.statSync(file).size>maxFile)throw new InvalidStore('Save file too large');
      try{values=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e instanceof SyntaxError)throw new InvalidStore('Invalid save JSON');throw e;}
      if(!values||Array.isArray(values)||typeof values!=='object'||Object.entries(values).some(([k,v])=>!validKey(k)||typeof v!=='string'||v.length>maxValue))throw new InvalidStore('Invalid save dictionary');
    }catch(e){
      if(!(e instanceof InvalidStore))throw e;
      const quarantine=file+'.invalid-'+Date.now();fs.renameSync(file,quarantine);values=null;
      recovery='保存文件无法读取，已另存留查。可以开始新行程。';
    }
  }
  return {
    load:()=>({ok:true,values,recovery}),
    write(key,value){
      if(!validKey(key)||(value!==null&&(typeof value!=='string'||value.length>maxValue)))throw Error('Invalid save');
      const next={...values};if(value===null)delete next[key];else next[key]=value;
      const bytes=JSON.stringify(next);if(Buffer.byteLength(bytes,'utf8')>maxFile)throw Error('Save file too large');
      const temp=file+'.next',fd=fs.openSync(temp,'w');try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      fs.renameSync(temp,file);values=next;return {ok:true};
    }
  };
}
module.exports={openSaveStore};
