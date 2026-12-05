"use strict";
const k=require("../src/kernel.cjs"),{canonical}=require("../src/integrity.cjs");
let log=k.genesis(),passed=0;
const ok=x=>{if(!x)throw Error("Assertion failed")},eq=(a,b)=>ok(canonical(a)===canonical(b)),throws=f=>{let yes=false;try{f()}catch{yes=true}ok(yes)},test=(name,f)=>{f();passed++;console.log("PASS "+name);};
const ref={id:"original-rules-v1",locator:"synthetic-rule",contentDigest:"a".repeat(40)};
const ev=(type,payload)=>({type,payload:type.startsWith("d20.")?{...payload,reference:ref}:payload,audience:type.startsWith("d20.")?[]:["public"],sources:[],reason:"Original synthetic test"});
const p=(hp=10)=>({health:{tempHp:2,zeroPolicy:"character",death:null,concentrating:false},traits:{resistance:["cold"],immunity:[],vulnerability:[]},speeds:{walk:30,climb:15},grants:[{name:"Synthetic charm",level:1,freePayments:[],casting:"action"}],restPolicies:{"slot:1":"long-all"},concentrationModifier:2});
const state=()=>k.replay(log).state;
function draft(proposals,pending=k.openTurn(log,"Test action"),rollIds=[],sources=[ref]){return k.stage(log,pending,{reply:"A synthetic outcome.",proposals,rollIds,sources});}
function commit(proposals,pending=k.openTurn(log,"Test action"),rollIds=[]){const c=draft(proposals,pending,rollIds);log=k.confirm(log,c.pending,{candidateDigest:c.candidate.digest,kind:"fixture"},()=>true);return state();}
function issued(spec,face){return k.lockRoll(log,k.openTurn(log,"Roll"),spec,()=>face).pending;}
test("canonical health profile and no generic resource bypass",()=>{
  commit([ev("actor.create",{id:"a",name:"One",resources:{hp:{current:10,max:10},"slot:1":{current:2,max:2}}}),ev("actor.create",{id:"b",name:"Two",resources:{hp:{current:10,max:10},"slot:1":{current:2,max:2}}}),ev("d20.profile",{actorId:"a",profile:p()}),ev("d20.profile",{actorId:"b",profile:p()})]);
  throws(()=>draft([ev("resource.change",{actorId:"a",resource:"hp",delta:-1})]));
  throws(()=>draft([ev("d20.health",{actorId:"a",operation:{kind:"heal",amount:1}})],undefined,[],[]));
  ok(!Object.hasOwn(state().actors.a.d20.health,"hp"));
});
test("typed damage and concentration consume actual locked roll",()=>{
  commit([ev("d20.concentration",{actorId:"a",active:true}),ev("d20.health",{actorId:"a",operation:{kind:"damage",parts:[{type:"cold",amount:10}],criticalAtZero:false}})]);
  eq(state().actors.a.resources.hp.current,7);eq(state().actors.a.d20.concentrationDue,10);
  throws(()=>draft([ev("d20.concentration-save",{actorId:"a",rollId:"save"})]));
  const pending=issued({id:"save",kind:"save",mode:"normal",modifier:2,target:10},3);
  commit([ev("d20.concentration-save",{actorId:"a",rollId:"save"})],pending,["save"]);eq(state().actors.a.d20.health.concentrating,false);
});
test("encounter state, atomic casting, movement and clock",()=>{
  commit([ev("d20.encounter-start",{participants:[{id:"a",initiative:15},{id:"b",initiative:10}]})]);
  commit([ev("d20.cast",{actorId:"a",name:"Synthetic charm",payment:"slot:1"})]);eq(state().actors.a.resources["slot:1"].current,1);
  throws(()=>draft([ev("d20.cast",{actorId:"a",name:"Synthetic charm",payment:"slot:1"})]));
  throws(()=>draft([ev("clock.advance",{seconds:20})]));
  commit([ev("d20.combat",{operation:{kind:"move",actorId:"a",mode:"walk",cost:10}}),ev("d20.combat",{operation:{kind:"advance"}}),ev("d20.combat",{operation:{kind:"advance"}})]);
  eq(state().clock,6);eq(state().encounter.round,2);
});
test("death save is tied to real encounter turn and cannot be skipped",()=>{
  commit([ev("d20.health",{actorId:"b",operation:{kind:"damage",parts:[{type:"force",amount:12}],criticalAtZero:false}}),ev("d20.combat",{operation:{kind:"advance"}})]);
  ok(state().encounter.deathDue);throws(()=>draft([ev("d20.combat",{operation:{kind:"advance"}})]));
  const pending=issued({id:"death",kind:"save",mode:"normal",modifier:0,target:10},20);
  commit([ev("d20.death-save",{actorId:"b",rollId:"death"})],pending,["death"]);eq(state().actors.b.resources.hp.current,1);eq(state().encounter.deathDue,false);
  commit([ev("d20.encounter-end",{reason:"Resolved"})]);
});
test("rest requires elapsed world time; resources restore once",()=>{
  commit([ev("d20.rest-start",{actorId:"a",kind:"long"})]);throws(()=>draft([ev("d20.rest-finish",{actorId:"a",eligibility:"Synthetic rest conditions met"})]));
  commit([ev("clock.advance",{seconds:28800}),ev("d20.rest-finish",{actorId:"a",eligibility:"Synthetic rest conditions met"})]);eq(state().actors.a.resources.hp.current,10);eq(state().actors.a.resources["slot:1"].current,2);
  throws(()=>draft([ev("d20.rest-start",{actorId:"a",kind:"long"})]));
});
console.log("PASS "+passed+" integrated rule groups");
