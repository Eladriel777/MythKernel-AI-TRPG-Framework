"use strict";
const k=require("./kernel.cjs"),{clone,digest,need}=require("./integrity.cjs");
// Derived history: immutable versions from confirmed typed events only. No
// parallel mutable knowledge database; current state still comes from replay.
function knowledgeHistory(log){
  const {events,state}=k.replay(log),claims=new Map(),beliefs=new Map(),items=new Map();
  function append(map,key,event,value,status){
    const rows=map.get(key)||[];
    if(rows.length){rows.at(-1).status="superseded";rows.at(-1).supersededBy=event.id;}
    rows.push({key,version:rows.length+1,eventId:event.id,eventHash:event.hash,sourceIds:clone(event.sources),value:clone(value),valueDigest:digest(value),status});
    map.set(key,rows);
  }
  for(const e of events){const p=e.payload;
    if(["claim.record","claim.revise"].includes(e.type))append(claims,p.id,e,{text:p.text,truth:p.truth},"current");
    if(["belief.record","knowledge.acquire"].includes(e.type))append(beliefs,JSON.stringify([p.actorId,p.claimId]),e,{text:p.text,status:p.status,basis:p.basis??p.evidence.reason},p.status==="forgotten"?"withdrawn":"current");
    if(e.type==="item.create")append(items,p.id,e,{kind:p.kind,text:p.text,trigger:p.trigger,dependencies:p.dependencies,status:"pending"},"current");
    if(e.type==="item.transition")append(items,p.id,e,{action:p.action,evidence:p.evidence},"current");
  }
  for(const [id,c] of Object.entries(state.claims))need(claims.get(id)?.length===c.revision,"Claim history mismatch");
  for(const [actor,rows] of Object.entries(state.beliefs))for(const [id,b] of Object.entries(rows))need(beliefs.get(JSON.stringify([actor,id]))?.length===b.revision,"Belief history mismatch");
  return {head:log.head,claimVersions:[...claims.values()].flat(),beliefVersions:[...beliefs.values()].flat(),lifecycleVersions:[...items.values()].flat(),scope:"GM audit only; not actor context"};
}
module.exports={knowledgeHistory};
