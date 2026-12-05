"use strict";
// Structural publication checks only; human privacy/licensing review is separate.
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process"),{need,gitBlobShaPortable}=require("../src/integrity.cjs");
const head=cp.execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const tree=cp.execFileSync("git",["ls-tree","-r","-z",head],{encoding:"utf8"}).split("\0").filter(Boolean);
const files=new Map();
for(const entry of tree){
 const i=entry.indexOf("\t"),[mode,type,sha]=entry.slice(0,i).split(" "),p=entry.slice(i+1);
 need(type==="blob"&&["100644","100755"].includes(mode),"Nonregular tracked file: "+p);
 need(/^(?:README\.md|AGENTS\.md|CONTRIBUTING\.md|LICENSE|\.gitignore|package\.json|maintainer\.json|index\.cjs|\.github\/workflows\/[a-z-]+\.yml|docs\/(?:[\w.-]+\.md|mythkernel\.svg)|(?:src|test|scripts|examples)\/[a-z0-9-]+\.cjs)$/.test(p),"Unexpected public path: "+p);
 const body=cp.execFileSync("git",["show",head+":"+p],{encoding:"utf8",maxBuffer:16*1024*1024});
 need(gitBlobShaPortable(body)===sha,"Content mismatch: "+p);files.set(p,body);
}
for(const [p,body] of files){
 if(!p.endsWith(".md"))continue;
 for(const match of body.matchAll(/\]\(([^\s)]+)\)/g)){
  const target=match[1].split("#")[0];
  if(!target||/^[a-z][a-z0-9+.-]*:/i.test(target))continue;
  const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(p),target));
  need(files.has(resolved),"Broken relative link: "+p+" -> "+target);
 }
}
console.log(JSON.stringify({head,trackedFiles:files.size,structuralPublicationAudit:"PASS",privacyReview:"separate human review required"}));
