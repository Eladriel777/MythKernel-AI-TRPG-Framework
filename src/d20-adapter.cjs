"use strict";
const d=require("./d20-reference.cjs");
const {need,clone,canonical,isObject}=require("./integrity.cjs");
const int=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
const text=x=>typeof x==="string"&&x.trim().length>0;
const id=x=>text(x)&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype"].includes(x);
const own=(o,k)=>Object.hasOwn(o,k);
function exact(o,keys){need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected rule fields: "+keys);}
function actor(s,actorId){need(id(actorId)&&own(s.actors,actorId)&&s.actors[actorId].d20,"No registered rules profile");return s.actors[actorId];}
function health(a){return {...clone(a.d20.health),hp:a.resources.hp.current,maxHp:a.resources.hp.max};}
function writeHealth(a,h){a.resources.hp.current=h.hp;const {hp,maxHp,...profile}=h;a.d20.health=profile;}
function touch(a,e){if(!a.sourceIds.includes(e.id))a.sourceIds.push(e.id);}
function clock(s,seconds){need(int(seconds,1)&&int(s.clock+seconds),"Invalid clock advance");s.clock+=seconds;for(const [key,e] of Object.entries(s.effects))if(e.expiresAt!==null&&e.expiresAt<=s.clock)delete s.effects[key];}
function markDeath(s){if(!s.encounter)return;const a=actor(s,s.encounter.active);s.encounter.deathDue=health(a).death?.status==="dying";}
function requireNoConcentration(s){need(!Object.values(s.actors).some(a=>a.d20?.concentrationDue),"Resolve outstanding concentration checks");}
function activeTurn(s){need(s.encounter,"No encounter");return s.encounter.id+":"+s.encounter.round+":"+s.encounter.active;}
function roll(ctx,rollId,validate){
  need(id(rollId)&&ctx&&!ctx.used.has(rollId),"Missing or reused issued roll");
  const row=ctx.rolls.find(r=>r.spec.id===rollId);need(row&&validate(row),"Roll parameters or outcome do not match rule operation");ctx.used.add(rollId);return row;
}
function requireReference(ctx,ref){need(ctx&&isObject(ref)&&ctx.sources.some(x=>canonical(x)===canonical(ref)),"Rules operation needs a declared source reference");}
function validateProfile(a,p){
  exact(p,"health,traits,speeds,grants,restPolicies,concentrationModifier");
  need(own(a.resources,"hp"),"HP must be a canonical resource");
  exact(p.health,"tempHp,zeroPolicy,death,concentrating");
  need(typeof p.health.concentrating==="boolean"&&!p.health.concentrating,"Initial profile cannot assert unsupported concentration");
  d.validateHealth({...p.health,hp:a.resources.hp.current,maxHp:a.resources.hp.max});
  exact(p.traits,"resistance,immunity,vulnerability");
  for(const list of Object.values(p.traits))need(Array.isArray(list)&&new Set(list).size===list.length&&list.every(text),"Invalid traits");
  need(isObject(p.speeds)&&Object.keys(p.speeds).length&&Object.entries(p.speeds).every(([k,v])=>id(k)&&int(v)),"Invalid speeds");
  need(Array.isArray(p.grants)&&new Set(p.grants.map(g=>g.name)).size===p.grants.length,"Duplicate grants");
  for(const g of p.grants){exact(g,"name,level,freePayments,casting");need(text(g.name)&&int(g.level)&&g.level<=9&&["action","bonus","reaction","long"].includes(g.casting)&&Array.isArray(g.freePayments)&&new Set(g.freePayments).size===g.freePayments.length&&g.freePayments.every(x=>id(x)&&own(a.resources,x)&&x!=="hp"&&!/^slot:/.test(x)),"Invalid spell grant");}
  need(isObject(p.restPolicies)&&Object.keys(p.restPolicies).every(k=>own(a.resources,k)&&k!=="hp"),"Rest policies must reference resources other than HP");
  d.restResources(Object.fromEntries(Object.entries(a.resources).filter(([key])=>key!=="hp")),p.restPolicies,"short");
  need(Number.isSafeInteger(p.concentrationModifier),"Invalid concentration modifier");
}
function protectedResource(a,key){return !!a.d20&&(key==="hp"||/^slot:[1-9]$/.test(key)||a.d20.grants.some(g=>g.freePayments.includes(key))||a.sheet?.hitDice.some(d=>d.resource===key)||a.d20.extraActionResource===key);}
const ext=require("./d20-extended.cjs");
function apply(s,event,ctx){
  const p=event.payload,e=event;
  need(e.audience.length===0,"Rule profiles and mechanics are GM-only; publish observations separately");
  requireReference(ctx,p.reference);
  const op={...p};delete op.reference;
  if(ext.types.has(e.type))return ext.apply(s,e,op,ctx,{actor,health,writeHealth,touch,roll,markDeath});
  switch(e.type){
    case "d20.profile":{
      exact(op,"actorId,profile");need(id(op.actorId)&&own(s.actors,op.actorId),"Unknown actor");
      const a=s.actors[op.actorId];need(!a.d20,"Profile already registered");validateProfile(a,op.profile);
      a.d20={...clone(op.profile),concentrationDue:null,rest:null,lastLongRest:null};touch(a,e);break;}
    case "d20.health":{
      exact(op,"actorId,operation");const a=actor(s,op.actorId),h=op.operation;
      need(!a.d20.concentrationDue,"Resolve previous concentration check first");
      if(h.kind==="damage"){exact(h,"kind,parts,criticalAtZero");need(typeof h.criticalAtZero==="boolean","Invalid critical marker");}
      else if(h.kind==="heal")exact(h,"kind,amount");
      else if(h.kind==="temp")exact(h,"kind,amount,choice");else throw Error("Unknown health operation");
      const result=d.healthTransition(health(a),h.kind==="damage"?{kind:"damage",amount:d.typedDamage(a.d20.traits,h.parts).total,criticalAtZero:h.criticalAtZero}:h);
      writeHealth(a,result.profile);a.d20.concentrationDue=result.concentrationDC;
      if(s.encounter?.active===op.actorId&&result.profile.death?.status!=="dying")s.encounter.deathDue=false;
      touch(a,e);break;}
    case "d20.concentration":{
      exact(op,"actorId,active");const a=actor(s,op.actorId);need(typeof op.active==="boolean"&&(!op.active||health(a).hp>0)&&!a.d20.concentrationDue,"Invalid concentration change");
      a.d20.health.concentrating=op.active;touch(a,e);break;}
    case "d20.concentration-save":{
      exact(op,"actorId,rollId");const a=actor(s,op.actorId),dc=a.d20.concentrationDue;need(dc!==null,"No concentration check due");
      const r=roll(ctx,op.rollId,x=>x.spec.kind==="save"&&x.spec.target===dc&&x.spec.modifier===a.d20.concentrationModifier);
      if(!r.result.success)a.d20.health.concentrating=false;a.d20.concentrationDue=null;touch(a,e);break;}
    case "d20.death-save":{
      exact(op,"actorId,rollId");const a=actor(s,op.actorId);
      need(s.encounter?.active===op.actorId&&s.encounter.deathDue,"No start-of-turn death save due");
      const r=roll(ctx,op.rollId,x=>x.spec.kind==="save"&&x.spec.target===10&&x.spec.modifier===0&&x.spec.mode==="normal");
      writeHealth(a,d.deathSave(health(a),r.result.face,activeTurn(s)));s.encounter.deathDue=false;touch(a,e);break;}
    case "d20.encounter-start":{
      exact(op,"participants");need(!s.encounter&&Array.isArray(op.participants),"Encounter already active or participants absent");requireNoConcentration(s);
      const rows=op.participants.map(x=>{exact(x,"id,initiative");const a=actor(s,x.id);need(health(a).death?.status!=="dead","Actor cannot join encounter");return {...x,speeds:a.d20.speeds};});
      s.encounter={...d.beginEncounter(rows),id:e.id,deathDue:false};markDeath(s);break;}
    case "d20.combat":{
      exact(op,"operation");need(s.encounter,"No encounter");const q=require("./world.cjs").prepareCombatMove(s,op.operation,e);requireNoConcentration(s);
      if(q.kind==="advance"){
        exact(q,"kind");need(!s.encounter.deathDue,"Death save due");const active=s.encounter.participants.findIndex(x=>x.id===s.encounter.active),next=s.encounter.participants[(active+1)%s.encounter.participants.length];
        const r=d.combatTransition(s.encounter,{kind:"advance",nextSpeeds:actor(s,next.id).d20.speeds});s.encounter=r.encounter;if(r.seconds)clock(s,r.seconds);markDeath(s);
      }else{
        exact(q,q.kind==="move"?"kind,actorId,mode,cost":q.kind==="dash"?"kind,actorId,resource,mode":"kind,actorId,resource");
        need(health(actor(s,q.actorId)).hp>0,"Zero-HP actor cannot spend ordinary actions");s.encounter=d.combatTransition(s.encounter,q).encounter;
      }break;}
    case "d20.encounter-end":
      exact(op,"reason");need(text(op.reason)&&s.encounter&&!s.encounter.deathDue,"Cannot end encounter");requireNoConcentration(s);delete s.encounter;break;
    case "d20.cast":{
      exact(op,"actorId,name,payment");const a=actor(s,op.actorId),grant=a.d20.grants.find(g=>g.name===op.name);
      need(grant&&health(a).hp>0&&!a.d20.rest&&!a.d20.concentrationDue,"Unverified or unavailable cast");
      const inBattle=!!s.encounter;
      if(inBattle)need(grant.casting!=="long","Long casting requires separate adjudication");
      const result=d.spellPayment({grants:a.d20.grants,resources:a.resources,slotSpentThisTurn:inBattle&&s.encounter.slotSpent.includes(op.actorId)},{name:op.name,level:grant.level,payment:op.payment});
      need(result.status==="READY_RESOURCE_ONLY","Spell payment blocked: "+result.reason);
      if(inBattle)s.encounter=d.combatTransition(s.encounter,{kind:"spend",actorId:op.actorId,resource:grant.casting,spendsSpellSlot:/^slot:[1-9]$/.test(op.payment)}).encounter;
      if(result.resource)a.resources[result.resource.key].current=result.resource.after;touch(a,e);break;}
    case "d20.rest-start":{
      exact(op,"actorId,kind");const a=actor(s,op.actorId);need(["short","long"].includes(op.kind)&&!s.encounter&&!a.d20.rest&&health(a).hp>0&&!a.d20.concentrationDue,"Cannot start rest");
      if(op.kind==="long")need(a.d20.lastLongRest===null||s.clock-a.d20.lastLongRest>=57600,"Long-rest interval not met");
      a.d20.rest={kind:op.kind,start:s.clock};touch(a,e);break;}
    case "d20.rest-interrupt":{
      exact(op,"actorId,reason");const a=actor(s,op.actorId);need(a.d20.rest&&text(op.reason),"No rest or missing reason");a.d20.rest=null;touch(a,e);break;}
    case "d20.rest-finish":{
      exact(op,Object.hasOwn(op,"sleepSeconds")?"actorId,eligibility,sleepSeconds,lightSeconds":"actorId,eligibility");const a=actor(s,op.actorId),rest=a.d20.rest;need(rest&&!s.encounter&&health(a).hp>0&&text(op.eligibility)&&rest.segmentStart!==null&&!(rest.shortDue)&&ext.restElapsed(rest,s.clock)>=(rest.kind==="short"?3600:28800+3600*(rest.interruptions??0)),"Rest incomplete or ineligible");
      if(Object.hasOwn(op,"sleepSeconds"))need(rest.kind==="long"&&int(op.sleepSeconds,21600)&&int(op.lightSeconds)&&op.lightSeconds<=7200&&op.sleepSeconds+op.lightSeconds===ext.restElapsed(rest,s.clock),"Invalid sleep/light activity evidence");
      const {hp,...resources}=a.resources,result=d.restResources(resources,a.d20.restPolicies,rest.kind);
      a.resources={...result.resources,hp};
      if(rest.kind==="long"){a.resources.hp.current=hp.max;a.d20.health.tempHp=0;a.d20.lastLongRest=s.clock;a.d20.health.concentrating=false;}
      a.d20.rest=null;touch(a,e);break;}
    default:throw Error("Unknown typed rules operation "+e.type);
  }
  return s;
}
module.exports={apply,protectedResource,health};
