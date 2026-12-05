"use strict";
// Execute previously published tests, without replacing the current tests or
// modifying the checkout. Requires full Git history of the public repository.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),cp=require("node:child_process"),{need,gitBlobShaPortable}=require("../src/integrity.cjs");
const manifest={
  "schemaVersion": 1,
  "anchor": "eb407d6dc18285e632dedd58b5f480b940537f22",
  "tests": [
    {
      "path": "test/adventure.cjs",
      "sha": "2b6648769b02d56924731d6fe79c583ed6bcedad"
    },
    {
      "path": "test/authorization.cjs",
      "sha": "0df7208ba9a0530e0e136ea5eb0c9d73c241005a"
    },
    {
      "path": "test/continuity.cjs",
      "sha": "ae7bff0df2a4419761fbb0ae2c38ca0a4f18f1de"
    },
    {
      "path": "test/dice-batches.cjs",
      "sha": "d89ae8dcd234ab870932b483e4d065913bb8b653"
    },
    {
      "path": "test/engineering.cjs",
      "sha": "15a4a2878ea4e89bed45e236c893a250fb7ce3a4"
    },
    {
      "path": "test/entities.cjs",
      "sha": "ecfcb6966db5791ca0fa2838e6aef5bba504265a"
    },
    {
      "path": "test/experiment.cjs",
      "sha": "393e2e996cf064be6681399fd5605a30ff31fe26"
    },
    {
      "path": "test/file-store.cjs",
      "sha": "f0e12f52eb63c13ee7567d00e9ce23c23e48b52d"
    },
    {
      "path": "test/integrated-rules.cjs",
      "sha": "3cfcb1b96d89b3af812ed2d7fa69d69f5a3135a2"
    },
    {
      "path": "test/reference.cjs",
      "sha": "18419d4e9f1fbbd9cc988999f730a9bae514175d"
    },
    {
      "path": "test/run.cjs",
      "sha": "19292fc095c45195444e8b12133709ae7cef300d"
    },
    {
      "path": "test/runtime.cjs",
      "sha": "9d6f3ee8eb95abcdb5842efd83bac1da348ae9e6"
    },
    {
      "path": "test/source-capture.cjs",
      "sha": "e7d1d5cec696b36b0d10b7ee4bba179f2dde7a33"
    },
    {
      "path": "test/world-knowledge.cjs",
      "sha": "5dec9237a2e1595f49f5304ede9810488a6aebaa"
    }
  ]
};
function git(...args){return cp.execFileSync("git",args,{encoding:"utf8",maxBuffer:16*1024*1024});}
const head=git("rev-parse","HEAD").trim();
cp.execFileSync("git",["merge-base","--is-ancestor",manifest.anchor,head]);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mythkernel-frozen-"));
try{
 const files=git("ls-tree","-r","--name-only",head).trim().split("\n").filter(p=>/^src\/[a-z0-9-]+\.cjs$/.test(p)||p==="index.cjs");
 for(const p of files){const dest=path.join(dir,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,git("show",head+":"+p));}
 for(const t of manifest.tests){
  const body=git("show",manifest.anchor+":"+t.path);need(gitBlobShaPortable(body)===t.sha,"Frozen test mismatch: "+t.path);
  const dest=path.join(dir,t.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,body);
  cp.execFileSync(process.execPath,[dest],{cwd:dir,stdio:"inherit"});
 }
 console.log(JSON.stringify({head,baseline:manifest.anchor,frozenTests:manifest.tests.length,result:"PASS"}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
