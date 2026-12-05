"use strict";
const {need,clone,canonical,digest,isObject}=require("./integrity.cjs"),{rollSpec,issueRoll,checkRoll}=require("./rules.cjs");
const txt=x=>typeof x==="string"&&x.trim().length>0;
const id=x=>txt(x)&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!["__proto__","constructor","prototype"].includes(x);
const exact=(o,keys)=>need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected dice fields: "+keys);
function outcome(row,value){
  if(row.spec.kind==="extra")return false;
  if(value==="success"||value==="failure")return row.result.success===(value==="success");
  return row.spec.kind==="attack"&&row.result.success&&(value==="critical"?row.result.face===20:value==="ordinary-hit"&&row.result.face!==20);
}
function validateItem(item,prior){
  exact(item,"spec,visibility,reason,dependsOn");const spec=rollSpec(item.spec);
  need(["public","gm"].includes(item.visibility)&&txt(item.reason)&&Math.abs(spec.modifier)<=1000000,"Invalid dice visibility or reason");
  if(item.dependsOn!==null){
    exact(item.dependsOn,"id,outcome");const parent=prior.get(item.dependsOn.id);
    need(parent&&outcome(parent,item.dependsOn.outcome),"Dependent roll must follow a satisfied earlier batch");
    need(parent.batch.visibility!=="gm"||item.visibility==="gm","Private roll dependency cannot become public");
  }
  return spec;
}
function validateRows(rows,input,{ordered=true}={}){
  need(Array.isArray(rows),"Invalid dice rows");const batched=rows.some(r=>r.batch);
  if(!batched)return true;
  need(rows.every(r=>r.batch)&&rows.length<=32&&rows.reduce((n,r)=>n+r.faces.length,0)<=100,"Mixed or oversized dice pool");
  const orderedRows=rows.slice().sort((a,b)=>a.batch.ordinal-b.batch.ordinal);
  if(ordered)need(rows.every((r,i)=>r.spec.id===orderedRows[i].spec.id),"Dice rows not in issuance order");
  const prior=new Map(),ids=new Set(),requests=new Set();let ordinal=0,sequence=0,i=0;
  while(i<orderedRows.length){
    const first=orderedRows[i],b=first.batch;
    need(id(b.id)&&txt(b.session)&&!requests.has(b.id)&&b.sequence===++sequence,"Invalid batch identity or sequence");requests.add(b.id);
    const group=[];while(i<orderedRows.length&&orderedRows[i].batch.id===b.id)group.push(orderedRows[i++]);
    const items=[];
    for(const [index,row] of group.entries()){
      checkRoll(row);const meta=row.batch;
      exact(meta,"id,session,sequence,index,ordinal,inputDigest,requestDigest,visibility,reason,dependsOn");
      need(meta.session===b.session&&meta.sequence===sequence&&meta.index===index&&meta.ordinal===++ordinal&&meta.inputDigest===digest(input)&&meta.requestDigest===b.requestDigest&&!ids.has(row.spec.id),"Invalid issuance evidence");ids.add(row.spec.id);
      const item={spec:row.spec,visibility:meta.visibility,reason:meta.reason,dependsOn:meta.dependsOn};validateItem(item,prior);items.push(item);
    }
    need(b.requestDigest===digest({id:b.id,session:b.session,inputDigest:digest(input),items}),"Batch request digest mismatch");
    for(const row of group)prior.set(row.spec.id,row);
  }
  return true;
}
function validateSessionChain(rows,chain=[],currentSession){
  need(Array.isArray(chain),"Invalid session handoff chain");
  const issued=rows.filter(r=>r.batch).slice().sort((a,b)=>a.batch.ordinal-b.batch.ordinal);
  if(!issued.length){need(!chain.length&&currentSession===undefined,"Handoff without issued batches");return true;}
  const sessions=[issued[0].batch.session];
  for(const h of chain){
    exact(h,"from,to,reason,recoveryDigest");
    need(h.from===sessions.at(-1)&&txt(h.to)&&!sessions.includes(h.to)&&txt(h.reason)&&/^[a-f0-9]{40}$/.test(h.recoveryDigest),"Invalid handoff history");
    sessions.push(h.to);
  }
  let last=0;
  for(const row of issued){const n=sessions.indexOf(row.batch.session);need(n>=last,"Unauthorized or reversed batch session");last=n;}
  if(currentSession!==undefined)need(currentSession===sessions.at(-1),"Pending session mismatch");
  return true;
}
function issueBatch(pending,request,state,randomInt){
  exact(request,"id,session,items");need(id(request.id)&&txt(request.session)&&Array.isArray(request.items)&&request.items.length&&request.items.length<=32,"Invalid batch request");
  const p=clone(pending),old=Object.values(p.rollLocks);
  need(!old.length||old.every(r=>r.batch),"Cannot mix legacy rolls and batches");validateRows(old,p.input,{ordered:false});
  const same=old.filter(r=>r.batch.id===request.id);
  const requestDigest=digest({...request,inputDigest:digest(p.input)});
  if(same.length){need(same[0].batch.requestDigest===requestDigest,"Batch request ID reused with different parameters");return {pending:p,rolls:same.sort((a,b)=>a.batch.index-b.batch.index)};}
  need(!p.candidates.length,"Cannot expand roll pool after candidate generation");
  need(!p.batchSession||p.batchSession===request.session,"Batch session requires explicit handoff");
  const prior=new Map(old.map(r=>[r.spec.id,r])),seen=new Set(prior.keys());
  let count=old.reduce((n,r)=>n+r.faces.length,0);
  const specs=request.items.map(item=>{const spec=validateItem(item,prior);need(!seen.has(spec.id),"Repeated roll ID");seen.add(spec.id);count+=spec.kind==="extra"?spec.count:spec.mode==="normal"?1:2;return spec;});
  need(count<=100&&seen.size<=32,"Dice pool limit");
  if(state.pendingCheck&&!old.length){
    const item=request.items.find(x=>x.spec.id===state.pendingCheck.spec.id);
    need(item&&canonical(item.spec)===canonical(state.pendingCheck.spec)&&item.visibility==="public"&&item.dependsOn===null,"First batch must bind confirmed pending check");
  }
  const sequence=Math.max(0,...old.map(r=>r.batch.sequence))+1,rows=[];
  for(const [index,spec] of specs.entries()){
    const item=request.items[index],row=issueRoll({},spec,randomInt);
    row.batch={id:request.id,session:request.session,sequence,index,ordinal:old.length+index+1,inputDigest:digest(p.input),requestDigest,visibility:item.visibility,reason:item.reason,dependsOn:item.dependsOn};
    p.rollLocks[spec.id]=row;rows.push(row);
  }
  p.batchSession=request.session;validateRows(Object.values(p.rollLocks),p.input,{ordered:false});validateSessionChain(Object.values(p.rollLocks),p.batchHandoffs??[],p.batchSession);return {pending:p,rolls:clone(rows)};
}
function handoff(pending,request,verify){
  exact(request,"from,to,reason,recoveryDigest");need(pending.batchSession===request.from&&txt(request.to)&&request.to!==request.from&&txt(request.reason)&&/^[a-f0-9]{40}$/.test(request.recoveryDigest)&&typeof verify==="function"&&verify(clone(request),clone(pending))===true,"Unverified dice handoff");
  const p=clone(pending),chain=p.batchHandoffs??[];
  need(!chain.some(x=>x.from===request.to||x.to===request.to),"Handoff cycle");
  p.batchSession=request.to;p.batchHandoffs=[...chain,clone(request)];validateSessionChain(Object.values(p.rollLocks),p.batchHandoffs,p.batchSession);return p;
}
function apply(state,e,ctx){
  const p=e.payload,s=state;
  if(e.type==="dice.request-check"){
    exact(p,"spec,reason");const spec=rollSpec(p.spec);
    need(!s.pendingCheck&&spec.kind!=="extra"&&spec.actorId&&Object.hasOwn(s.actors,spec.actorId)&&txt(p.reason)&&canonical(e.audience)===canonical(["public"]),"Public pending check needs actor-bound parameters");
    s.pendingCheck={spec,reason:p.reason,sourceEvent:e.id};
  }else if(e.type==="dice.resolve-check"){
    exact(p,"rollId");const q=s.pendingCheck,row=ctx.rolls.find(r=>r.spec.id===p.rollId);
    need(q&&row&&canonical(row.spec)===canonical(q.spec)&&(!row.batch||row.batch.visibility==="public"),"Pending check does not match issued roll");delete s.pendingCheck;
  }else if(e.type==="dice.cancel-check"){
    exact(p,"playerExcerpt,reason");need(s.pendingCheck&&txt(p.playerExcerpt)&&ctx.input.includes(p.playerExcerpt)&&txt(p.reason),"Pending check cancellation needs actual player input");delete s.pendingCheck;
  }else throw Error("Unknown dice event");
  return s;
}
function checkTurn(before,after,events){
  if(before.pendingCheck)need(events.some(e=>["dice.resolve-check","dice.cancel-check"].includes(e.type)),"Confirmed pending check must be resolved or explicitly cancelled");
}
function publicRows(rows){return clone(rows.filter(r=>!r.batch||r.batch.visibility==="public"));}
module.exports={validateRows,validateSessionChain,issueBatch,handoff,apply,checkTurn,publicRows};
