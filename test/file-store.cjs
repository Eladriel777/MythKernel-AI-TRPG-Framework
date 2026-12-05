"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {fileStore}=require("../src/file-store.cjs"),{host}=require("../index.cjs");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mythkernel-test-")),file=path.join(dir,"state.json");
try{
  const store=fileStore(file),policy={randomInt:()=>13,verifySource:()=>false,authorizeView:()=>true,verifyReceipt:(r,c)=>r.kind==="test"&&r.candidateDigest===c.digest};
  let h=host.createHost(store,policy);h.open("Look");h.roll({id:"r",kind:"check",mode:"normal",modifier:0,target:10});
  h=host.createHost(fileStore(file),{...policy,randomInt:()=>1});assert.deepEqual(h.roll({id:"r",kind:"check",mode:"normal",modifier:0,target:10}).faces,[13]);
  const c=h.stage({reply:"You see a window.",proposals:[],rollIds:["r"],sources:[]});
  fs.writeFileSync(file+".lock","test-lock");assert.throws(()=>h.confirm({candidateDigest:c.digest,kind:"test"}));fs.unlinkSync(file+".lock");
  h.confirm({candidateDigest:c.digest,kind:"test"});assert.equal(h.status().confirmedTurns,1);
  const old=store.read();assert.equal(store.compareAndSwap(old.revision-1,old),false);
  fs.writeFileSync(file,"{bad");assert.throws(()=>store.read());console.log("PASS file store persistence, lock and stale revision");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
