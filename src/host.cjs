"use strict";
const continuity=require("./continuity.cjs");
const k=require("./kernel.cjs"),{need,clone,digest,canonical,isObject}=require("./integrity.cjs"),{checkRoll}=require("./rules.cjs");
// A store implements read() and compareAndSwap(expectedRevision, nextDocument).
// Revision covers pending drafts and dice, not only the confirmed ledger head.
function initialDocument(){return {schemaVersion:1,revision:0,log:k.genesis(),pending:null};}
function validateDocument(d){
  need(d?.schemaVersion===1&&Number.isSafeInteger(d.revision)&&d.revision>=0&&["log,pending,revision,schemaVersion","log,pending,revision,schemaVersion,side"].includes(Object.keys(d).sort().join(",")),"Invalid host document");
  k.replay(d.log);continuity.validateSide(d.side??[]);need((d.side??[]).every(x=>x.relatedHead===null||d.log.turns.some(t=>t.hash===x.relatedHead)),"Invalid side history anchor");
  if(d.pending!==null){
    const p=d.pending;
    need(p.schemaVersion===1&&p.head===d.log.head&&p.number===d.log.turns.length+1&&typeof p.input==="string"&&p.input.trim()&&isObject(p.rollLocks)&&Array.isArray(p.candidates)&&Array.isArray(p.rejected),"Stale pending turn");
    for(const [id,r] of Object.entries(p.rollLocks)){checkRoll(r);need(id===r.spec.id,"Roll lock identity mismatch");}
    const dice=require("./dice.cjs");dice.validateRows(Object.values(p.rollLocks),p.input,{ordered:false});dice.validateSessionChain(Object.values(p.rollLocks),p.batchHandoffs??[],p.batchSession);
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
  let activeGuard=null;
  function mutate(fn){
    const d=read();if(activeGuard)need(activeGuard({head:d.log.head,revision:d.revision})===true,"Operation authorization denied");
    const result=fn(d),next={...d,...result.patch,revision:d.revision+1};
    validateDocument(next);need(store.compareAndSwap(d.revision,next)===true,"Concurrent write; reload instead of retrying blindly");
    return clone(result.value??null);
  }
  function active(d){need(d.pending,"No pending turn");return d.pending;}
  function candidate(d,id){const c=active(d).candidates.find(x=>x.digest===id);need(c,"Unknown candidate");return c;}
  const api={
    status(){const d=read();return {revision:d.revision,head:d.log.head,confirmedTurns:d.log.turns.length,hasPending:d.pending!==null,candidates:d.pending?.candidates.map(c=>({digest:c.digest,rejected:d.pending.rejected.includes(c.digest)}))??[]};},
    open(input){return mutate(d=>{need(d.pending===null,"Resolve existing pending turn first");return {patch:{pending:k.openTurn(d.log,input)},value:{number:d.log.turns.length+1}};});},
    roll(spec){return mutate(d=>{const r=k.lockRoll(d.log,active(d),spec,policy.randomInt);return {patch:{pending:r.pending},value:r.roll};});},
    rollBatch(request){return mutate(d=>{const r=k.lockBatch(d.log,active(d),request,policy.randomInt);return {patch:{pending:r.pending},value:r.rolls};});},
    handoffBatch(request){return mutate(d=>{const p=k.handoffBatch(d.log,active(d),request,policy.verifyHandoff);return {patch:{pending:p},value:{session:p.batchSession}};});},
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
    recordSide(exchange){return mutate(d=>{need(typeof policy.verifySide==="function"&&policy.verifySide(clone(exchange))===true,"Side exchange not independently verified");const side=continuity.appendSide(d.side??[],exchange,d.log.head);return {patch:{side},value:{number:side.length,hash:side.at(-1).hash}};});},
    recoveryPlan(request,registry){return continuity.prepareRecovery(read(),request,registry);},
    authorized(action,arg,guard){
      need(!activeGuard&&["open","roll","rollBatch","handoffBatch","stage","reject","confirm","recordSide"].includes(action)&&typeof guard==="function","Invalid authorized dispatch");
      activeGuard=guard;try{return api[action](arg);}finally{activeGuard=null;}
    },
    characterSheet(principal,actorId){need(typeof policy.authorizeSheet==="function"&&policy.authorizeSheet(principal,actorId)===true,"Sheet access denied");return require("./entities.cjs").project(k.replay(read().log).state,actorId);},
    recover(expectedHead){const d=read(),r=k.recovery(d.log,expectedHead);return {head:r.head,stateDigest:r.stateDigest,turns:r.turns,eventCount:r.eventCount,hasPending:d.pending!==null};}
  };return Object.freeze(api);
}
module.exports={initialDocument,validateDocument,memoryStore,createHost};
