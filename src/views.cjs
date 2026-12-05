"use strict";
const {replay}=require("./kernel.cjs");
const {need,clone}=require("./integrity.cjs");
const {audienceAllows,buildPacket,rankCandidates,requiredClosure}=require("./retrieval.cjs");
const semantic=require("./semantic.cjs");
function project(log,view){
  need(view&&["gm","actor","player"].includes(view.role),"Unknown perspective");
  const {state:s,events,head}=replay(log);
  const gm=view.role==="gm";if(!gm)need(typeof view.actorId==="string"&&Object.hasOwn(s.actors,view.actorId),"Unknown actor");
  const rows=[],allowed=a=>audienceAllows(a,view);
  const add=(id,text,audience,sourceIds,kind,links=[],requiredDependencies=[],metadata={})=>rows.push({id,text,audience,sourceIds,kind,links,requiredDependencies,metadata});
  for(const [id,a] of Object.entries(s.actors))if(allowed(a.audience)){
    // Do not expose internal provenance chains or private resource updates.
    const visibleUpdates=a.sourceIds.every(id=>allowed(events.find(e=>e.id===id).audience));
    add("actor:"+id,a.name+(visibleUpdates?" "+JSON.stringify(a.resources)+(gm&&a.d20?" "+JSON.stringify(a.d20):""):""),a.audience,visibleUpdates?a.sourceIds:[a.sourceIds[0]],"actor",[],[],{actorId:id});
  }
  if(gm)for(const [id,a] of Object.entries(s.actors))if(a.sheet)add("sheet:"+id,JSON.stringify(require("./entities.cjs").project(s,id)),[],a.sourceIds,"character-sheet");
  for(const [id,a] of Object.entries(s.actors))for(const [key,n] of Object.entries(a.notes??{}))if(n.status==="current"&&allowed(n.audience))add("note:"+id+":"+key,n.category+": "+n.text,n.audience,n.sourceIds,"character-note");
  if(gm&&s.pendingCheck)add("pending-check",JSON.stringify(s.pendingCheck),[],[s.pendingCheck.sourceEvent],"pending-check");
  if(gm&&s.adventure)add("adventure:"+s.adventure.manifest.id,JSON.stringify({phase:s.adventure.phase,finished:s.adventure.finished,progress:s.adventure.progress}),[],[s.adventure.lastReview??events.find(e=>e.type==="adventure.install").id],"adventure");
  if(gm&&s.scene)add("scene:"+s.scene.id,JSON.stringify(s.scene),[],s.scene.sourceIds,"scene");
  if(gm)for(const [id,p] of Object.entries(s.processes??{}))if(p.status==="pending")add("process:"+id,JSON.stringify(p),[],p.sourceIds,"world-process");
  if(gm&&s.encounter){const refs=events.filter(e=>e.type.startsWith("d20.")&&e.id>=s.encounter.id).map(e=>e.id);add("encounter:"+s.encounter.id,JSON.stringify(s.encounter),[],refs,"encounter");}
  if(gm)for(const [id,c] of Object.entries(s.claims))add("claim:"+id,c.text+" [truth: "+c.truth+"]",[],c.sourceIds,"claim");
  for(const [actor,beliefs] of Object.entries(s.beliefs))if(gm||actor===view.actorId)for(const [id,b] of Object.entries(beliefs)){
    if(b.status==="forgotten")continue;
    // Opaque belief record ID avoids leaking objective claim IDs into actor packets.
    const key=gm?"belief:"+actor+":"+id:"belief:"+b.sourceIds[0];
    add(key,b.text+" [belief: "+b.status+(b.channel?"; channel: "+b.channel:"")+"]",[actor],b.sourceIds,"belief",gm?["actor:"+actor,"claim:"+id]:[],[],{actorId:actor,...(gm?{claimId:id}:{})});
  }
  for(const [id,e] of Object.entries(s.effects))if(allowed(e.audience))add("effect:"+id,e.text,e.audience,e.sourceIds,"effect");
  for(const [id,item] of Object.entries(s.items))if(allowed(item.audience)&&(gm||["pending","active","paused"].includes(item.status)))add("item:"+id,item.text+" ["+item.status+"]",item.audience,item.sourceIds,"lifecycle",item.dependencies.map(x=>"item:"+x),gm?item.dependencies.map(x=>"item:"+x):[],{taskId:id});
  if(gm)for(const e of events)add("event:"+e.id,JSON.stringify({type:e.type,payload:e.payload,reason:e.reason}),[],[e.id],"event",e.sources.map(id=>"event:"+id),e.sources.map(id=>"event:"+id));
  if(gm)for(const turn of log.turns)add("turn:"+turn.number,"Player: "+turn.input+"\nGM: "+turn.reply,[],[turn.events.at(-1).id],"conversation");
  for(const e of events)if(["observation","knowledge.action"].includes(e.type)&&allowed(e.audience))add("observation:"+e.id,e.payload.text,e.audience,[e.id],"observation");
  return {head,records:rows,events:clone(events)};
}
// Host-side projection only: never return raw event payloads to a player/model.
function contextFor(log,view,options={}){
  const {head,records,events}=project(log,view);
  const packet=buildPacket({...options,records,events,view});
  return {...packet,head};
}
function prepareSemantic(log,view,options={}){
  const {head,records,events}=project(log,view),query=options.query??"",requiredIds=options.requiredIds??[];
  const ranking=rankCandidates({...options,records,events,view,query,requiredIds,strategy:"bm25"});
  return semantic.prepare(head,view,query,requiredClosure(ranking,requiredIds),ranking,options.temporal??{});
}
function rankSemantic(log,view,options,embedding){return semantic.rank(prepareSemantic(log,view,options),embedding);}
module.exports={contextFor,prepareSemantic,rankSemantic};
