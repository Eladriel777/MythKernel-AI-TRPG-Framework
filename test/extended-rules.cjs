"use strict";
const k=require("../src/kernel.cjs"),{canonical}=require("../src/integrity.cjs");
const eq=(a,b)=>{if(canonical(a)!==canonical(b))throw Error("Mismatch "+JSON.stringify([a,b]))},bad=f=>{let t=false;try{f()}catch{t=true}if(!t)throw Error("Expected rejection")};
const ref={id:"original-profile",locator:"rules",contentDigest:"a".repeat(40)};
const ev=(type,payload)=>({type,payload:/^(d20|entity)\./.test(type)?{...payload,reference:ref}:payload,audience:[],sources:[],reason:"Synthetic case"});
let log=k.genesis();
function stage(proposals,p=k.openTurn(log,"Action"),rollIds=[]){return k.stage(log,p,{reply:"Synthetic result.",proposals,rollIds,sources:[ref]});}
function commit(proposals,p,rollIds){const x=stage(proposals,p,rollIds);log=k.confirm(log,x.pending,{candidateDigest:x.candidate.digest},()=>true);return k.replay(log).state;}
const profile={health:{tempHp:0,zeroPolicy:"character",death:null,concentrating:false},traits:{resistance:[],immunity:[],vulnerability:[]},speeds:{walk:30},grants:[],restPolicies:{dice:"long-all",extra:"short-long-all"},concentrationModifier:2};
const sheet={level:3,classes:[{name:"Original",level:3}],abilities:{CON:14},proficiencyBonus:2,skillRanks:{},saveRanks:{},armorClass:null,hitDice:[{resource:"dice",sides:8}]};
commit(["a","b","c"].flatMap(id=>[ev("actor.create",{id,name:id,resources:{hp:{current:10,max:10},dice:{current:3,max:3},extra:{current:1,max:1}}}),ev("d20.profile",{actorId:id,profile}),ev("entity.profile",{actorId:id,profile:sheet})]));
const health=(id,amount)=>ev("d20.health",{actorId:id,operation:{kind:"damage",parts:[{type:"force",amount}],criticalAtZero:false}});
function rolled(spec,face){return k.lockRoll(log,k.openTurn(log,"Roll"),spec,()=>face).pending;}
commit([health("a",10)]);
let p=rolled({id:"med",kind:"check",mode:"normal",modifier:0,target:10,actorId:"b",purpose:"medicine"},12);
let s=commit([ev("d20.stabilize",{actorId:"a",helperId:"b",rollId:"med"})],p,["med"]);eq(s.actors.a.d20.health.death.status,"stable");
p=rolled({id:"timer",kind:"extra",count:1,sides:4,modifier:0,purpose:"stable-recovery:a"},2);
commit([ev("d20.stable-timer",{actorId:"a",rollId:"timer"})],p,["timer"]);bad(()=>stage([ev("clock.advance",{seconds:7201})]));commit([ev("clock.advance",{seconds:7200})]);s=commit([ev("d20.stable-recover",{actorId:"a"})]);eq(s.actors.a.resources.hp.current,1);
commit([ev("d20.rest-start",{actorId:"a",kind:"short"}),ev("clock.advance",{seconds:3600})]);
p=rolled({id:"hd",kind:"extra",count:1,sides:8,modifier:2,purpose:"hit-die:a"},4);
s=commit([ev("d20.hit-dice",{actorId:"a",rolls:[{resource:"dice",rollId:"hd"}]}),ev("d20.rest-finish",{actorId:"a",eligibility:"Completed"})],p,["hd"]);eq(s.actors.a.resources.hp.current,7);eq(s.actors.a.resources.dice.current,2);
commit([ev("d20.concentration",{actorId:"b",active:true}),ev("effect.start",{id:"fx",actorId:"b",text:"Original effect",durationSeconds:10}),ev("d20.link-effect",{actorId:"b",effectId:"fx"})]);s=commit([ev("clock.advance",{seconds:10})]);eq(s.actors.b.d20.health.concentrating,false);
commit([ev("d20.form-profile",{actorId:"a",current:"base",forms:{base:{walk:30},other:{walk:15,climb:30}}}),ev("d20.form-change",{actorId:"a",target:"other"}),ev("d20.extra-action-profile",{actorId:"a",resource:"extra"}),ev("d20.encounter-start",{participants:[{id:"a",initiative:15},{id:"b",initiative:10}]})]);
s=commit([ev("d20.encounter-join",{actorId:"c",initiative:12,position:1}),ev("d20.extra-action",{actorId:"a",action:"dash",mode:"climb"})]);eq(s.encounter.participants[0].dash,30);eq(s.actors.a.resources.extra.current,0);
bad(()=>stage([ev("d20.extra-action",{actorId:"a",action:"dash",mode:"climb"})]));
commit([ev("d20.encounter-leave",{actorId:"c",reason:"Departed"}),ev("d20.encounter-end",{reason:"Resolved"})]);
commit([ev("d20.rest-start",{actorId:"b",kind:"long"}),ev("clock.advance",{seconds:3600}),health("b",1)]);
s=k.replay(log).state;eq(s.actors.b.d20.rest.shortDue,true);
bad(()=>stage([ev("d20.rest-resume",{actorId:"b",reason:"Resume"})]));
s=commit([ev("d20.rest-short-benefit",{actorId:"b",reason:"Interrupted after hour"}),ev("d20.rest-resume",{actorId:"b",reason:"Resume"}),ev("clock.advance",{seconds:28800}),ev("d20.rest-finish",{actorId:"b",eligibility:"Complete",sleepSeconds:25200,lightSeconds:7200})]);eq(s.actors.b.resources.hp.current,10);
console.log("PASS extended stability, hit dice, linked effects, forms, roster, extra actions and interrupted rest");
