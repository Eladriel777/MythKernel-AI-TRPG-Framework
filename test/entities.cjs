"use strict";
const assert=require("node:assert/strict"),k=require("../src/kernel.cjs"),entities=require("../src/entities.cjs");
let log=k.genesis();const ref={id:"synthetic-profile",locator:"all",contentDigest:"a".repeat(40)};
const ev=(type,payload,audience=[])=>({type,payload:type.startsWith("entity.")?{...payload,reference:ref}:payload,audience,sources:[],reason:"Original fixture"});
function stage(proposals){return k.stage(log,k.openTurn(log,"Prepare"),{reply:"Prepared.",proposals,rollIds:[],sources:[ref]});}
function commit(proposals){const c=stage(proposals);log=k.confirm(log,c.pending,{candidateDigest:c.candidate.digest},()=>true);return k.replay(log).state;}
const profile={level:3,classes:[{name:"Original class",level:3}],abilities:{STR:10,DEX:14,CON:12},proficiencyBonus:2,skillRanks:{search:{ability:"DEX",rank:2}},saveRanks:{DEX:1},armorClass:null,hitDice:[{resource:"dice",sides:8}]};
let s=commit([ev("actor.create",{id:"a",name:"One",resources:{hp:{current:8,max:10},dice:{current:3,max:3}}},["public"]),ev("actor.create",{id:"b",name:"Two",resources:{}},["public"]),ev("entity.profile",{actorId:"a",profile}),ev("entity.item-add",{id:"lantern",ownerId:"a",name:"Lantern",quantity:3,unitWeight:1.5,description:"Original item"})]);
const sheet=entities.project(s,"a");assert.equal(sheet.abilities.DEX.modifier,2);assert.equal(sheet.abilities.DEX.save,4);assert.equal(sheet.skills.search.modifier,6);assert.equal(sheet.abilities.INT.score,null);assert.equal(sheet.totalWeight,4.5);assert.ok(sheet.gaps.includes("armor-class"));
assert.throws(()=>stage([ev("entity.item-quantity",{id:"lantern",delta:-4,reason:"Consume"})]));
s=commit([ev("entity.item-transfer",{id:"lantern",from:"a",to:"b",quantity:1,newId:"lantern-2",reason:"Gift"}),ev("entity.item-equip",{id:"lantern-2",ownerId:"b",equipped:true,reason:"Use"})]);
assert.equal(entities.project(s,"a").inventory[0].quantity,2);assert.equal(entities.project(s,"b").inventory[0].equipped,true);assert.throws(()=>stage([ev("entity.item-transfer",{id:"lantern-2",from:"b",to:"a",quantity:1,newId:null,reason:"Transfer equipped"})]));
console.log("PASS canonical entity profiles, derived sheets, missing data and inventory conservation");
