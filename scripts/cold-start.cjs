"use strict";
// Read-only local Git cold start. Never runs project code from an alternate
// commit, updates refs, invokes network operations, or writes a recovery receipt.
const cp=require("node:child_process"),path=require("node:path"),eng=require("../src/engineering.cjs"),{need}=require("../src/integrity.cjs");
function git(...args){return cp.execFileSync("git",args,{encoding:"utf8",maxBuffer:32*1024*1024});}
const head=git("rev-parse","HEAD").trim(),manifest=JSON.parse(git("show",head+":maintainer.json"));
const all=git("ls-tree","-r","-z",head).split("\0").filter(Boolean).map(line=>{const i=line.indexOf("\t"),[mode,type,sha]=line.slice(0,i).split(" ");return {mode,type,sha,path:line.slice(i+1)};});
const entries=new Map(all.map(x=>[x.path,x])),requested=process.argv.slice(2);
const required=[...new Set(["maintainer.json",...manifest.bootstrap,...manifest.judgmentSources,...manifest.tracks.flatMap(t=>t.paths)])];
const files={};for(const name of required){const e=entries.get(name);if(!e)continue;need(e.type==="blob"&&e.mode!=="120000","Source is not a regular file");files[name]={head,sha:e.sha,text:git("show",head+":"+name),visibility:"public"};}
const result=eng.plan({head,files,trackIds:requested.length?requested:undefined});
console.log(JSON.stringify({head,decision:result.decision,manifest:result.manifest,scope:result.scope},null,2));
if(result.decision==="BLOCK")process.exitCode=1;
