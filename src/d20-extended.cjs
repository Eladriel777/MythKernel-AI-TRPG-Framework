"use strict";
const {need,clone,canonical,isObject}=require("./integrity.cjs"),d=require("./d20-reference.cjs");
const txt=x=>typeof x==="string"&&x.trim().length>0;
const int=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
const own=(o,k)=>Object.hasOwn(o,k);
const id=x=>txt(x)&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype"].includes(x);
const exact=(o,keys)=>need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected extended rule fields: "+keys);
const types=new Set(["d20.stabilize","d20.stable-timer","d20.stable-recover","d20.hit-dice","d20.rest-pause","d20.rest-resume","d20.rest-short-benefit","d20.extra-action-profile","d20.extra-action","d20.form-profile","d20.form-change","d20.encounter-join","d20.encounter-leave","d20.link-effect"]);
function restElapsed(r,now){return (r.elapsed??0)+(r.segmentStart===null?0:now-(r.segmentStart??r.start));}
function pause(a,now){const r=a.d20.rest;if(!r||r.segmentStart===null)return;if(r.kind==="short"){a.d20.rest=null;return;}const segment=now-(r.segmentStart??r.start);a.d20.rest={...r,elapsed:(r.elapsed??0)+segment,segmentStart:null,interruptions:(r.interruptions??0)+1,shortDue:segment>=3600&&a.resources.hp.current>0};}
function stable(s,a){return a.resources.hp.current===0&&a.d20.health.death?.status==="stable";}
function apply(s,e,p,ctx,h){
  const {actor,health,writeHealth,touch,roll}=h;
  const a=p.actorId?actor(s,p.actorId):null;
  const bound=(r,actorId,purpose)=>r.spec.actorId===actorId&&r.spec.purpose===purpose;
  switch(e.type){
    case "d20.stabilize":{
      exact(p,"actorId,helperId,rollId");const helper=actor(s,p.helperId);
      need(a!==helper&&health(a).death?.status==="dying"&&health(helper).hp>0,"Stabilization needs a conscious helper and dying target");
      const r=roll(ctx,p.rollId,x=>bound(x,p.helperId,"medicine")&&x.spec.kind==="check"&&x.spec.target===10);
      if(s.encounter)s.encounter=d.combatTransition(s.encounter,{kind:"spend",actorId:p.helperId,resource:"action"}).encounter;
      if(r.result.success){a.d20.health.death={status:"stable",successes:0,failures:0,lastTurn:null};if(s.encounter?.active===p.actorId)s.encounter.deathDue=false;}
      touch(a,e);break;}
    case "d20.stable-timer":{
      exact(p,"actorId,rollId");need(stable(s,a)&&!own(a.d20,"stableRecoverAt"),"Stable recovery timer already set or actor not stable");
      const r=roll(ctx,p.rollId,x=>x.spec.kind==="extra"&&x.spec.count===1&&x.spec.sides===4&&x.spec.modifier===0&&x.spec.purpose==="stable-recovery:"+p.actorId);
      need(int(s.clock+r.result.total*3600),"Recovery time overflow");a.d20.stableRecoverAt=s.clock+r.result.total*3600;touch(a,e);break;}
    case "d20.stable-recover":
      exact(p,"actorId");need(stable(s,a)&&int(a.d20.stableRecoverAt)&&s.clock>=a.d20.stableRecoverAt,"Stable recovery not due");
      a.resources.hp.current=1;a.d20.health.death=null;delete a.d20.stableRecoverAt;touch(a,e);break;
    case "d20.hit-dice":{
      exact(p,"actorId,rolls");const r=a.d20.rest,con=a.sheet?.abilities.CON;
      need(r&&health(a).hp>0&&!s.encounter&&int(con,1)&&Array.isArray(p.rolls)&&p.rolls.length&&(r.kind==="short"&&restElapsed(r,s.clock)>=3600||r.kind==="long"&&r.segmentStart===null&&r.shortDue),"Hit dice require eligible short rest");
      const modifier=Math.floor((con-10)/2);
      for(const q of p.rolls){exact(q,"resource,rollId");const die=a.sheet.hitDice.find(x=>x.resource===q.resource);need(die&&a.resources[q.resource].current>0,"No hit die remaining");
        const x=roll(ctx,q.rollId,z=>z.spec.kind==="extra"&&z.spec.count===1&&z.spec.sides===die.sides&&z.spec.modifier===modifier&&z.spec.purpose==="hit-die:"+p.actorId);
        a.resources[q.resource].current--;a.resources.hp.current=Math.min(a.resources.hp.max,a.resources.hp.current+Math.max(1,x.result.total));}
      touch(a,e);break;}
    case "d20.rest-pause":
      exact(p,"actorId,reason");need(a.d20.rest&&a.d20.rest.segmentStart!==null&&txt(p.reason),"Rest is not active");pause(a,s.clock);touch(a,e);break;
    case "d20.rest-resume":{
      exact(p,"actorId,reason");const r=a.d20.rest;
      need(r?.kind==="long"&&r.segmentStart===null&&!r.shortDue&&health(a).hp>0&&!s.encounter&&txt(p.reason),"Long rest cannot resume");r.segmentStart=s.clock;touch(a,e);break;}
    case "d20.rest-short-benefit":{
      exact(p,"actorId,reason");const r=a.d20.rest;
      need(r?.kind==="long"&&r.segmentStart===null&&r.shortDue&&health(a).hp>0&&!s.encounter&&txt(p.reason),"No interrupted-rest benefit due");
      const {hp,...resources}=a.resources;a.resources={...d.restResources(resources,a.d20.restPolicies,"short").resources,hp};r.shortDue=false;touch(a,e);break;}
    case "d20.extra-action-profile":
      exact(p,"actorId,resource");need(!a.d20.extraActionResource&&id(p.resource)&&own(a.resources,p.resource)&&p.resource!=="hp"&&!/^slot:/.test(p.resource)&&!a.d20.grants.some(g=>g.freePayments.includes(p.resource))&&!a.sheet?.hitDice.some(x=>x.resource===p.resource),"Invalid extra-action resource");a.d20.extraActionResource=p.resource;touch(a,e);break;
    case "d20.extra-action":{
      exact(p,"actorId,action,mode");const resource=a.d20.extraActionResource,active=s.encounter?.participants.find(x=>x.id===p.actorId);
      need(resource&&a.resources[resource].current>0&&health(a).hp>0&&s.encounter.active===p.actorId&&active&&["attack","dash","disengage","dodge","help","hide","influence","search","study","utilize","ready-nonmagic","custom-nonmagic"].includes(p.action),"Extra action unavailable or magic action prohibited");
      if(p.action==="dash"){need(own(active.speeds,p.mode)&&active.speeds[p.mode]>0&&int(active.dash+active.speeds[p.mode]),"Invalid dash");active.dash+=active.speeds[p.mode];}
      else need(p.mode===null,"Mode only for dash");a.resources[resource].current--;d.validateEncounter(s.encounter);touch(a,e);break;}
    case "d20.form-profile":{
      exact(p,"actorId,current,forms");need(!a.d20.forms&&isObject(p.forms)&&Object.keys(p.forms).length>=2&&Object.entries(p.forms).every(([k,v])=>id(k)&&isObject(v)&&Object.keys(v).length&&Object.entries(v).every(([m,n])=>id(m)&&int(n)))&&own(p.forms,p.current)&&canonical(p.forms[p.current])===canonical(a.d20.speeds),"Invalid form profile");
      a.d20.forms=clone(p.forms);a.d20.form=p.current;touch(a,e);break;}
    case "d20.form-change":
      exact(p,"actorId,target");need(!s.encounter&&health(a).hp>0&&a.d20.forms&&own(a.d20.forms,p.target)&&p.target!==a.d20.form&&canonical(a.d20.speeds)===canonical(a.d20.forms[a.d20.form]),"Form transition not supported in current situation");a.d20.form=p.target;a.d20.speeds=clone(a.d20.forms[p.target]);touch(a,e);break;
    case "d20.encounter-join":{
      exact(p,"actorId,initiative,position");const b=s.encounter;
      need(b&&health(a).death?.status!=="dead"&&!b.participants.some(x=>x.id===p.actorId)&&!(b.retired??[]).includes(p.actorId)&&Number.isSafeInteger(p.initiative)&&int(p.position)&&p.position<=b.participants.length&&(!s.scene||own(s.scene.positions,p.actorId)),"Invalid encounter entry");
      b.participants.splice(p.position,0,{id:p.actorId,initiative:p.initiative,speeds:clone(a.d20.speeds),spent:0,dash:0,action:0,bonus:0,reaction:1});d.validateEncounter(b);touch(a,e);break;}
    case "d20.encounter-leave":{
      exact(p,"actorId,reason");const b=s.encounter;need(b&&b.active!==p.actorId&&b.participants.length>2&&b.participants.some(x=>x.id===p.actorId)&&txt(p.reason),"Invalid encounter exit");
      b.participants=b.participants.filter(x=>x.id!==p.actorId);b.slotSpent=b.slotSpent.filter(x=>x!==p.actorId);b.retired=[...(b.retired??[]),p.actorId];d.validateEncounter(b);touch(a,e);break;}
    case "d20.link-effect":{
      exact(p,"actorId,effectId");const fx=s.effects[p.effectId];need(fx&&a.d20.health.concentrating&&!a.d20.concentrationDue&&!a.d20.concentrationEffect&&fx.audience.length===0&&fx.expiresAt!==null&&ctx.history.slice(ctx.startIndex).some(x=>x.type==="effect.start"&&x.payload.id===p.effectId),"Link requires a newly recorded private timed effect and active concentration");
      need(!Object.values(s.actors).some(x=>x.d20?.concentrationEffect===p.effectId),"Effect already linked");a.d20.concentrationEffect=p.effectId;touch(a,e);break;}
    default:throw Error("Unknown extended rule");
  }
  return s;
}
// Derive interruptions and cleanup from actual state differences, including
// clock advances through combat/world operations. No model-authored patch.
function afterEvent(before,after,e){
  for(const [id,a] of Object.entries(after.actors)){
    if(!a.d20)continue;const old=before.actors[id];
    if(!old?.d20)continue;
    const h=a.d20.health,prior=old.d20;
    if(!stable(after,a)&&own(a.d20,"stableRecoverAt"))delete a.d20.stableRecoverAt;
    if(a.d20.concentrationEffect){
      const fx=a.d20.concentrationEffect;
      if(!h.concentrating||!own(after.effects,fx)){delete after.effects[fx];delete a.d20.concentrationEffect;h.concentrating=false;a.d20.concentrationDue=null;}
    }
    const enters=!before.encounter?.participants.some(p=>p.id===id)&&after.encounter?.participants.some(p=>p.id===id);
    const damage=e.type==="d20.health"&&e.payload.actorId===id&&e.payload.operation.kind==="damage"&&d.typedDamage(prior.traits,e.payload.operation.parts).total>0;
    if(enters||damage||a.resources.hp.current===0&&old.resources.hp.current>0){pause(a,after.clock);if(!a.sourceIds.includes(e.id))a.sourceIds.push(e.id);}
    if(canonical(a.d20)!==canonical(prior)&&!a.sourceIds.includes(e.id))a.sourceIds.push(e.id);
  }
  if(after.clock>before.clock){
    for(const a of Object.values(before.actors)){const at=a.d20?.stableRecoverAt;if(at!==undefined)need(before.clock<at&&after.clock<=at||e.type==="d20.combat"&&e.payload.operation.kind==="advance"&&before.clock<at,"Resolve stable recovery before crossing its time boundary");}
  }
}
module.exports={types,apply,afterEvent,restElapsed};
