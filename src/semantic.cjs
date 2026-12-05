"use strict";
const {need,clone,canonical,digest}=require("./integrity.cjs"),{reciprocalRankFusion}=require("./retrieval.cjs");
// Content-bound local/authorized embedding contract; no network transfer here.
function prepare(head,view,query,requiredIds,ranking,temporal={}){
  need(typeof query==="string"&&query.trim()&&Array.isArray(ranking)&&Array.isArray(requiredIds),"Invalid semantic query");
  const records=ranking.map(r=>({id:r.id,text:r.record.text,textDigest:digest(r.record.text)})).sort((a,b)=>a.id.localeCompare(b.id));
  const request={schemaVersion:1,head,view:clone(view),query,queryDigest:digest(query),temporal:clone(temporal),requiredIds:requiredIds.slice().sort(),records};
  return {request,requestDigest:digest(request),lexicalRank:ranking.map(r=>r.id),scope:"Local or explicitly authorized embedding only"};
}
function rank(manifest,embedding){
  const req=manifest.request;
  need(manifest.requestDigest===digest(req)&&embedding?.requestDigest===manifest.requestDigest&&typeof embedding.modelId==="string"&&embedding.modelId.trim()&&typeof embedding.modelVersion==="string"&&embedding.modelVersion.trim(),"Embedding is not bound to request and model version");
  const dim=embedding.queryVector?.length;need(Number.isSafeInteger(dim)&&dim>=1&&dim<=16384,"Invalid vector dimension");
  function norm(v){need(Array.isArray(v)&&v.length===dim&&v.every(Number.isFinite),"Invalid vector");const scale=v.reduce((m,x)=>Math.max(m,Math.abs(x)),0);need(scale>0,"Zero vector");const s=v.map(x=>x/scale),n=Math.sqrt(s.reduce((a,x)=>a+x*x,0));return s.map(x=>x/n);}
  const q=norm(embedding.queryVector),expected=new Map(req.records.map(r=>[r.id,r])),scores=new Map();
  need(Array.isArray(embedding.records)&&embedding.records.length===expected.size,"Embedding coverage mismatch");
  for(const r of embedding.records){need(expected.has(r.id)&&!scores.has(r.id)&&r.textDigest===expected.get(r.id).textDigest,"Unknown, duplicate or stale vector");const v=norm(r.vector);scores.set(r.id,Math.max(-1,Math.min(1,v.reduce((a,x,i)=>a+x*q[i],0))));}
  const mandatory=new Set(req.requiredIds),priority=(a,b)=>Number(mandatory.has(b))-Number(mandatory.has(a));
  const dense=[...scores.keys()].sort((a,b)=>priority(a,b)||scores.get(b)-scores.get(a)||a.localeCompare(b));
  const fusion=reciprocalRankFusion([manifest.lexicalRank,dense]);
  const fused=[...scores.keys()].sort((a,b)=>priority(a,b)||fusion.get(b)-fusion.get(a)||a.localeCompare(b));
  return {requestDigest:manifest.requestDigest,modelId:embedding.modelId,modelVersion:embedding.modelVersion,dimension:dim,denseRank:dense,fusedRank:fused,cosineScores:dense.map(id=>({id,score:scores.get(id)})),scope:"Exact supplied-vector arithmetic; no independent model or relevance proof"};
}
module.exports={prepare,rank};
