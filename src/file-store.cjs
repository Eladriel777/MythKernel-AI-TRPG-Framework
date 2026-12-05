"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {initialDocument,validateDocument}=require("./host.cjs"),{need}=require("./integrity.cjs");
// Local machine only; a crash may leave a lock. Never blindly remove a lock.
function fileStore(filename){
  const full=path.resolve(filename),dir=path.dirname(full),lock=full+".lock";
  function read(){try{return validateDocument(JSON.parse(fs.readFileSync(full,"utf8")));}catch(e){if(e.code==="ENOENT")return initialDocument();throw e;}}
  function compareAndSwap(revision,next){
    fs.mkdirSync(dir,{recursive:true,mode:0o700});let fd;
    try{fd=fs.openSync(lock,"wx",0o600);}catch(e){if(e.code==="EEXIST")return false;throw e;}
    let tmp=null;
    try{
      if(read().revision!==revision)return false;
      need(next.revision===revision+1,"Revision must advance exactly once");const verified=validateDocument(next);
      tmp=full+"."+crypto.randomBytes(12).toString("hex")+".tmp";
      const out=fs.openSync(tmp,"wx",0o600);
      try{fs.writeFileSync(out,JSON.stringify(verified,null,2)+"\n","utf8");fs.fsyncSync(out);}finally{fs.closeSync(out);}
      fs.renameSync(tmp,full);tmp=null;
      if(process.platform!=="win32"){const d=fs.openSync(dir,"r");try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}
      return true;
    }finally{
      try{if(tmp!==null&&fs.existsSync(tmp))fs.unlinkSync(tmp);}finally{try{fs.closeSync(fd);}finally{fs.unlinkSync(lock);}}
    }
  }
  return {read,compareAndSwap};
}
module.exports={fileStore};
