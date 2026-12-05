"use strict";
const {need,canonical,clone}=require("./integrity.cjs");
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function d20(spec,faces){
  need(spec&&["normal","advantage","disadvantage"].includes(spec.mode)&&["check","save","attack"].includes(spec.kind),"Invalid d20 rule");
  need(Number.isSafeInteger(spec.modifier)&&Number.isSafeInteger(spec.target),"Invalid d20 parameters");
  need(Array.isArray(faces)&&faces.length===(spec.mode==="normal"?1:2)&&faces.every(n=>integer(n,1,20)),"Invalid d20 faces");
  const face=spec.mode==="advantage"?Math.max(...faces):spec.mode==="disadvantage"?Math.min(...faces):faces[0],total=face+spec.modifier;
  need(Number.isSafeInteger(total),"Unsafe roll total");
  return {face,total,success:spec.kind==="attack"?face===20||(face!==1&&total>=spec.target):total>=spec.target};
}
function rollSpec(spec){
  need(spec&&typeof spec.id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(spec.id)&&!["__proto__","constructor","prototype"].includes(spec.id),"Invalid roll ID");
  need(["id,kind,mode,modifier,target","actorId,id,kind,mode,modifier,purpose,target"].includes(Object.keys(spec).sort().join(",")),"Unexpected roll fields");
  if(Object.hasOwn(spec,"actorId"))need(typeof spec.actorId==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(spec.actorId)&&typeof spec.purpose==="string"&&spec.purpose.trim(),"Invalid actor-bound roll");
  d20(spec,spec.mode==="normal"?[1]:[1,1]);return clone(spec);
}
function issueRoll(locks,spec,randomInt){
  spec=rollSpec(spec);
  if(Object.hasOwn(locks,spec.id)){const old=locks[spec.id];need(canonical(old.spec)===canonical(spec),"Roll already locked with different parameters");return clone(old);}
  need(typeof randomInt==="function","Trusted random source required");
  const faces=Array.from({length:spec.mode==="normal"?1:2},()=>randomInt(1,21));
  return {spec,faces,result:d20(spec,faces)};
}
function checkRoll(row){
  need(canonical(row.result)===canonical(d20(rollSpec(row.spec),row.faces)),"Roll arithmetic mismatch");
}
function boundedResource(current,max,delta){
  need(integer(current,0,Number.MAX_SAFE_INTEGER)&&integer(max,current,Number.MAX_SAFE_INTEGER)&&Number.isSafeInteger(delta),"Invalid resource operation");
  const next=current+delta;need(integer(next,0,max),"Resource out of bounds");return next;
}
module.exports={d20,issueRoll,checkRoll,boundedResource};
