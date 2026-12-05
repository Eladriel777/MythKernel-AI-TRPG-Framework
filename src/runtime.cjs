"use strict";
const {need,clone,canonical,digest,isObject,gitBlobShaPortable}=require("./integrity.cjs");
const k=require("./kernel.cjs"),views=require("./views.cjs"),adventure=require("./adventure.cjs"),world=require("./world.cjs");
const {validateDocument}=require("./host.cjs");
const txt=x=>typeof x==="string"&&x.trim().length>0;
function uniqueRefs(rows){return [...new Map(rows.map(r=>[canonical(r),r])).values()];}
function prepareTurn(doc,request,registry,tokenCounter){
  doc=validateDocument(doc);
  need(doc.pending&&doc.log.head===request.expectedHead&&doc.revision===request.expectedRevision&&txt(request.session),"Runtime request not bound to pending turn and trusted revision");
  const replay=k.replay(doc.log),s=replay.state,required=new Set(request.requiredIds??[]);
  if(doc.log.turns.length)required.add("turn:"+doc.log.turns.length);
  if(s.scene)required.add("scene:"+s.scene.id);
  if(s.encounter)required.add("encounter:"+s.encounter.id);
  if(s.pendingCheck)required.add("pending-check");
  if(s.adventure&&!s.adventure.finished)required.add("adventure:"+s.adventure.manifest.id);
  for(const p of Object.values(s.processes??{}))if(p.status==="pending")required.add("process:"+p.id);
  for(const [id,item] of Object.entries(s.items))if(["pending","active","paused"].includes(item.status))required.add("item:"+id);
  const relevantActors=new Set([...(request.actorIds??[]),...Object.keys(s.scene?.positions??{}),...(s.encounter?.participants.map(p=>p.id)??[])]);
  for(const id of relevantActors){need(Object.hasOwn(s.actors,id),"Unknown relevant actor");required.add("actor:"+id);if(s.actors[id].sheet)required.add("sheet:"+id);}
  const modulePlan=adventure.plan(s,request.adventure??{}),refs=uniqueRefs([...(request.sources??[]),...(modulePlan?.references??[])]);
  const sourceTexts=refs.map(r=>{need(registry&&registry.verify(r)===true,"Required source missing or mismatched");const row=registry.read(r.id,r.locator);need(canonical(row.reference)===canonical(r)&&gitBlobShaPortable(row.text)===r.contentDigest,"Source bytes mismatch");return row;});
  const ctx=views.contextFor(doc.log,{role:"gm"},{query:request.query??doc.pending.input,requiredIds:[...required],maxRecords:request.maxRecords??40,maxCharacters:request.contextCharacters??24000});
  const sideLimit=request.recentSide??4;need(Number.isSafeInteger(sideLimit)&&sideLimit>=0,"Invalid side context limit");const side=sideLimit?(doc.side??[]).slice(-sideLimit):[];
  const data={schemaVersion:1,session:request.session,head:doc.log.head,revision:doc.revision,turn:doc.pending.number,input:doc.pending.input,context:JSON.parse(ctx.text),sources:sourceTexts,rolls:Object.values(doc.pending.rollLocks).sort((a,b)=>(a.batch?.ordinal??0)-(b.batch?.ordinal??0)||a.spec.id.localeCompare(b.spec.id)),pendingCheck:s.pendingCheck??null,modulePlan,side,clock:s.clock,eventTail:replay.events.length,requiredIds:[...required],selectedRecordIds:ctx.selectedIds};
  const text=canonical(data),characters=text.length,limit=request.maxCharacters??100000;
  need(Number.isSafeInteger(limit)&&limit>=0,"Invalid packet character limit");
  let tokens=null;if(typeof tokenCounter==="function"){tokens=tokenCounter(text);need(Number.isSafeInteger(tokens)&&tokens>=0,"Invalid tokenizer output");}
  if(request.maxTokens!==undefined)need(Number.isSafeInteger(request.maxTokens)&&request.maxTokens>=0,"Invalid token limit");
  const blockers=[...(request.unknownCritical??[]).map(x=>"unknown:"+x),...(request.conflicts??[]).map(x=>"conflict:"+x)];
  if(ctx.status!=="ready")blockers.push("mandatory-context-overflow");
  if(characters>limit)blockers.push("serialized-runtime-packet-overflow");
  if(request.maxTokens!==undefined&&(tokens===null||tokens>request.maxTokens))blockers.push(tokens===null?"tokenizer-unavailable":"token-limit-exceeded");
  return {data,text,digest:digest(text),characters,tokens,blockers,status:blockers.length?"BLOCK":"READY",scope:"GM-only actual packet; no proof of delivery or understanding"};
}
function verifyPacket(doc,request,registry,packet,tokenCounter){
  const rebuilt=prepareTurn(doc,request,registry,tokenCounter);
  need(rebuilt.status==="READY"&&packet.status==="READY"&&rebuilt.text===packet.text&&rebuilt.digest===packet.digest&&rebuilt.tokens===packet.tokens,"Runtime packet is stale, incomplete or altered");
  return rebuilt;
}
// Host policy must be independent of the response generator. The returned
// candidate is staged, never automatically accepted.
function stageResponse({store,host,registry,request,packet,delivery,responseText,review,policy,tokenCounter}){
  need(policy&&typeof policy.verifyDelivery==="function"&&typeof policy.verifyReview==="function","Trusted delivery and review policies required");
  const doc=store.read(),fixed=verifyPacket(doc,request,registry,packet,tokenCounter);
  need(isObject(delivery)&&txt(delivery.transportId)&&delivery.inputText===fixed.text&&delivery.responseText===responseText&&policy.verifyDelivery(clone(delivery),clone(fixed.data))===true,"Actual delivery or response was not independently verified");
  need(txt(responseText),"Missing exact model response");
  const draft=JSON.parse(responseText);
  need(isObject(draft)&&!Object.hasOwn(draft,"delivery")&&Array.isArray(draft.sources),"Invalid model draft");
  const refs=fixed.data.sources.map(r=>r.reference);
  need(draft.sources.every(r=>refs.some(x=>canonical(x)===canonical(r)))&&refs.every(r=>draft.sources.some(x=>canonical(x)===canonical(r))),"Draft sources differ from delivered references");
  need(isObject(review)&&policy.verifyReview(clone(review),clone(draft),clone(fixed.data))===true,"Semantic review or player agency check failed");
  draft.delivery={packetDigest:fixed.digest,responseDigest:digest(responseText),reviewDigest:digest(review),transportId:delivery.transportId};
  return host.authorized("stage",draft,status=>status.head===doc.log.head&&status.revision===doc.revision);
}
async function generate({store,host,registry,request,transport,reviewer,policy,tokenCounter}){
  need(typeof transport==="function"&&typeof reviewer==="function","Explicit host model and review adapters required");
  const packet=prepareTurn(store.read(),request,registry,tokenCounter);need(packet.status==="READY","Runtime packet blocked: "+packet.blockers.join(", "));
  const delivery=await transport(packet.text,clone(packet.data));need(delivery&&txt(delivery.responseText),"Transport did not return actual response");
  const review=await reviewer(delivery.responseText,clone(packet.data));
  return stageResponse({store,host,registry,request,packet,delivery,responseText:delivery.responseText,review,policy,tokenCounter});
}
module.exports={prepareTurn,verifyPacket,stageResponse,generate};
