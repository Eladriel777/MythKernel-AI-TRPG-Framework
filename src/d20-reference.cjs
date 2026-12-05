"use strict";
const {need,clone,canonical}=require("./integrity.cjs");
const {boundedResource}=require("./rules.cjs");
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const nonneg=x=>Number.isSafeInteger(x)&&x>=0;
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length&&x.every(nonempty);
const id=x=>nonempty(x)&&!["__proto__","constructor","prototype"].includes(x);
const totalSafe=a=>{const n=a.reduce((s,x)=>s+x,0);need(nonneg(n),"Arithmetic overflow");return n;};
// Profile-based arithmetic only. Source authority and situational exceptions
// belong to the chosen rules adapter and human/model adjudication.
function typedDamage(traits,parts){
  for(const key of ["resistance","immunity","vulnerability"])need(unique(traits[key]??[]),"Invalid damage traits");
  need(Array.isArray(parts)&&parts.length&&unique(parts.map(p=>p.type)),"Duplicate or missing damage types");
  const rows=parts.map(p=>{
    need(nonneg(p.amount),"Invalid damage amount");const immune=(traits.immunity||[]).includes(p.type),resist=(traits.resistance||[]).includes(p.type),vulnerable=(traits.vulnerability||[]).includes(p.type);
    const after=immune?0:(resist?Math.floor(p.amount/2):p.amount)*(vulnerable?2:1);need(nonneg(after),"Damage overflow");
    return {type:p.type,before:p.amount,immune,resist,vulnerable,after};
  });
  return {rows,total:totalSafe(rows.map(r=>r.after)),scope:"recorded unconditional traits only"};
}
function validateHealth(a){
  need(a&&nonneg(a.hp)&&nonneg(a.maxHp)&&a.maxHp>0&&a.hp<=a.maxHp&&nonneg(a.tempHp)&&["character","immediate"].includes(a.zeroPolicy),"Invalid health profile");
  const d=a.death??null;
  if(a.hp>0)need(d===null,"Positive HP cannot have a death state");
  else need(d&&["dying","stable","dead"].includes(d.status)&&nonneg(d.successes)&&d.successes<=2&&nonneg(d.failures)&&d.failures<=2&&(d.status==="dying"||d.successes===0&&d.failures===0)&&(d.lastTurn===null||nonempty(d.lastTurn)),"Zero HP requires valid death state");
  return a;
}
const death=(status,successes=0,failures=0,lastTurn=null)=>({status,successes,failures,lastTurn});
function healthTransition(profile,op){
  const a=clone(validateHealth(profile));need(op&&["damage","heal","temp"].includes(op.kind)&&nonneg(op.amount),"Invalid health operation");
  if(a.death?.status==="dead"){need(op.kind==="damage","Ordinary healing or temporary HP cannot revive dead actors");return {profile:a,concentrationDC:null};}
  const originalHp=a.hp,originalTemp=a.tempHp,d=a.death;
  if(op.kind==="damage"){
    const used=Math.min(a.tempHp,op.amount);a.tempHp-=used;a.hp=Math.max(0,a.hp-(op.amount-used));
    if(a.hp===0){
      if(originalHp>0){const excess=Math.max(0,op.amount-originalTemp-originalHp);a.death=death(excess>=a.maxHp||a.zeroPolicy==="immediate"?"dead":"dying");}
      else if(op.amount>0){
        const failures=(d.status==="stable"?0:d.failures)+(op.criticalAtZero===true?2:1);
        a.death=op.amount>=a.maxHp||failures>=3?death("dead"):death("dying",d.status==="stable"?0:d.successes,failures,d.lastTurn);
      }
    }
  }else if(op.kind==="heal"){a.hp=op.amount>=a.maxHp-a.hp?a.maxHp:a.hp+op.amount;if(a.hp>0)a.death=null;}
  else{need(["keep","replace"].includes(op.choice),"Explicit temporary HP choice required");if(op.choice==="replace")a.tempHp=op.amount;}
  const concentrationDC=op.kind==="damage"&&op.amount>0&&a.concentrating&&a.hp>0?Math.min(30,Math.max(10,Math.floor(op.amount/2))):null;
  if(a.hp===0)a.concentrating=false;
  validateHealth(a);return {profile:a,concentrationDC};
}
function deathSave(profile,face,turnKey){
  const a=clone(validateHealth(profile));need(a.hp===0&&a.death.status==="dying"&&Number.isInteger(face)&&face>=1&&face<=20&&nonempty(turnKey)&&turnKey!==a.death.lastTurn,"Invalid or repeated death save");
  if(face===20){a.hp=1;a.death=null;return a;}
  const d=a.death;let successes=d.successes,failures=d.failures;
  if(face===1)failures+=2;else if(face>=10)successes++;else failures++;
  a.death=failures>=3?death("dead",0,0,turnKey):successes>=3?death("stable",0,0,turnKey):death("dying",successes,failures,turnKey);return a;
}
function restResources(resources,policies,kind){
  need(["short","long"].includes(kind),"Invalid rest kind");
  const updated=clone(resources),unknown=[];
  for(const [key,r] of Object.entries(updated)){
    boundedResource(r.current,r.max,0);const policy=Object.hasOwn(policies,key)?policies[key]:"unknown";
    need(["short-all","long-all","short-long-all","short-one-long-all","unchanged","unknown"].includes(policy),"Unrecognized recovery policy");
    if(policy==="unknown"){unknown.push(key);continue;}
    if(kind==="long"&&["long-all","short-long-all","short-one-long-all"].includes(policy)||kind==="short"&&["short-all","short-long-all"].includes(policy))r.current=r.max;
    else if(kind==="short"&&policy==="short-one-long-all"&&r.current<r.max)r.current++;
  }
  return {resources:updated,unknown,scope:"recovery arithmetic only; eligibility, interruption and duration require adjudication"};
}
function spellPayment(profile,request){
  const {name,level,payment}=request;need(nonempty(name)&&Number.isInteger(level)&&level>=0&&level<=9&&nonempty(payment),"Invalid spell payment");
  const grant=profile.grants?.find(g=>g.name===name&&g.level===level);
  const result=(status,reason)=>({status,reason,resource:null});
  if(!grant)return result("NEEDS_REVIEW","unverified-spell-grant");
  if(level===0)return payment==="cantrip"?result("READY_RESOURCE_ONLY","no-slot-payment"):result("BLOCK_PAYMENT","cantrip-payment");
  if(payment==="cantrip")return result("BLOCK_PAYMENT","leveled-spell-needs-payment");
  const match=/^slot:([1-9])$/.exec(payment),slot=match?Number(match[1]):null;
  if(slot!==null&&slot<level)return result("BLOCK_PAYMENT","slot-level-too-low");
  if(slot!==null&&profile.slotSpentThisTurn===true)return result("BLOCK_PAYMENT","one-slot-per-turn");
  if(slot===null&&!(grant.freePayments||[]).includes(payment))return result("NEEDS_REVIEW","unverified-payment-source");
  const r=Object.hasOwn(profile.resources||{},payment)?profile.resources[payment]:null;
  if(!r||!nonneg(r.current)||!nonneg(r.max)||r.current>r.max)return result("NEEDS_REVIEW","unrecorded-resource");
  if(!r.current)return result("BLOCK_PAYMENT","resource-exhausted");
  return {status:"READY_RESOURCE_ONLY",reason:"recorded-resource-available",resource:{key:payment,before:r.current,after:r.current-1,max:r.max}};
}
function speedMap(s){
  need(s&&Object.keys(s).length&&Object.entries(s).every(([k,v])=>id(k)&&nonneg(v)),"Invalid movement speeds");return clone(s);
}
function beginEncounter(participants){
  need(Array.isArray(participants)&&participants.length>=2&&participants.length<=100&&unique(participants.map(a=>a.id))&&participants.every(a=>id(a.id)&&Number.isSafeInteger(a.initiative)),"Invalid encounter");
  const rows=participants.map(a=>({id:a.id,initiative:a.initiative,speeds:speedMap(a.speeds),spent:0,dash:0,action:0,bonus:0,reaction:1})).sort((a,b)=>b.initiative-a.initiative);
  rows[0].action=rows[0].bonus=1;
  return {round:1,active:rows[0].id,participants:rows,slotSpent:[]};
}
function validateEncounter(b){
  need(b&&nonneg(b.round)&&b.round>0&&Array.isArray(b.participants)&&b.participants.length>=2&&unique(b.participants.map(p=>p.id))&&b.participants.some(p=>p.id===b.active)&&unique(b.slotSpent)&&b.slotSpent.every(id=>b.participants.some(p=>p.id===id)),"Invalid encounter");
  for(const [i,p] of b.participants.entries()){
    speedMap(p.speeds);need(Number.isSafeInteger(p.initiative)&&(i===0||b.participants[i-1].initiative>=p.initiative)&&nonneg(p.spent)&&nonneg(p.dash)&&p.spent<=Math.max(...Object.values(p.speeds))+p.dash&&["action","bonus","reaction"].every(k=>[0,1].includes(p[k])),"Invalid participant");
    if(p.id!==b.active)need(p.action===0&&p.bonus===0&&p.spent===0&&p.dash===0,"Inactive participant has turn resources");
  }
  return b;
}
function combatTransition(encounter,op){
  const b=clone(validateEncounter(encounter)),active=b.participants.find(p=>p.id===b.active);
  let seconds=0;
  if(op.kind==="advance"){
    const n=b.participants.indexOf(active),next=b.participants[(n+1)%b.participants.length];
    active.action=active.bonus=active.spent=active.dash=0;
    if(n===b.participants.length-1){need(Number.isSafeInteger(b.round+1),"Round overflow");b.round++;seconds=6;}
    if(op.nextSpeeds!==undefined)next.speeds=speedMap(op.nextSpeeds);
    b.active=next.id;next.action=next.bonus=next.reaction=1;next.spent=next.dash=0;b.slotSpent=[];
  }else{
    const p=b.participants.find(x=>x.id===op.actorId);need(p,"Unknown participant");
    if(op.kind==="move"){
      need(p===active&&Object.hasOwn(p.speeds,op.mode)&&p.speeds[op.mode]>0&&nonneg(op.cost)&&op.cost>0&&Number.isSafeInteger(p.spent+op.cost)&&p.spent+op.cost<=p.speeds[op.mode]+p.dash,"Movement budget exceeded");p.spent+=op.cost;
    }else{
      need(["spend","dash"].includes(op.kind)&&["action","bonus","reaction"].includes(op.resource)&&p[op.resource]===1&&(op.resource==="reaction"||p===active),"Action economy violation");
      if(op.kind==="dash"){need(p===active&&op.resource!=="reaction"&&Object.hasOwn(p.speeds,op.mode)&&p.speeds[op.mode]>0&&Number.isSafeInteger(p.dash+p.speeds[op.mode]),"Invalid dash");p.dash+=p.speeds[op.mode];}
      if(op.spendsSpellSlot===true){need(op.kind==="spend"&&!b.slotSpent.includes(p.id),"Repeated slot payment in same turn");b.slotSpent.push(p.id);}
      p[op.resource]=0;
    }
  }
  validateEncounter(b);return {encounter:b,seconds,scope:"budget arithmetic; geometry, permissions, reactions and rules exceptions require adjudication"};
}
module.exports={typedDamage,validateHealth,healthTransition,deathSave,restResources,spellPayment,beginEncounter,validateEncounter,combatTransition};
