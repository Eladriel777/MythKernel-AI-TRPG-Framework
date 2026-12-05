"use strict";
const {need,clone,canonical,digest,isObject,gitBlobShaPortable}=require("./integrity.cjs");
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const safePath=x=>nonempty(x)&&!x.startsWith("/")&&!x.includes("\\")&&!x.split("/").some(s=>!s||s===".."||s===".");
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length;
const DIRECTIONS=["recovery","judgment","retrieval","runtime","lifecycle","risk-cost","maintenance"];
function validateManifest(m){
  need(m?.schemaVersion===1&&Array.isArray(m.tracks)&&m.tracks.length&&unique(m.tracks.map(t=>t.id))&&m.tracks.every(t=>nonempty(t.id)&&nonempty(t.goal)&&unique(t.dependsOn)&&unique(t.paths)&&t.paths.every(safePath)&&unique(t.directions)&&t.directions.length&&t.directions.every(d=>DIRECTIONS.includes(d))&&Array.isArray(t.anchors)),"Invalid engineering manifest");
  need(unique(m.bootstrap)&&m.bootstrap.length&&m.bootstrap.every(safePath)&&unique(m.judgmentSources)&&m.judgmentSources.every(safePath),"Invalid bootstrap/judgment sources");
  need(Array.isArray(m.checkpoints)&&m.checkpoints.length===DIRECTIONS.length&&unique(m.checkpoints.map(c=>c.id))&&m.checkpoints.every(c=>DIRECTIONS.includes(c.id)&&nonempty(c.status)&&nonempty(c.next))&&DIRECTIONS.every(d=>m.tracks.some(t=>t.directions.includes(d))),"Incomplete direction checkpoints");
  const tracks=new Map(m.tracks.map(t=>[t.id,t])),visited=new Set(),visiting=new Set();
  function visit(id){need(tracks.has(id)&&!visiting.has(id),"Unknown or cyclic dependency: "+id);if(visited.has(id))return;visiting.add(id);tracks.get(id).dependsOn.forEach(visit);visiting.delete(id);visited.add(id);}
  for(const id of tracks.keys())visit(id);
  return tracks;
}
function source(files,path,head){
  need(safePath(path)&&Object.hasOwn(files,path),"Missing source: "+path);
  const r=files[path];need(r.head===head&&sha(r.sha)&&typeof r.text==="string"&&gitBlobShaPortable(r.text)===r.sha&&["public","engineering"].includes(r.visibility),"Source hash/head/scope mismatch: "+path);
  return r;
}
function splitSection(lines,start,end,maxCharacters){
  const parts=[];let i=start;
  while(i<end){
    let j=i+1,n=lines[i].length;
    while(j<end&&n+1+lines[j].length<=maxCharacters){n+=1+lines[j].length;j++;}
    const text=lines.slice(i,j).join("\n");parts.push({startLine:i+1,endLine:j,text,contentDigest:gitBlobShaPortable(text),characters:text.length,oversizeLine:text.length>maxCharacters});i=j;
  }
  return parts;
}
function resolveSections(files,head,anchors,maxCharacters=6000){
  need(Array.isArray(anchors)&&Number.isSafeInteger(maxCharacters)&&maxCharacters>=200,"Invalid source anchors");
  const rows=[],seen=new Set();
  for(const a of anchors){
    const {path,kind,name}=a,record=source(files,path,head),lines=record.text.split("\n");
    need(["heading","function","lines"].includes(kind),"Invalid anchor kind");
    let start,end;
    if(kind==="lines"){
      need(Number.isSafeInteger(a.startLine)&&Number.isSafeInteger(a.endLine)&&a.startLine>=1&&a.endLine>=a.startLine&&a.endLine<=lines.length,"Invalid anchor range");start=a.startLine-1;end=a.endLine;
    }else{
      need(nonempty(name),"Anchor missing name");
      const matches=lines.map((l,i)=>kind==="heading"?(l===name?i:-1):l.startsWith("function "+name+"(")||l.startsWith("async function "+name+"(")?i:-1).filter(i=>i>=0);
      need(matches.length===1,"Missing or ambiguous anchor: "+path+" "+name);start=matches[0];end=lines.length;
      const level=kind==="heading"?name.match(/^#{1,6}(?= )/)?.[0].length:null;
      need(kind!=="heading"||level,"Use exact Markdown heading");
      for(let i=start+1;i<lines.length;i++){
        const next=lines[i].match(/^#{1,6}(?= )/)?.[0].length;
        if(kind==="heading"?next&&next<=level:/^(?:async )?function [A-Za-z_$][\w$]*\(/.test(lines[i])||lines[i].startsWith("module.exports")){end=i;break;}
      }
    }
    const key=canonical([path,start,end]);if(seen.has(key))continue;seen.add(key);
    for(const part of splitSection(lines,start,end,maxCharacters))rows.push({id:canonical([path,part.startLine,part.endLine]),path,blobSha:record.sha,...part});
  }
  return rows;
}
function plan(input){
  const {head,files,manifestPath="maintainer.json",trackIds,predecessor=null,unknownCritical=[],conflicts=[],maxCharacters=6000}=input;
  need(sha(head)&&isObject(files)&&Array.isArray(unknownCritical)&&Array.isArray(conflicts),"Fixed repository head and source inventory required");
  const m=JSON.parse(source(files,manifestPath,head).text),tracks=validateManifest(m),selected=trackIds??[...tracks.keys()],closure=new Set();
  need(Array.isArray(selected)&&selected.length&&selected.every(id=>tracks.has(id)),"Unknown or empty task scope");
  function include(id){if(closure.has(id))return;tracks.get(id).dependsOn.forEach(include);closure.add(id);}
  selected.forEach(include);
  const work=[...closure].map(id=>tracks.get(id));
  const bootstrap=[...new Set([manifestPath,...m.bootstrap,...m.judgmentSources])],required=[...new Set([...bootstrap,...work.flatMap(t=>t.paths)])],blockers=[...unknownCritical.map(x=>"unknown:"+x),...conflicts.map(x=>"conflict:"+x)];
  let pred=null;
  if(predecessor!==null){
    need(nonempty(predecessor.sessionId)&&safePath(predecessor.path)&&nonempty(predecessor.relation)&&sha(predecessor.blobSha),"Direct predecessor identity and evidence required");
    required.push(predecessor.path);
    try{const r=source(files,predecessor.path,head);need(r.sha===predecessor.blobSha,"Predecessor bytes changed");pred={...clone(predecessor),text:r.text};}catch(e){blockers.push(e.message);}
  }else if(input.predecessorRequired)blockers.push("Direct predecessor unavailable; do not substitute latest archive");
  const docs=[];
  for(const path of new Set(required)){try{const r=source(files,path,head);docs.push({path,sha:r.sha,characters:r.text.length,mode:bootstrap.includes(path)?"full":"targeted-expand"});}catch(e){blockers.push(e.message);}}
  let sections=[];
  try{
    const anchors=[...(m.anchors??[]),...work.flatMap(t=>t.anchors)];
    need(anchors.every(a=>required.includes(a.path)),"Anchor outside declared task dependencies");
    sections=resolveSections(files,head,anchors,maxCharacters);
  }catch(e){blockers.push(e.message);}
  const units=bootstrap.filter(p=>docs.some(d=>d.path===p)).map(path=>({id:"full:"+path,path,text:files[path].text,contentDigest:files[path].sha}));
  for(const s of sections)if(!bootstrap.includes(s.path))units.push({id:"part:"+s.id,path:s.path,text:s.text,contentDigest:s.contentDigest});
  if(pred&&!units.some(x=>x.path===pred.path&&x.id==="full:"+pred.path))units.push({id:"predecessor:"+pred.sessionId,path:pred.path,text:pred.text,contentDigest:pred.blobSha});
  const body={head,tracks:work.map(t=>t.id),requiredPaths:[...new Set(required)],sources:docs,units:units.map(({text,...meta})=>meta),directions:m.checkpoints,predecessor:pred?{sessionId:pred.sessionId,path:pred.path,relation:pred.relation,blobSha:pred.blobSha}:null,blockers};
  return {manifest:{...body,digest:digest(body)},units,decision:blockers.length?"BLOCK":"READY_FOR_SEMANTIC_REVIEW",scope:"Read-only structural plan; live branch, CI and understanding require independent verification"};
}
function verifyDelivery(result,delivered){
  const {digest:hash,...body}=result.manifest;need(hash===digest(body)&&!body.blockers.length&&result.decision==="READY_FOR_SEMANTIC_REVIEW","Blocked or altered engineering plan");
  need(Array.isArray(delivered)&&delivered.length===body.units.length,"Incomplete delivery");
  delivered.forEach((r,i)=>need(r.id===body.units[i].id&&typeof r.text==="string"&&gitBlobShaPortable(r.text)===body.units[i].contentDigest,"Delivery mismatch at "+i));
  return {head:body.head,manifestDigest:hash,delivery:"STRUCTURAL_MATCH",semanticUnderstanding:"NOT_ESTABLISHED",releaseApproval:false};
}
function evaluateJudgments(cases,answers){
  need(Array.isArray(cases)&&cases.length&&unique(cases.map(c=>c.id))&&Array.isArray(answers)&&unique(answers.map(a=>a.caseId))&&answers.every(a=>cases.some(c=>c.id===a.caseId)),"Invalid judgment cases");
  const rows=cases.map(c=>{
    const a=answers.find(x=>x.caseId===c.id),actions=new Set(a?.actions??[]),evidence=new Set(a?.evidencePaths??[]);
    const missing=c.requiredActions.filter(x=>!actions.has(x)),forbidden=c.forbiddenActions.filter(x=>actions.has(x)),missingEvidence=c.requiredEvidence.filter(x=>!evidence.has(x));
    return {id:c.id,missing,forbidden,missingEvidence,pass:!!a&&!missing.length&&!forbidden.length&&!missingEvidence.length};
  });
  return {rows,pass:rows.every(r=>r.pass),scope:"Structured decision screen only; actual actions and semantic judgment still require review"};
}
function auditChange({baseHead,candidateHead,baseTree,candidateTree,allowedPaths,protectedPaths,requiredChecks,observedChecks}){
  need(sha(baseHead)&&sha(candidateHead)&&isObject(baseTree)&&isObject(candidateTree)&&unique(allowedPaths)&&unique(protectedPaths)&&unique(requiredChecks)&&Array.isArray(observedChecks),"Invalid change audit input");
  const all=[...new Set([...Object.keys(baseTree),...Object.keys(candidateTree)])];need(all.every(safePath)&&[...Object.values(baseTree),...Object.values(candidateTree)].every(sha),"Invalid tree inventory");
  const changed=all.filter(p=>baseTree[p]!==candidateTree[p]),unexpected=changed.filter(p=>!allowedPaths.includes(p)),protectedChanges=changed.filter(p=>protectedPaths.includes(p));
  const failedChecks=requiredChecks.filter(name=>observedChecks.filter(c=>c.name===name&&c.head===candidateHead&&c.conclusion==="success").length!==1);
  return {baseHead,candidateHead,changed,unexpected,protectedChanges,failedChecks,decision:unexpected.length||protectedChanges.length||failedChecks.length?"BLOCK":"STRUCTURAL_PASS",scope:"Caller-supplied tree and check observations; CI provenance and branch protection are separate host responsibilities"};
}
module.exports={DIRECTIONS,validateManifest,resolveSections,plan,verifyDelivery,evaluateJudgments,auditChange};
