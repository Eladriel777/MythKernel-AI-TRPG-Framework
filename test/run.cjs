"use strict";
const {kernel:k,rules,views,retrieval:r,lifecycle:l,evaluation:e,integrity:i}=require("../index.cjs");
let passed=0;
const eq=(a,b)=>{if(i.canonical(a)!==i.canonical(b))throw Error("Assertion failed: "+JSON.stringify([a,b]))};
const ok=x=>{if(!x)throw Error("Assertion failed")};
const throws=(f)=>{let failed=false;try{f()}catch{failed=true}ok(failed)};
function test(name,fn){fn();passed++;console.log("PASS "+name);}
const ev=(type,payload,audience=["public"],sources=[])=>({type,payload,audience,sources,reason:"Synthetic test"});
let log=k.genesis(),p=k.openTurn(log,"Inspect the archive");
const spec={id:"search",kind:"check",mode:"advantage",modifier:2,target:14};
test("canonical JSON and Git blob hash",()=>{eq(i.digest({b:2,a:1}),i.digest({a:1,b:2}));eq(i.gitBlobShaPortable(""),"e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");throws(()=>i.canonical(JSON.parse('{"__proto__":1}')))});
test("d20 attack natural rolls and checks",()=>{eq(rules.d20({kind:"attack",mode:"normal",modifier:99,target:5},[1]).success,false);eq(rules.d20({kind:"check",mode:"normal",modifier:0,target:25},[20]).success,false);eq(rules.d20({kind:"attack",mode:"normal",modifier:-10,target:99},[20]).success,true)});
test("dice locked across regeneration",()=>{const a=k.lockRoll(log,p,spec,()=>15);p=a.pending;eq(a.roll.faces,[15,15]);eq(k.lockRoll(log,p,spec,()=>1).roll,a.roll);throws(()=>k.lockRoll(log,p,{...spec,target:3},()=>2))});
const proposals=[
ev("actor.create",{id:"a",name:"Archivist",resources:{hp:{current:8,max:10}}}),
ev("actor.create",{id:"b",name:"Visitor",resources:{hp:{current:5,max:5}}}),
ev("claim.record",{id:"secret",text:"The northern vault is empty",truth:"true"},[]),
ev("belief.record",{actorId:"a",claimId:"secret",text:"The northern vault may hold a map",status:"suspected",basis:"Old rumor"},["a"]),
ev("observation",{text:"Rain hits the archive windows"}),
ev("item.create",{id:"task",kind:"promise",text:"Return borrowed lantern",trigger:"After visit",dependencies:[]}),
ev("effect.start",{id:"light",actorId:"a",text:"Lantern glow",durationSeconds:10})
];
let staged;
test("stage isolates state and raw reply",()=>{staged=k.stage(log,p,{reply:"Rain falls.",proposals,rollIds:["search"],sources:[]});eq(k.replay(log).state.actors,{});eq(staged.previewState.actors.a.resources.hp.current,8);p=staged.pending;const b=k.stage(log,p,{reply:"It is raining.",proposals,rollIds:["search"],sources:[]});p=b.pending;eq(p.candidates.length,2)});
const receipt={candidateDigest:staged.candidate.digest,kind:"fixture"};
const accept=(r,c)=>r.kind==="fixture"&&r.candidateDigest===c.digest;
test("reject and confirmation gate",()=>{throws(()=>k.confirm(log,p,receipt,()=>false));throws(()=>k.confirm(log,k.reject(log,p,receipt.candidateDigest),receipt,accept));throws(()=>k.confirm(log,p,{...receipt,candidateDigest:"wrong"},accept));log=k.confirm(log,p,receipt,accept);eq(log.turns[0].reply,"Rain falls.");eq(k.replay(log).events.length,8)});
test("replay rejects modified history and stale pending",()=>{const bad=i.clone(log);bad.turns[0].events[0].payload.name="Changed";throws(()=>k.replay(bad));throws(()=>k.stage(log,p,{reply:"x",proposals:[],rollIds:[],sources:[]}));eq(k.recovery(log,log.head).turns,1)});
test("actor view hides objective truth and other beliefs",()=>{const a=views.contextFor(log,{role:"actor",actorId:"a"},{query:"vault map rumor archive"});const b=views.contextFor(log,{role:"actor",actorId:"b"},{query:"vault map rumor archive"});ok(a.text.includes("may hold a map"));ok(!a.text.includes("vault is empty"));ok(!b.text.includes("may hold a map"));const gm=views.contextFor(log,{role:"gm"},{query:"vault"});ok(gm.text.includes("vault is empty"))});
test("time filtering checks complete provenance",()=>{const rows=[{id:"r",text:"archive",audience:["public"],sourceIds:["EV-000005","EV-000001"]}];const events=k.replay(log).events;const packet=r.buildPacket({records:rows,events,view:{role:"gm"},query:"archive",temporal:{afterEventId:"EV-000002"}});eq(packet.selectedIds,[]);throws(()=>r.buildPacket({records:rows,events,view:{role:"gm"},requiredIds:["r"],temporal:{afterEventId:"EV-000002"}}))});
test("exact serialized budget and mandatory overflow",()=>{const view={role:"actor",actorId:"a"};const packet=views.contextFor(log,view,{query:"archive",maxTokens:1,tokenCounter:s=>s.length,requiredIds:["actor:a"]});eq(packet.status,"mandatory-overflow");eq(packet.tokens,packet.text.length);eq(views.contextFor(log,view,{maxTokens:9}).status,"tokenizer-unavailable")});
test("resource bounds, time expiry and lifecycle evidence",()=>{let next=k.openTurn(log,"Continue");throws(()=>k.stage(log,next,{reply:"x",proposals:[ev("resource.change",{actorId:"a",resource:"hp",delta:-99})],rollIds:[],sources:[]}));throws(()=>k.stage(log,next,{reply:"x",proposals:[ev("item.transition",{id:"task",action:"activate",evidence:{reason:"Maybe"}})],rollIds:[],sources:[]}));const d=k.stage(log,next,{reply:"Ten seconds pass.",proposals:[ev("clock.advance",{seconds:10}),ev("resource.change",{actorId:"a",resource:"hp",delta:-2}),ev("item.transition",{id:"task",action:"activate",evidence:{reason:"Visit complete",triggerSatisfied:true}})],rollIds:[],sources:[]});log=k.confirm(log,d.pending,{candidateDigest:d.candidate.digest,kind:"fixture"},accept);const s=k.replay(log).state;eq(s.clock,10);eq(s.effects,{});eq(s.actors.a.resources.hp.current,6);eq(s.items.task.status,"active")});
test("claim changes do not rewrite beliefs",()=>{const next=k.openTurn(log,"Wait");const d=k.stage(log,next,{reply:"You wait.",proposals:[ev("claim.revise",{id:"secret",text:"The vault is flooded",truth:"true",reason:"Changed world"},[])],rollIds:[],sources:[]});log=k.confirm(log,d.pending,{candidateDigest:d.candidate.digest,kind:"fixture"},accept);ok(views.contextFor(log,{role:"actor",actorId:"a"},{query:"vault map"}).text.includes("may hold a map"));ok(!views.contextFor(log,{role:"actor",actorId:"a"},{query:"vault map"}).text.includes("flooded"))});
test("lexical cache matches reference and refreshes exact text",()=>{const c=r.createLexicalCache();let docs=new Map([["a",{id:"a",text:"blue tower"}],["b",{id:"b",text:"red tower tower"}]]);for(let n=0;n<2;n++){eq([...c.score(docs,"tower blue","scope")],[...r.bm25ReferenceScores(docs,"tower blue")]);}eq(c.inspect().reused,2);docs.set("a",{id:"a",text:"green harbor"});eq([...c.score(docs,"harbor","scope")],[...r.bm25ReferenceScores(docs,"harbor")]);eq(c.inspect().tokenized,1)});
test("semantic ranking cannot reinsert unavailable memory",()=>{throws(()=>views.contextFor(log,{role:"actor",actorId:"b"},{query:"vault",semanticRanking:["claim:secret"]}))});
test("retrieval metrics and repeated trials",()=>{eq(e.scoreRetrieval(["a","b"],["a","c"],2).recall,0.5);eq(e.repeatedBehaviorReliability([{caseId:"c",conditionId:"x",modelId:"m",trial:1,success:true,criticalErrors:[]},{caseId:"c",conditionId:"x",modelId:"m",trial:2,success:false,criticalErrors:["leak"]}],2).summaries[0].empiricalPassAll,0);ok(e.zeroFailureUpperBound(100).upper>0);eq(e.paretoFront([{id:"a",cost:1},{id:"b",cost:2}],[{key:"cost",direction:"min"}]),["a"])});
test("exact decimal costs and missing telemetry",()=>{eq(e.assessContextBudget(null,null).status,"UNKNOWN");const usage={uncachedInputTokens:3,cachedInputTokens:0,cacheWriteInputTokens:0,outputTokens:1};eq(e.calculateUsageCost(usage,{inputPerMillion:"0.1",cachedInputPerMillion:"0",outputPerMillion:"0.2",currency:"USD",snapshotId:"synthetic",provider:"fixture",model:"fixture",sourceUrl:"https://example.invalid/price",effectiveAt:"2026-01-01"}).costExact,"0.0000005")});
test("event source chain cannot cross perspective or use unknown source",()=>{const events=k.replay(log).events;const packet=r.buildPacket({records:[{id:"r",text:"hidden",audience:["public"],sourceIds:["EV-000003"]}],events,view:{role:"actor",actorId:"b"},query:"hidden"});eq(packet.selectedIds,[]);throws(()=>k.stage(log,k.openTurn(log,"x"),{reply:"x",proposals:[ev("observation",{text:"x"},["public"],["EV-999999"])],rollIds:[],sources:[]}))});

test("raw dialogue recovery and historical prefix",()=>{
  const full=views.contextFor(log,{role:"gm"},{query:"Inspect archive Rain falls"});
  ok(full.text.includes("Inspect the archive")&&full.text.includes("Rain falls."));
  ok(!views.contextFor(log,{role:"actor",actorId:"a"},{query:"Inspect archive Rain falls"}).text.includes("Player:"));
  const prefix=k.historicalPrefix(log,1);eq(k.replay(prefix).state.clock,0);eq(k.replay(prefix).turns,1);
  const d=k.stage(log,k.openTurn(log,"A quiet moment"),{reply:"Nothing changes.",proposals:[],rollIds:[],sources:[]});
  eq(d.candidate.events.length,1);eq(d.candidate.events[0].type,"turn.anchor");
});
const {host,sources}=require("../index.cjs");
test("versioned source registry verifies actual local excerpt",()=>{
  const s=sources.createSourceRegistry();s.register("manual-v1","A fictional rule.\nA second line.",[{locator:"rule-1",startLine:1,endLine:1}]);
  const read=s.read("manual-v1","rule-1");eq(read.text,"A fictional rule.");ok(s.verify(read.reference));ok(!s.verify({...read.reference,contentDigest:"0".repeat(40)}));throws(()=>s.register("manual-v1","different",[{locator:"x",startLine:1,endLine:1}]));
});
test("reference host persists pending state and enforces access",()=>{
  const source=sources.createSourceRegistry();source.register("guide-v1","A check uses a die.",[{locator:"check",startLine:1,endLine:1}]);
  const policy={randomInt:()=>12,verifyReceipt:(r,c)=>r.kind==="fixture"&&r.candidateDigest===c.digest,authorizeView:(p,v)=>p==="trusted-gm"&&v.role==="gm",verifySource:source.verify};
  const store=host.memoryStore();let h=host.createHost(store,policy);h.open("Look around");const roll=h.roll({id:"check",mode:"normal",kind:"check",modifier:0,target:10});eq(roll.faces,[12]);
  h=host.createHost(store,{...policy,randomInt:()=>1});eq(h.roll(roll.spec),roll);throws(()=>h.open("New input"));
  const ref=source.read("guide-v1","check").reference;
  throws(()=>h.stage({reply:"x",proposals:[],rollIds:[],sources:[{...ref,locator:"wrong"}]}));
  const c=h.stage({reply:"The room is quiet.",proposals:[ev("observation",{text:"The room is quiet."})],rollIds:["check"],sources:[ref]});
  eq(h.status().confirmedTurns,0);throws(()=>h.confirm({candidateDigest:c.digest,kind:"invalid"}));h.confirm({candidateDigest:c.digest,kind:"fixture"});eq(h.status().confirmedTurns,1);
  throws(()=>h.context("untrusted",{role:"gm"},{query:"room"}));ok(h.context("trusted-gm",{role:"gm"},{query:"room"}).text.includes("quiet"));
});
test("store CAS protects pending revisions",()=>{
  const store=host.memoryStore(),a=store.read(),b=store.read();a.revision++;b.revision++;
  ok(store.compareAndSwap(0,a));eq(store.compareAndSwap(0,b),false);
});
console.log("PASS "+passed+" test groups");

