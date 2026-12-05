"use strict";
const {need,clone,digest,canonical,isObject}=require("./integrity.cjs");
const {issueRoll,checkRoll,boundedResource}=require("./rules.cjs");
const {createLifecycleItem,transitionLifecycle}=require("./lifecycle.cjs");
const d20=require("./d20-adapter.cjs");
const world=require("./world.cjs"),knowledge=require("./knowledge.cjs"),adventure=require("./adventure.cjs"),dice=require("./dice.cjs"),entities=require("./entities.cjs");
const eventId=n=>"EV-"+String(n).padStart(6,"0");
const idOK=x=>typeof x==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype","public","gm"].includes(x);
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const own=(o,k)=>Object.hasOwn(o,k);
function exact(o,fields){need(isObject(o)&&Object.keys(o).sort().join(",")===fields.split(",").sort().join(","),"Unexpected or missing fields: "+fields);}
function audience(a){need(Array.isArray(a)&&new Set(a).size===a.length&&a.every(x=>x==="public"||idOK(x))&&(!a.includes("public")||a.length===1),"Invalid audience");return a;}
function subset(a,b){return b.includes("public")||(!a.includes("public")&&a.every(x=>b.includes(x)));}
function requireRef(o,k,label){need(idOK(k)&&own(o,k),"Unknown "+label);return o[k];}
function initialState(){return {schemaVersion:1,clock:0,actors:{},claims:{},beliefs:{},items:{},effects:{}};}
function reducer(state,event,knownIds,ctx){
  const s=clone(state),p=event.payload,a=event.audience;
  if(event.type.startsWith("d20."))return d20.apply(s,event,ctx);
  if(event.type.startsWith("world."))return world.apply(s,event);
  if(event.type.startsWith("knowledge."))return knowledge.apply(s,event,ctx);
  if(event.type.startsWith("adventure."))return adventure.apply(s,event,ctx);
  if(event.type.startsWith("dice."))return dice.apply(s,event,ctx);
  if(event.type.startsWith("entity."))return entities.apply(s,event,ctx);
  switch(event.type){
    case "actor.create":
      exact(p,"id,name,resources");need(idOK(p.id)&&!own(s.actors,p.id)&&nonempty(p.name)&&isObject(p.resources),"Invalid actor");
      for(const [k,v] of Object.entries(p.resources)){need(idOK(k),"Invalid resource ID");exact(v,"current,max");boundedResource(v.current,v.max,0);}
      s.actors[p.id]={name:p.name,resources:clone(p.resources),audience:a,sourceIds:[event.id]};s.beliefs[p.id]={};break;
    case "resource.change":{
      exact(p,"actorId,resource,delta");const actor=requireRef(s.actors,p.actorId,"actor");need(subset(a,actor.audience),"Resource audience exceeds actor audience");
      need(!d20.protectedResource(actor,p.resource),"Use the typed rules adapter for governed resources");const r=requireRef(actor.resources,p.resource,"resource");r.current=boundedResource(r.current,r.max,p.delta);actor.sourceIds.push(event.id);break;}
    case "clock.advance":{
      exact(p,"seconds");need(!s.encounter,"Advance time through encounter turn transitions");need(Number.isSafeInteger(p.seconds)&&p.seconds>0&&Number.isSafeInteger(s.clock+p.seconds),"Invalid time advance");s.clock+=p.seconds;
      for(const [id,e] of Object.entries(s.effects))if(e.expiresAt!==null&&e.expiresAt<=s.clock)delete s.effects[id];break;}
    case "effect.start":
      exact(p,"id,actorId,text,durationSeconds");need(idOK(p.id)&&!own(s.effects,p.id)&&nonempty(p.text),"Invalid effect");
      need(subset(a,requireRef(s.actors,p.actorId,"actor").audience),"Effect audience exceeds actor audience");
      need(p.durationSeconds===null||Number.isSafeInteger(p.durationSeconds)&&p.durationSeconds>0&&Number.isSafeInteger(s.clock+p.durationSeconds),"Invalid duration");
      s.effects[p.id]={actorId:p.actorId,text:p.text,expiresAt:p.durationSeconds===null?null:s.clock+p.durationSeconds,audience:a,sourceIds:[event.id]};break;
    case "effect.end":{
      exact(p,"id");const old=requireRef(s.effects,p.id,"effect");need(subset(a,old.audience),"Effect audience escalation");delete s.effects[p.id];break;}
    case "claim.record":
      exact(p,"id,text,truth");need(idOK(p.id)&&!own(s.claims,p.id)&&nonempty(p.text)&&["true","false","unknown"].includes(p.truth),"Invalid claim");
      need(a.length===0,"Objective claims must be GM-only; disclose via beliefs");
      s.claims[p.id]={text:p.text,truth:p.truth,revision:1,sourceIds:[event.id]};break;
    case "claim.revise":{
      exact(p,"id,text,truth,reason");const c=requireRef(s.claims,p.id,"claim");
      need(a.length===0&&nonempty(p.text)&&nonempty(p.reason)&&["true","false","unknown"].includes(p.truth),"Invalid claim revision");
      s.claims[p.id]={text:p.text,truth:p.truth,revision:c.revision+1,sourceIds:[...c.sourceIds,event.id]};break;}
    case "belief.record":{
      need(!s.strictKnowledge,"Strict knowledge mode requires verified acquisition");
      exact(p,"actorId,claimId,text,status,basis");requireRef(s.actors,p.actorId,"actor");requireRef(s.claims,p.claimId,"claim");
      need(canonical(a)===canonical([p.actorId])&&nonempty(p.text)&&nonempty(p.basis)&&["observed","reported","suspected","believed","disputed","forgotten"].includes(p.status),"Invalid belief or audience");
      // The belief stores what this actor actually learned, not a live pointer to objective truth.
      const old=s.beliefs[p.actorId][p.claimId];
      s.beliefs[p.actorId][p.claimId]={text:p.text,status:p.status,basis:p.basis,revision:(old?.revision||0)+1,sourceIds:[...(old?.sourceIds||[]),event.id]};break;}
    case "item.create":
      exact(p,"id,kind,text,trigger,dependencies");
      need(idOK(p.id)&&!own(s.items,p.id)&&nonempty(p.text)&&Array.isArray(p.dependencies)&&p.dependencies.every(id=>own(s.items,id)),"Invalid lifecycle item");
      s.items[p.id]={...createLifecycleItem({id:p.id,kind:p.kind,visibility:"scoped",trigger:p.trigger,dependencies:p.dependencies},{eventId:event.id,reason:p.text,knownEventIds:knownIds}),text:p.text,audience:a,sourceIds:[event.id]};break;
    case "item.transition":{
      exact(p,"id,action,evidence");const old=requireRef(s.items,p.id,"lifecycle item");
      need(canonical(a)===canonical(old.audience),"Lifecycle audience cannot change implicitly");
      need(isObject(p.evidence),"Missing transition evidence");
      if(p.action==="activate")need(old.dependencies.every(id=>s.items[id].status==="completed"),"Unresolved dependency");
      if(p.action==="supersede")need(own(s.items,p.evidence.replacementId)&&["active","pending","paused"].includes(s.items[p.evidence.replacementId].status),"Missing replacement");
      const next=transitionLifecycle(old,p.action,{...p.evidence,eventId:event.id,knownEventIds:knownIds}).after;
      s.items[p.id]={...next,sourceIds:[...old.sourceIds,event.id]};break;}
    case "turn.anchor":
      exact(p,"inputDigest,replyDigest");need(a.length===0&&[p.inputDigest,p.replyDigest].every(x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x)),"Invalid turn anchor");break;
    case "observation":
      exact(p,"text");need(nonempty(p.text),"Empty observation");break;
    default:throw new Error("Unknown event type "+event.type);
  }
  return s;
}
function makeEvent(state,previous,proposal,ctx){
  exact(proposal,"type,payload,audience,sources,reason");
  const id=eventId(previous.length+1),knownIds=previous.map(x=>x.id);
  audience(proposal.audience);need(nonempty(proposal.reason)&&Array.isArray(proposal.sources)&&new Set(proposal.sources).size===proposal.sources.length&&proposal.sources.every(x=>knownIds.includes(x)),"Invalid event provenance");
  // Reason is GM-side audit metadata; no general-purpose state patch is accepted.
  const e={...clone(proposal),id,previousHash:previous.at(-1)?.hash??null,before:digest(state)};
  const after=reducer(state,e,[...knownIds,id],ctx?{...ctx,history:previous}:ctx);require("./d20-extended.cjs").afterEvent(state,after,e);world.checkClock(state,after,e);e.after=digest(after);e.hash=digest(e);return {event:e,state:after};
}
function verifyEvent(state,history,event,ctx){
  const p={type:event.type,payload:event.payload,audience:event.audience,sources:event.sources,reason:event.reason};
  const next=makeEvent(state,history,p,ctx);
  need(canonical(next.event)===canonical(event),"Event chain or derived state mismatch");return next.state;
}
function genesis(){return {schemaVersion:1,turns:[],head:null};}
function replay(log){
  exact(log,"schemaVersion,turns,head");need(log.schemaVersion===1&&Array.isArray(log.turns),"Unsupported ledger");
  let state=initialState(),events=[],head=null;
  for(const [i,t] of log.turns.entries()){
    exact(t,"number,input,reply,events,rolls,sources,receipt,previousHead,hash"+(own(t,"delivery")?",delivery":""));if(own(t,"delivery"))validateDelivery(t.delivery);
    need(t.number===i+1&&t.previousHead===head&&nonempty(t.input)&&nonempty(t.reply)&&Array.isArray(t.events)&&Array.isArray(t.rolls)&&Array.isArray(t.sources),"Invalid turn");
    dice.validateRows(t.rolls,t.input);dice.validateSessionChain(t.rolls,t.receipt.batchHandoffs??[]);const seen=new Set();for(const r of t.rolls){checkRoll(r);need(!seen.has(r.spec.id),"Duplicate roll");seen.add(r.spec.id);}
    const {hash,...unsigned}=t;need(hash===digest(unsigned),"Turn hash mismatch");
    const candidate={number:t.number,input:t.input,reply:t.reply,events:t.events,rolls:t.rolls,sources:t.sources,previousHead:t.previousHead,...(own(t,"delivery")?{delivery:t.delivery}:{})};
    need(t.receipt?.candidateDigest===digest(candidate),"Receipt candidate mismatch");
    const anchor=t.events.at(-1);need(anchor?.type==="turn.anchor"&&t.events.filter(e=>e.type==="turn.anchor").length===1&&canonical(anchor.payload)===canonical({inputDigest:digest(t.input),replyDigest:digest(t.reply)}),"Missing or inconsistent raw-turn anchor");
    t.sources.forEach(sourceRef);
    const ctx={rolls:t.rolls,sources:t.sources,used:new Set(),input:t.input,startIndex:events.length};const turnBefore=state;
    for(const e of t.events){state=verifyEvent(state,events,e,ctx);events.push(clone(e));}
    adventure.checkTurn(turnBefore,state,t.events);dice.checkTurn(turnBefore,state,t.events);head=hash;
  }
  need(log.head===head,"Ledger HEAD mismatch");return {state,events,head,turns:log.turns.length};
}
function openTurn(log,input){
  const r=replay(log);need(nonempty(input),"Empty input");
  return {schemaVersion:1,head:r.head,number:r.turns+1,input,rollLocks:{},candidates:[],rejected:[]};
}
function checkPending(log,pending){
  const r=replay(log);need(pending?.schemaVersion===1&&pending.head===r.head&&pending.number===r.turns+1&&nonempty(pending.input)&&isObject(pending.rollLocks)&&Array.isArray(pending.candidates)&&Array.isArray(pending.rejected),"Stale or invalid pending turn");
  for(const [id,r] of Object.entries(pending.rollLocks)){checkRoll(r);need(id===r.spec.id,"Roll lock identity mismatch");}dice.validateRows(Object.values(pending.rollLocks),pending.input,{ordered:false});dice.validateSessionChain(Object.values(pending.rollLocks),pending.batchHandoffs??[],pending.batchSession);return r;
}
function lockRoll(log,pending,spec,randomInt){
  checkPending(log,pending);need(!pending.batchSession,"Use the batch interface for a batch-locked turn");const p=clone(pending),r=issueRoll(p.rollLocks,spec,randomInt);p.rollLocks[r.spec.id]=r;return {pending:p,roll:clone(r)};
}
function lockBatch(log,pending,request,randomInt){const r=checkPending(log,pending);return dice.issueBatch(pending,request,r.state,randomInt);}
function handoffBatch(log,pending,request,verify){checkPending(log,pending);return dice.handoff(pending,request,verify);}
function sourceRef(s){exact(s,"id,locator,contentDigest");need(nonempty(s.id)&&nonempty(s.locator)&&/^[a-f0-9]{40,64}$/.test(s.contentDigest),"Invalid source reference");}
function validateDelivery(d){exact(d,"packetDigest,responseDigest,reviewDigest,transportId");need([d.packetDigest,d.responseDigest,d.reviewDigest].every(x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x))&&nonempty(d.transportId),"Invalid delivery metadata");}
function stage(log,pending,draft){
  const r=checkPending(log,pending);exact(draft,"reply,proposals,rollIds,sources"+(own(draft,"delivery")?",delivery":""));if(own(draft,"delivery"))validateDelivery(draft.delivery);
  need(nonempty(draft.reply)&&Array.isArray(draft.proposals)&&Array.isArray(draft.rollIds)&&new Set(draft.rollIds).size===draft.rollIds.length&&Array.isArray(draft.sources),"Invalid draft");
  draft.sources.forEach(sourceRef);
  const rolls=draft.rollIds.map(id=>clone(requireRef(pending.rollLocks,id,"issued roll")));
  if(pending.batchSession){need(rolls.length===Object.keys(pending.rollLocks).length,"Candidate must account for the entire issued batch pool");dice.validateRows(rolls,pending.input);}
  else dice.validateRows(rolls,pending.input);
  let state=r.state,history=r.events.slice(),events=[];const ctx={rolls,sources:draft.sources,used:new Set(),input:pending.input,startIndex:history.length};
  for(const proposal of draft.proposals){need(proposal.type!=="turn.anchor","Turn anchors are host-generated");const x=makeEvent(state,history,proposal,ctx);state=x.state;history.push(x.event);events.push(x.event);}
  const anchor=makeEvent(state,history,{type:"turn.anchor",payload:{inputDigest:digest(pending.input),replyDigest:digest(draft.reply)},audience:[],sources:[],reason:"Bind exact raw conversation to confirmed ledger"});events.push(anchor.event);adventure.checkTurn(r.state,state,events);dice.checkTurn(r.state,state,events);
  const body={number:pending.number,input:pending.input,reply:draft.reply,events,rolls,sources:clone(draft.sources),previousHead:r.head,...(own(draft,"delivery")?{delivery:clone(draft.delivery)}:{})};
  const candidate={...body,digest:digest(body)},p=clone(pending);
  if(!p.candidates.some(c=>c.digest===candidate.digest))p.candidates.push(candidate);
  return {pending:p,candidate:clone(candidate),previewState:state};
}
function reject(log,pending,candidateDigest){checkPending(log,pending);need(pending.candidates.some(c=>c.digest===candidateDigest),"Unknown candidate");const p=clone(pending);if(!p.rejected.includes(candidateDigest))p.rejected.push(candidateDigest);return p;}
function confirm(log,pending,receipt,verifyReceipt){
  const r=checkPending(log,pending);need(typeof verifyReceipt==="function"&&isObject(receipt)&&nonempty(receipt.candidateDigest),"Independent confirmation policy required");
  const c=pending.candidates.find(x=>x.digest===receipt.candidateDigest);need(c&&!pending.rejected.includes(c.digest),"Unknown or rejected candidate");
  const {digest:cd,...body}=c;need(cd===digest(body)&&body.input===pending.input&&body.previousHead===r.head&&body.number===pending.number,"Candidate tampering");
  // Revalidate candidate against canonical history and all persisted roll locks.
  let state=r.state,history=r.events.slice();const ctx={rolls:body.rolls,sources:body.sources,used:new Set(),input:body.input,startIndex:history.length};for(const e of body.events){state=verifyEvent(state,history,e,ctx);history.push(e);}
  for(const roll of body.rolls){checkRoll(roll);need(canonical(roll)===canonical(requireRef(pending.rollLocks,roll.spec.id,"locked roll")),"Candidate uses altered roll");}
  if(pending.batchSession)need(body.rolls.length===Object.keys(pending.rollLocks).length,"Candidate omits issued dice");
  dice.validateRows(body.rolls,body.input);body.sources.forEach(sourceRef);
  need(verifyReceipt(clone(receipt),clone(c))===true,"Host did not verify delivery and acceptance");
  const t={...body,receipt:{...clone(receipt),...(pending.batchHandoffs?{batchHandoffs:clone(pending.batchHandoffs)}:{})}},entry={...t,hash:digest(t)};
  const next={schemaVersion:1,turns:[...clone(log.turns),entry],head:entry.hash};
  replay(next);return next;
}
function historicalPrefix(log,turns){
  replay(log);need(Number.isSafeInteger(turns)&&turns>=0&&turns<=log.turns.length,"Invalid historical turn");
  const rows=clone(log.turns.slice(0,turns));return {schemaVersion:1,turns:rows,head:rows.at(-1)?.hash??null};
}
function recovery(log,expectedHead){const r=replay(log);need(r.head===expectedHead,"Recovery head mismatch");return {head:r.head,stateDigest:digest(r.state),turns:r.turns,eventCount:r.events.length,state:r.state};}
module.exports={genesis,replay,openTurn,lockRoll,lockBatch,handoffBatch,stage,reject,confirm,recovery,historicalPrefix,initialState};
