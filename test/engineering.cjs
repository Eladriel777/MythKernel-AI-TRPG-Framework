"use strict";
const e=require("../src/engineering.cjs"),i=require("../src/integrity.cjs");
const ok=x=>{if(!x)throw Error("Assertion failed")},eq=(a,b)=>ok(i.canonical(a)===i.canonical(b)),throws=f=>{let failed=false;try{f()}catch{failed=true}ok(failed)};
const head="a".repeat(40),files={};
function put(path,text,visibility="engineering"){files[path]={head,sha:i.gitBlobShaPortable(text),text,visibility};}
const manifest={schemaVersion:1,bootstrap:["README.md"],judgmentSources:["guide.md"],tracks:[{id:"base",goal:"core",dependsOn:[],directions:e.DIRECTIONS.slice(0,3),paths:["src/core.cjs"],anchors:[{path:"src/core.cjs",kind:"function",name:"one"}]},{id:"next",goal:"next",dependsOn:["base"],directions:e.DIRECTIONS.slice(3),paths:["plan.md"],anchors:[{path:"plan.md",kind:"heading",name:"## Plan"}]}],checkpoints:e.DIRECTIONS.map(id=>({id,status:"open",next:"test"}))};
put("maintainer.json",JSON.stringify(manifest));put("README.md","# Test");put("guide.md","# Guide");put("src/core.cjs","function one(){\n return 1;\n}\nfunction two(){return 2;}");put("plan.md","# Intro\n## Plan\nRequired details\n## Next\nNot part of plan");put("previous.md","Previous session exact tail");
const req={head,files,trackIds:["next"],predecessorRequired:true,predecessor:{sessionId:"previous-session",path:"previous.md",relation:"direct predecessor",blobSha:files["previous.md"].sha}};
const p=e.plan(req);eq(p.decision,"READY_FOR_SEMANTIC_REVIEW");eq(p.manifest.tracks,["base","next"]);ok(p.units.some(u=>u.text==="## Plan\nRequired details"));ok(p.units.some(u=>u.text==="Previous session exact tail"));eq(e.verifyDelivery(p,p.units).delivery,"STRUCTURAL_MATCH");
throws(()=>e.verifyDelivery(p,p.units.slice(1)));eq(e.plan({...req,predecessor:null}).decision,"BLOCK");
const bad={...files,"guide.md":{...files["guide.md"],text:"tampered"}};eq(e.plan({...req,files:bad}).decision,"BLOCK");
const scoped={...files,"plan.md":{...files["plan.md"],visibility:"private"}};eq(e.plan({...req,files:scoped}).decision,"BLOCK");
const m=i.clone(manifest);m.tracks[0].dependsOn=["next"];throws(()=>e.validateManifest(m));
const audit=e.auditChange({baseHead:head,candidateHead:"b".repeat(40),baseTree:{a:head,b:head},candidateTree:{a:"b".repeat(40),b:head},allowedPaths:["a"],protectedPaths:["b"],requiredChecks:["test"],observedChecks:[{name:"test",head:"b".repeat(40),conclusion:"success"}]});eq(audit.decision,"STRUCTURAL_PASS");
eq(e.auditChange({baseHead:head,candidateHead:"b".repeat(40),baseTree:{a:head},candidateTree:{a:"b".repeat(40)},allowedPaths:["a"],protectedPaths:["a"],requiredChecks:["test"],observedChecks:[{name:"test",head,conclusion:"success"}]}).decision,"BLOCK");
const result=e.evaluateJudgments([{id:"case",requiredActions:["read"],forbiddenActions:["publish"],requiredEvidence:["guide"]}],[{caseId:"case",actions:["read"],evidencePaths:["guide"]}]);ok(result.pass);
console.log("PASS engineering dependency closure, fixed source ranges, predecessor, delivery, decision and write-set audit");
