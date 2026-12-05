"use strict";
const k=require("./kernel.cjs"),{need,clone,digest,canonical,isObject}=require("./integrity.cjs"),{checkRoll}=require("./rules.cjs");
// A store implements read() and compareAndSwap(expectedRevision, nextDocument).
// Revision covers pending drafts and dice, not only the confirmed ledger head.
function initialDocument(){return {schemaVersion:1,revision:0,log:k.genesis(),pending:null};}
function validateDocument(d){
  need(d?.schemaVersion===1&&Number.isSafeInteger(d.revision)&&d.revision>=0&&Object.keys(d).sort().join(",")==="log,pending,revision,schemaVersion","Invalid host document");
  k.replay(d.log);
  if(d.pending!==null){
    const p=d.pending;
    need(p.schemaVersion===1&&p.head===d.log.head&&p.number===d.log.turns.length+1&&typeof p.input==="string"&&p.input.trim()&&isObject(p.rollLocks)&&Array.isArray(p.candidates)&&Array.isArray(p.rejected),"Stale pending turn");
    for(const [id,r] of Object.entries(p.rollLocks)){checkRoll(r);need(id===r.spec.id,"Roll lock identity mismatch");}
    const ids=p.candidates.map(c=>c.digest);
    need(new Set(ids).size===ids.length&&p.rejected.every(id=>ids.includes(id)),"Inconsistent candidate catalog");
    for(const c of p.candidates){const {digest:cd,...body}=c;need(cd===digest(body)&&body.input===p.input&&body.number===p.number&&body.previousHead===p.head,"Candidate identity mismatch");}
  }
  return clone(d);
}
function memoryStore(doc=initialDocument()){
  let value=validateDocument(doc);
  return {read:()=>clone(value),compareAndSwap(revision,next){if(value.revision!==revision)return false;need(next.revision===revision+1,"Revision must advance exactly once");value=validateDocument(next);return true;}};
}
function createHost(store,policy){
  need(store&&typeof store.read==="function"&&typeof store.compareAndSwap==="function","Store required");
  need(policy&&typeof policy.randomInt==="function"&&typeof policy.verifyReceipt==="function"&&typeof policy.authorizeView==="function"&&typeof policy.verifySource==="function","Trusted host policies required");
  function read(){return validateDocument(store.read());}
  function mutate(fn){
    const d=read(),result=fn(d),next={...d,...result.patch,revision:d.revision+1};
    validateDocument(next);need(store.compareAndSwap(d.revision,next)===true,"Concurrent write; reload instead of retrying blindly");
    return clone(result.value??null);
  }
  function active(d){need(d.pending,"No pending turn");return d.pending;}
  function candidate(d,id){const c=active(d).candidates.find(x=>x.digest===id);need(c,"Unknown candidate");return c;}
  return Object.freeze({
    status(){const d=read();return {revision:d.revision,head:d.log.head,confirmedTurns:d.log.turns.length,hasPending:d.pending!==null,candidates:d.pending?.candidates.map(c=>({digest:c.digest,rejected:d.pending.rejected.includes(c.digest)}))??[]};},
    open(input){return mutate(d=>{need(d.pending===null,"Resolve existing pending turn first");return {patch:{pending:k.openTurn(d.log,input)},value:{number:d.log.turns.length+1}};});},
    roll(spec){return mutate(d=>{const r=k.lockRoll(d.log,active(d),spec,policy.randomInt);return {patch:{pending:r.pending},value:r.roll};});},
    stage(draft){return mutate(d=>{
      need(Array.isArray(draft.sources)&&draft.sources.every(s=>policy.verifySource(clone(s))===true),"Unverified external source");
      const r=k.stage(d.log,active(d),draft);
      return {patch:{pending:r.pending},value:{digest:r.candidate.digest,reply:r.candidate.reply}};
    });},
    reject(id){return mutate(d=>({patch:{pending:k.reject(d.log,active(d),id)},value:{rejected:id}}));},
    confirm(receipt){return mutate(d=>{
      const c=candidate(d,receipt.candidateDigest);need(c.sources.every(s=>policy.verifySource(clone(s))===true),"External source no longer verified");
      const log=k.confirm(d.log,active(d),receipt,policy.verifyReceipt);
      return {patch:{log,pending:null},value:{head:log.head,confirmedTurns:log.turns.length}};
    });},
    cancel(reason,authorized){return mutate(d=>{active(d);need(typeof reason==="string"&&reason.trim()&&typeof authorized==="function"&&authorized(reason)===true,"Cancellation requires host authorization");return {patch:{pending:null},value:{cancelled:true}};});},
    context(principal,view,options){
      need(policy.authorizeView(principal,clone(view))===true,"Perspective access denied");
      return require("./views.cjs").contextFor(read().log,view,options);
    },
    recover(expectedHead){const d=read(),r=k.recovery(d.log,expectedHead);return {head:r.head,stateDigest:r.stateDigest,turns:r.turns,eventCount:r.eventCount,hasPending:d.pending!==null};}
  });
}
module.exports={initialDocument,validateDocument,memoryStore,createHost};
