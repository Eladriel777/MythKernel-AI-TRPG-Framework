"use strict";
const k=require("../src/kernel.cjs"),a=require("../src/adventure.cjs"),i=require("../src/integrity.cjs");
const ok=x=>{if(!x)throw Error("Assertion failed")},eq=(a,b)=>ok(i.canonical(a)===i.canonical(b)),throws=f=>{let yes=false;try{f()}catch{yes=true}ok(yes)};
const source=(id)=>({id,locator:"section",contentDigest:i.gitBlobShaPortable("Original synthetic "+id)});
const rule=source("rule"),opening=source("opening"),ending=source("ending");
const manifest={id:"synthetic-adventure",version:"1",phases:["arrival","departure"],initialPhase:"arrival",ruleSources:[rule],items:[{id:"gate",phase:"arrival",kind:"required",condition:"When arriving",source:opening,initial:"pending"},{id:"farewell",phase:"departure",kind:"conditional",condition:"If staying",source:ending,initial:"untriggered"}]};
const manifestRef={id:"manifest",locator:"full",contentDigest:i.gitBlobShaPortable(i.canonical(manifest))};
let log=k.genesis();
const ev=(type,payload,audience=[],sources=[])=>({type,payload,audience,sources,reason:"Synthetic source test"});
function stage(proposals,sources,input="I arrive."){return k.stage(log,k.openTurn(log,input),{reply:"Original outcome.",proposals,rollIds:[],sources});}
function commit(proposals,sources,input){const r=stage(proposals,sources,input);log=k.confirm(log,r.pending,{candidateDigest:r.candidate.digest},()=>true);return k.replay(log).state;}
const review=(targetPhase,unchanged,updates=[],finish=false,sources=[])=>ev("adventure.review",{targetPhase,extraIds:[],finish,unchanged,updates,reason:"Checked exact relevant source"},[],sources);
const install=ev("adventure.install",{manifest,reference:manifestRef});
throws(()=>stage([install],[manifestRef]));
throws(()=>stage([install,review("arrival",["gate"])],[manifestRef,rule]));
commit([install,review("arrival",["gate"])],[manifestRef,rule,opening]);
eq(a.plan(k.replay(log).state).items.map(x=>x.id),["gate"]);
throws(()=>stage([review("departure",["gate","farewell"])],[rule,opening,ending]));
const obs=ev("observation",{text:"A path is available."},["public"]),next="EV-"+String(k.replay(log).events.length+1).padStart(6,"0");
const update={id:"gate",status:"offered",basis:"Path provided",next:"Player chooses",evidenceEvents:[next],playerExcerpt:null,correction:null,adaptation:null};
throws(()=>stage([obs,review("departure",["farewell"],[{...update,status:"bypassed",playerExcerpt:"I refuse"}],false,[next])],[rule,opening,ending]));
commit([obs,review("departure",["farewell"],[update],false,[next])],[rule,opening,ending]);
eq(k.replay(log).state.adventure.phase,"departure");
throws(()=>stage([review("departure",["gate","farewell"],[],true)],[rule,opening,ending]));
const last="EV-"+String(k.replay(log).events.length+1).padStart(6,"0");
const done={...update,status:"resolved",next:"",evidenceEvents:[last]},skip={id:"farewell",status:"not-applicable",basis:"Did not stay",next:"Condition not met",evidenceEvents:[],playerExcerpt:null,correction:null,adaptation:null};
commit([ev("observation",{text:"The traveler leaves."},["public"]),review("departure",[],[done,skip],true,[last])],[rule,opening,ending]);
ok(k.replay(log).state.adventure.finished);commit([],[]);console.log("PASS versioned adventure manifest, required sources, coverage, actual choice, phase and ending gates");
