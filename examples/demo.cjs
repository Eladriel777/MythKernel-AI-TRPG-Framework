"use strict";
const {kernel:k,views}=require("../index.cjs");
const {randomInt}=require("node:crypto");
let log=k.genesis(),p=k.openTurn(log,"I examine the old observatory.");
const ev=(type,payload,audience=["public"],sources=[])=>({type,payload,audience,sources,reason:"Original synthetic example"});
const locked=k.lockRoll(log,p,{id:"search",mode:"normal",kind:"check",modifier:2,target:12},randomInt);p=locked.pending;
const found=locked.roll.result.success;
const draft=k.stage(log,p,{reply:found?"You notice a brass key beneath the chart.":"The charts are faded; nothing stands out.",rollIds:["search"],sources:[],proposals:[
  ev("actor.create",{id:"explorer",name:"Explorer",resources:{stamina:{current:5,max:5}}}),
  ev("claim.record",{id:"key",text:"A brass key lies beneath the chart.",truth:"true"},[]),
  ...(found?[ev("belief.record",{actorId:"explorer",claimId:"key",text:"A brass key lies beneath the chart.",status:"observed",basis:"Examined chart"},["explorer"])]:[]),
  ev("observation",{text:"The observatory is quiet."})
]});
console.log(draft.candidate.reply);
// A demo harness simulates a user accepting the exact displayed reply.
// A real host must verify this using its own independent delivery/acceptance channel.
const receipt={candidateDigest:draft.candidate.digest,kind:"synthetic-demo-acceptance"};
log=k.confirm(log,draft.pending,receipt,(r,c)=>r.kind==="synthetic-demo-acceptance"&&r.candidateDigest===c.digest);
console.log(views.contextFor(log,{role:"actor",actorId:"explorer"},{query:"chart observatory key explorer"}).text);
console.log("Verified turns:",k.recovery(log,log.head).turns);
