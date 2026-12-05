"use strict";
const {need,clone,canonical,isObject}=require("./integrity.cjs");
const own=(o,k)=>Object.hasOwn(o,k);
const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype","public","gm"].includes(x);
const txt=x=>typeof x==="string"&&x.trim().length>0;
const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length;
const exact=(o,keys)=>need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected entity fields: "+keys);
const abilities=["STR","DEX","CON","INT","WIS","CHA"];
const mod=x=>Math.floor((x-10)/2);
function actor(s,key){need(id(key)&&own(s.actors,key),"Unknown actor");return s.actors[key];}
function source(ctx,ref){need(ctx&&ctx.sources.some(x=>canonical(x)===canonical(ref)),"Missing entity source");}
function touch(a,e){if(!a.sourceIds.includes(e.id))a.sourceIds.push(e.id);}
function item(s,key){need(id(key)&&own(s.inventory??{},key),"Unknown item");return s.inventory[key];}
function profile(a,p){
  exact(p,"level,classes,abilities,proficiencyBonus,skillRanks,saveRanks,armorClass,hitDice");
  need(p.level===null||int(p.level,1,20),"Invalid recorded level");
  need(Array.isArray(p.classes)&&p.classes.every(c=>isObject(c)&&txt(c.name)&&int(c.level,1,20))&&(p.level===null?p.classes.length===0:p.classes.reduce((n,c)=>n+c.level,0)===p.level),"Class/level mismatch");
  need(isObject(p.abilities)&&Object.entries(p.abilities).every(([k,v])=>abilities.includes(k)&&int(v,1,30)),"Invalid ability scores");
  need(p.proficiencyBonus===null||int(p.proficiencyBonus,0,20),"Invalid proficiency bonus");
  need(isObject(p.skillRanks)&&Object.entries(p.skillRanks).every(([k,v])=>id(k)&&isObject(v)&&abilities.includes(v.ability)&&[0,1,2].includes(v.rank)),"Invalid skill profile");
  need(isObject(p.saveRanks)&&Object.entries(p.saveRanks).every(([k,v])=>abilities.includes(k)&&[0,1,2].includes(v)),"Invalid save proficiency");
  need(p.armorClass===null||int(p.armorClass,1,100),"Invalid recorded armor class");
  need(Array.isArray(p.hitDice)&&unique(p.hitDice.map(d=>d.resource))&&p.hitDice.every(d=>id(d.resource)&&own(a.resources,d.resource)&&d.resource!=="hp"&&int(d.sides,2,1000)),"Invalid hit dice");
}
function apply(s,e,ctx){
  const p=e.payload;need(e.audience.length===0,"Entity state is GM-only; explicit disclosure is separate");
  source(ctx,p.reference);const q={...p};delete q.reference;
  switch(e.type){
    case "entity.profile":{
      exact(q,"actorId,profile");const a=actor(s,q.actorId);need(!a.sheet,"Character profile already registered");profile(a,q.profile);a.sheet=clone(q.profile);touch(a,e);break;}
    case "entity.profile-revise":{
      exact(q,"actorId,profile,reason");const a=actor(s,q.actorId);need(a.sheet&&txt(q.reason),"Profile revision requires actual prior profile and reason");profile(a,q.profile);a.sheet=clone(q.profile);touch(a,e);break;}
    case "entity.item-add":{
      exact(q,"id,ownerId,name,quantity,unitWeight,description");const a=actor(s,q.ownerId);
      need(id(q.id)&&!own(s.inventory??{},q.id)&&txt(q.name)&&int(q.quantity,1)&&typeof q.description==="string"&&(q.unitWeight===null||typeof q.unitWeight==="number"&&Number.isFinite(q.unitWeight)&&q.unitWeight>=0),"Invalid item");
      s.inventory??={};s.inventory[q.id]={...clone(q),equipped:false,sourceIds:[e.id]};touch(a,e);break;}
    case "entity.item-quantity":{
      exact(q,"id,delta,reason");const r=item(s,q.id);need(Number.isSafeInteger(q.delta)&&q.delta!==0&&int(r.quantity+q.delta)&&txt(q.reason),"Invalid item quantity");
      r.quantity+=q.delta;if(!r.quantity)r.equipped=false;r.sourceIds.push(e.id);touch(actor(s,r.ownerId),e);break;}
    case "entity.item-transfer":{
      exact(q,"id,from,to,quantity,newId,reason");const r=item(s,q.id);
      need(r.ownerId===q.from&&q.from!==q.to&&int(q.quantity,1,r.quantity)&&txt(q.reason)&&!r.equipped,"Invalid item transfer");
      const from=actor(s,q.from),to=actor(s,q.to);
      if(q.quantity===r.quantity){need(q.newId===null,"Full transfer retains stable item ID");r.ownerId=q.to;r.sourceIds.push(e.id);}
      else{need(id(q.newId)&&!own(s.inventory,q.newId),"Partial transfer needs new stack ID");r.quantity-=q.quantity;r.sourceIds.push(e.id);s.inventory[q.newId]={...clone(r),id:q.newId,ownerId:q.to,quantity:q.quantity,equipped:false,sourceIds:[...r.sourceIds]};}
      touch(from,e);touch(to,e);break;}
    case "entity.item-equip":{
      exact(q,"id,ownerId,equipped,reason");const r=item(s,q.id);need(r.ownerId===q.ownerId&&r.quantity>0&&typeof q.equipped==="boolean"&&r.equipped!==q.equipped&&txt(q.reason),"Invalid equipment change");r.equipped=q.equipped;r.sourceIds.push(e.id);touch(actor(s,r.ownerId),e);break;}
    default:throw Error("Unknown entity operation "+e.type);
  }
  return s;
}
function project(state,actorId){
  const a=actor(state,actorId),p=a.sheet??null,d20=a.d20??null;
  const prof=p?.proficiencyBonus??null;
  const score=k=>p&&own(p.abilities,k)?p.abilities[k]:null;
  const derived=(k,rank)=>score(k)===null||rank===undefined||rank>0&&prof===null?null:mod(score(k))+rank*(prof??0);
  const inventory=Object.values(state.inventory??{}).filter(r=>r.ownerId===actorId&&r.quantity>0).map(({sourceIds,...row})=>clone(row));
  const weightComplete=inventory.every(x=>x.unitWeight!==null),totalWeight=weightComplete?inventory.reduce((n,x)=>n+x.quantity*x.unitWeight,0):null;
  const gaps=[];if(!p)gaps.push("character-profile");else{for(const k of abilities)if(score(k)===null)gaps.push("ability:"+k);if(prof===null)gaps.push("proficiency");if(p.armorClass===null)gaps.push("armor-class");}
  if(!d20)gaps.push("rule-profile");
  const sheet={actorId,name:a.name,level:p?.level??null,classes:p?.classes??[],armorClass:p?.armorClass??null,abilities:Object.fromEntries(abilities.map(k=>[k,{score:score(k),modifier:score(k)===null?null:mod(score(k)),save:derived(k,p?.saveRanks[k])}])),skills:Object.fromEntries(Object.entries(p?.skillRanks??{}).map(([k,v])=>[k,{...v,modifier:derived(v.ability,v.rank)}])),proficiencyBonus:prof,resources:clone(a.resources),health:d20?{...clone(d20.health),hp:a.resources.hp.current,maxHp:a.resources.hp.max}:null,speeds:d20?clone(d20.speeds):null,grants:d20?clone(d20.grants):[],hitDice:p?clone(p.hitDice):[],inventory,totalWeight,weightComplete,effects:Object.values(state.effects).filter(e=>e.actorId===actorId).map(e=>({text:e.text,expiresAt:e.expiresAt})),gaps,sourceIds:clone(a.sourceIds)};
  return sheet;
}
module.exports={apply,project};
