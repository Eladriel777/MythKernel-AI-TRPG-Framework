"use strict";
const {replay}=require("./kernel.cjs");
const {need,clone}=require("./integrity.cjs");
const {audienceAllows,buildPacket}=require("./retrieval.cjs");
function project(log,view){
  need(view&&["gm","actor","player"].includes(view.role),"Unknown perspective");
  const {state:s,events,head}=replay(log);
  const gm=view.role==="gm";if(!gm)need(typeof view.actorId==="string"&&Object.hasOwn(s.actors,view.actorId),"Unknown actor");
  const rows=[],allowed=a=>audienceAllows(a,view);
  const add=(id,text,audience,sourceIds,kind,links=[])=>rows.push({id,text,audience,sourceIds,kind,links});
  for(const [id,a] of Object.entries(s.actors))if(allowed(a.audience)){
    // Do not expose internal provenance chains or private resource updates.
    const visibleUpdates=a.sourceIds.every(id=>allowed(events.find(e=>e.id===id).audience));
    add("actor:"+id,a.name+(visibleUpdates?" "+JSON.stringify(a.resources)+(gm&&a.d20?" "+JSON.stringify(a.d20):""):""),a.audience,visibleUpdates?a.sourceIds:[a.sourceIds[0]],"actor");
  }
  for(const [id,a] of Object.entries(s.actors))for(const [key,n] of Object.entries(a.notes??{}))if(n.status==="current"&&allowed(n.audience))add("note:"+id+":"+key,n.category+": "+n.text,n.audience,n.sourceIds,"character-note");
  if(gm&&s.scene)add("scene:"+s.scene.id,JSON.stringify(s.scene),[],s.scene.sourceIds,"scene");
  if(gm)for(const [id,p] of Object.entries(s.processes??{}))if(p.status==="pending")add("process:"+id,JSON.stringify(p),[],p.sourceIds,"world-process");
  if(gm&&s.encounter){const refs=events.filter(e=>e.type.startsWith("d20.")&&e.id>=s.encounter.id).map(e=>e.id);add("encounter:"+s.encounter.id,JSON.stringify(s.encounter),[],refs,"encounter");}
  if(gm)for(const [id,c] of Object.entries(s.claims))add("claim:"+id,c.text+" [truth: "+c.truth+"]",[],c.sourceIds,"claim");
  for(const [actor,beliefs] of Object.entries(s.beliefs))if(gm||actor===view.actorId)for(const [id,b] of Object.entries(beliefs)){
    if(b.status==="forgotten")continue;
    // Opaque belief record ID avoids leaking objective claim IDs into actor packets.
    const key=gm?"belief:"+actor+":"+id:"belief:"+b.sourceIds[0];
    add(key,b.text+" [belief: "+b.status+"]",[actor],b.sourceIds,"belief");
  }
  for(const [id,e] of Object.entries(s.effects))if(allowed(e.audience))add("effect:"+id,e.text,e.audience,e.sourceIds,"effect");
  for(const [id,item] of Object.entries(s.items))if(allowed(item.audience)&&["pending","active","paused"].includes(item.status))add("item:"+id,item.text+" ["+item.status+"]",item.audience,item.sourceIds,"lifecycle",item.dependencies.map(x=>"item:"+x));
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
module.exports={contextFor};
