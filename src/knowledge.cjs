"use strict";
const {need,clone,canonical,isObject}=require("./integrity.cjs");
const own=(o,k)=>Object.hasOwn(o,k);
const txt=x=>typeof x==="string"&&x.trim().length>0;
const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype","public","gm"].includes(x);
const known=b=>b&&["observed","reported","suspected","believed","disputed"].includes(b.status);
const exact=(o,keys)=>need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected knowledge fields: "+keys);
const allowed=(a,actor)=>a.includes("public")||a.includes(actor);
function person(s,key){need(id(key)&&own(s.actors,key),"Unknown person");return s.beliefs[key];}
function claim(s,key){need(id(key)&&own(s.claims,key),"Unknown claim");return s.claims[key];}
function validateUse(s,actorId,u){
  exact(u,"claimId,mode");claim(s,u.claimId);const b=person(s,actorId)[u.claimId];
  need(["fact","judgment","question"].includes(u.mode),"Invalid knowledge use");
  if(u.mode==="fact")need(b?.status==="observed","Actor lacks confirmed observation");
  if(u.mode==="judgment")need(known(b),"Actor has not obtained this information");
  if(u.mode==="question")need(!b||["reported","suspected","disputed","forgotten"].includes(b.status),"Question mode conflicts with declared knowledge");
}
function apply(s,e,ctx){
  const p=e.payload;
  switch(e.type){
    case "knowledge.strict":
      exact(p,"reason");need(e.audience.length===0&&!s.strictKnowledge&&txt(p.reason),"Strict knowledge mode is one-way");s.strictKnowledge=true;break;
    case "knowledge.action":{
      exact(p,"actorId,text,uses,disclosures");person(s,p.actorId);
      need(txt(p.text)&&Array.isArray(p.uses)&&Array.isArray(p.disclosures),"Invalid actor action");
      for(const u of p.uses)validateUse(s,p.actorId,u);
      for(const d of p.disclosures){
        exact(d,"recipientId,claimId,text");person(s,d.recipientId);
        need(d.recipientId!==p.actorId&&txt(d.text)&&allowed(e.audience,d.recipientId)&&p.uses.some(u=>u.claimId===d.claimId&&["fact","judgment"].includes(u.mode)),"Disclosure lacks speaker knowledge, recipient or actual utterance");
      }break;}
    case "knowledge.acquire":{
      exact(p,"actorId,claimId,text,status,channel,evidence");const beliefs=person(s,p.actorId),c=claim(s,p.claimId),old=beliefs[p.claimId];
      need(canonical(e.audience)===canonical([p.actorId])&&txt(p.text)&&["observed","reported","suspected","believed","disputed","forgotten"].includes(p.status)&&isObject(p.evidence)&&txt(p.evidence.reason),"Invalid acquisition");
      const v=p.evidence,prior=ctx.history;
      const sourceEvent=()=>{
        need(id(v.eventId)&&e.sources.includes(v.eventId),"Acquisition must cite actual preceding source event");
        const row=prior.find(x=>x.id===v.eventId);need(row&&allowed(row.audience,p.actorId),"Acquisition source not accessible to actor");return row;
      };
      if(p.status==="observed")need(c.truth==="true"&&p.text===c.text,"Observed knowledge must match the registered fact");
      switch(p.channel){
        case "observation":{
          exact(v,"reason,eventId");const r=sourceEvent();need(r.type==="observation"||r.type==="knowledge.action","No actual observable event");break;}
        case "reported":{
          exact(v,"reason,eventId,speakerId");const r=sourceEvent();
          need(r.type==="knowledge.action"&&r.payload.actorId===v.speakerId&&r.payload.disclosures.some(x=>x.recipientId===p.actorId&&x.claimId===p.claimId&&x.text===p.text)&&p.status!=="observed","No actual speaker disclosure, or hearsay elevated to fact");break;}
        case "reading":case "background":
          exact(v,"reason,reference");need(ctx.sources.some(x=>canonical(x)===canonical(v.reference)),"No declared reading/background source");break;
        case "check":{
          exact(v,"reason,rollId");const r=ctx.rolls.find(x=>x.spec.id===v.rollId);
          need(r&&!ctx.used.has(v.rollId)&&r.spec.actorId===p.actorId&&r.spec.purpose==="knowledge"&&r.spec.kind==="check"&&(p.status!=="observed"||r.result.success),"Missing, mismatched, reused or failed knowledge roll");
          ctx.used.add(v.rollId);break;}
        case "inference":
          exact(v,"reason,premises");need(p.status!=="observed"&&Array.isArray(v.premises)&&v.premises.length&&v.premises.every(key=>known(beliefs[key])),"Inference lacks known premises or improperly confirms fact");break;
        case "memory":
          exact(v,"reason");need(known(old)&&old.text===p.text&&old.status===p.status,"Memory cannot create or upgrade knowledge");break;
        case "correction":
          exact(v,"reason");need(old&&p.status!=="observed","Correction needs prior belief; new confirmation requires evidence");break;
        case "rumor":
          exact(v,"reason,eventId");sourceEvent();need(p.status!=="observed","Rumor cannot establish fact");break;
        default:throw Error("Unknown acquisition channel");
      }
      beliefs[p.claimId]={text:p.text,status:p.status,basis:v.reason,channel:p.channel,revision:(old?.revision??0)+1,sourceIds:[...(old?.sourceIds??[]),e.id]};break;}
    default:throw Error("Unknown knowledge operation");
  }
  return s;
}
module.exports={apply,validateUse};
