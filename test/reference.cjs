"use strict";
const d=require("../src/d20-reference.cjs"),b=require("../src/benchmark.cjs");
let n=0;const ok=x=>{if(!x)throw Error("Assertion failed")},eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Mismatch "+JSON.stringify([a,b]))},throws=f=>{let rejected=false;try{f()}catch{rejected=true}ok(rejected)},test=(s,f)=>{f();n++;console.log("PASS "+s)};
test("typed damage and temporary health",()=>{
  const damage=d.typedDamage({resistance:["cold"],immunity:["light"],vulnerability:["impact"]},[{type:"cold",amount:7},{type:"light",amount:10},{type:"impact",amount:3}]);eq(damage.total,9);
  const a={hp:10,maxHp:10,tempHp:3,zeroPolicy:"character",death:null,concentrating:true};
  const r=d.healthTransition(a,{kind:"damage",amount:9});eq(r.profile.hp,4);eq(r.profile.tempHp,0);eq(r.concentrationDC,10);
  const z=d.healthTransition(r.profile,{kind:"damage",amount:4});eq(z.profile.death.status,"dying");eq(z.profile.concentrating,false);
});
test("death saving lifecycle and duplicate turn rejection",()=>{
  let a={hp:0,maxHp:10,tempHp:0,zeroPolicy:"character",death:{status:"dying",successes:0,failures:0,lastTurn:null}};
  a=d.deathSave(a,1,"round-1");eq(a.death.failures,2);throws(()=>d.deathSave(a,15,"round-1"));
  a=d.deathSave(a,20,"round-2");eq(a.hp,1);eq(a.death,null);
  const dead=d.healthTransition(a,{kind:"damage",amount:11});eq(dead.profile.death.status,"dead");throws(()=>d.healthTransition(dead.profile,{kind:"heal",amount:10}));
});
test("rest and spell payment are explicit profile arithmetic",()=>{
  const r=d.restResources({focus:{current:0,max:2},unknown:{current:0,max:3}},{focus:"short-one-long-all"},"short");eq(r.resources.focus.current,1);eq(r.unknown,["unknown"]);
  const p={grants:[{name:"Original charm",level:2,freePayments:["free-charm"]}],resources:{"slot:2":{current:1,max:2},"free-charm":{current:1,max:1}}};
  eq(d.spellPayment(p,{name:"Original charm",level:2,payment:"slot:1"}).status,"BLOCK_PAYMENT");
  eq(d.spellPayment(p,{name:"Original charm",level:2,payment:"slot:2"}).resource.after,0);
  eq(d.spellPayment({...p,slotSpentThisTurn:true},{name:"Original charm",level:2,payment:"slot:2"}).status,"BLOCK_PAYMENT");
});
test("combat turn economy and shared movement budget",()=>{
  let a=d.beginEncounter([{id:"one",initiative:15,speeds:{walk:30,climb:15}},{id:"two",initiative:10,speeds:{walk:25}}]);
  const op=o=>{const x=d.combatTransition(a,o);a=x.encounter;return x;};
  op({kind:"move",actorId:"one",mode:"walk",cost:10});throws(()=>d.combatTransition(a,{kind:"move",actorId:"one",mode:"climb",cost:6}));
  op({kind:"dash",actorId:"one",resource:"action",mode:"climb"});op({kind:"move",actorId:"one",mode:"climb",cost:20});
  throws(()=>d.combatTransition(a,{kind:"spend",actorId:"one",resource:"action"}));
  op({kind:"spend",actorId:"two",resource:"reaction"});eq(op({kind:"advance"}).seconds,0);eq(a.active,"two");eq(a.participants[1].reaction,1);eq(op({kind:"advance"}).seconds,6);eq(a.round,2);
});
test("uncertainty cannot hide forbidden knowledge or missing evidence",()=>{
  const cases=[{id:"memory",goldFacts:["known"],forbiddenFacts:["secret"],allowedEvidenceByFact:{known:["source"]}}];
  const r=b.evaluateModelRun({modelId:"fixture",results:[{caseId:"memory",abstained:false,claims:[{factId:"known",stance:"asserted",evidenceIds:[]},{factId:"secret",stance:"uncertain",evidenceIds:[]}]}]},cases);
  eq(r.forbiddenLeakage,1);eq(r.meanGroundedF1,0);eq(r.missingEvidenceCount,2);
});
test("review coverage and order-bias metrics",()=>{
  const c=[{id:"x"}],base={caseId:"x",variant:"base",modelId:"m",conditionId:"c",reviewerId:"r",runId:"run"};
  eq(b.auditBehaviorCoverage(c,[base]).complete,false);eq(b.auditBehaviorCoverage(c,[base,{...base,variant:"variant"}]).complete,true);
  const x=b.evaluateJudgeOrderBias([{candidateA:"a",candidateB:"b",forwardWinner:"a",reverseWinner:"b",forwardOrder:["a","b"],reverseOrder:["b","a"]}]);eq(x.orderFlipRate,1);eq(x.firstPositionWinRate,1);
});
console.log("PASS "+n+" reference groups");
