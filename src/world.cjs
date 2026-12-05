"use strict";
const {need,clone,canonical,isObject}=require("./integrity.cjs");
const own=(o,k)=>Object.hasOwn(o,k);
const id=x=>typeof x==="string"&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype","public","gm"].includes(x);
const txt=x=>typeof x==="string"&&x.trim().length>0;
const int=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
function exact(o,keys){need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected fields: "+keys);}
function actor(s,key){need(id(key)&&own(s.actors,key),"Unknown actor");return s.actors[key];}
function scheduled(s){const rows=Object.values(s.processes??{}).filter(x=>x.status==="pending").sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));return {now:s.clock,due:rows.filter(x=>x.at<=s.clock),nextAt:rows.find(x=>x.at>s.clock)?.at??null};}
function checkClock(before,after,e){
  if(after.clock===before.clock)return;
  const r=scheduled(before);need(!r.due.length,"Resolve due world process before advancing time");
  const combatTick=e.type==="d20.combat"&&e.payload.operation.kind==="advance"&&after.clock-before.clock===6;
  need(r.nextAt===null||after.clock<=r.nextAt||combatTick,"Cannot cross an unresolved world-process boundary");
}
function tick(s,seconds){need(int(seconds,1)&&int(s.clock+seconds),"Invalid elapsed time");s.clock+=seconds;for(const [key,e] of Object.entries(s.effects))if(e.expiresAt!==null&&e.expiresAt<=s.clock)delete s.effects[key];}
function zone(s,key){need(id(key)&&s.scene&&own(s.scene.zones,key),"Unknown scene zone");}
function pathKey(from,to,mode){return JSON.stringify([from,to,mode]);}
function route(s,r){
  exact(r,"from,to,mode,distance,cost,basis");zone(s,r.from);zone(s,r.to);
  need(r.from!==r.to&&id(r.mode)&&int(r.distance,1)&&int(r.cost,r.distance)&&txt(r.basis),"Invalid directed path");
  return pathKey(r.from,r.to,r.mode);
}
function addZone(s,z){exact(z,"id,name,basis");need(id(z.id)&&txt(z.name)&&txt(z.basis)&&!own(s.scene.zones,z.id),"Invalid or duplicate zone");s.scene.zones[z.id]=clone(z);}
function registeredRoute(s,actorId,destination,mode){
  need(s.scene&&own(s.scene.positions,actorId),"Actor has no established position");
  const from=s.scene.positions[actorId],key=pathKey(from,destination,mode);
  need(own(s.scene.paths,key),"No registered directed route");
  return s.scene.paths[key];
}
function apply(s,e){
  const p=e.payload,a=e.audience;
  if(e.type!=="world.actor-note")need(a.length===0,"World mechanics are GM-only; disclose observations separately");
  switch(e.type){
    case "world.schedule":{
      exact(p,"id,text,at,condition,actors");need(id(p.id)&&!own(s.processes??{},p.id)&&txt(p.text)&&int(p.at,s.clock)&&txt(p.condition)&&unique(p.actors)&&p.actors.every(x=>own(s.actors,x)),"Invalid scheduled process");
      s.processes??={};s.processes[p.id]={...clone(p),status:"pending",sourceIds:[e.id]};break;}
    case "world.resolve":{
      exact(p,"id,action,evidence,nextAt");const row=s.processes?.[p.id];need(id(p.id)&&row?.status==="pending"&&["resolve","cancel","reschedule"].includes(p.action)&&txt(p.evidence),"Invalid process resolution");
      if(p.action==="reschedule"){need(int(p.nextAt,s.clock+1),"New due time must be future");row.at=p.nextAt;}
      else{need(p.nextAt===null&&(p.action==="cancel"||row.at<=s.clock),"Resolution is not due");row.status=p.action==="cancel"?"cancelled":"resolved";}
      row.sourceIds.push(e.id);row.evidence=p.evidence;break;}
    case "world.scene":{
      exact(p,"id,name,zones,paths,positions");need(!s.scene&&!s.encounter&&id(p.id)&&txt(p.name)&&Array.isArray(p.zones)&&p.zones.length&&Array.isArray(p.paths)&&isObject(p.positions),"Invalid scene");
      s.scene={id:p.id,name:p.name,zones:{},paths:{},positions:{},sourceIds:[e.id]};
      for(const z of p.zones)addZone(s,z);
      for(const r of p.paths){const key=route(s,r);need(!own(s.scene.paths,key),"Duplicate path");s.scene.paths[key]=clone(r);}
      for(const [actorId,z] of Object.entries(p.positions)){actor(s,actorId);zone(s,z);s.scene.positions[actorId]=z;}break;}
    case "world.scene-extend":{
      exact(p,"zones,paths");need(s.scene&&Array.isArray(p.zones)&&Array.isArray(p.paths)&&p.zones.length+p.paths.length>0,"Empty scene extension");
      for(const z of p.zones)addZone(s,z);for(const r of p.paths){const key=route(s,r);need(!own(s.scene.paths,key),"Cannot silently replace a path");s.scene.paths[key]=clone(r);}s.scene.sourceIds.push(e.id);break;}
    case "world.path-change":{
      exact(p,"from,to,mode,replacement,basis");need(s.scene&&txt(p.basis),"Path change needs basis");const key=pathKey(p.from,p.to,p.mode);need(own(s.scene.paths,key),"Unknown path");
      if(p.replacement===null)delete s.scene.paths[key];else{need(route(s,p.replacement)===key&&canonical(p.replacement)!==canonical(s.scene.paths[key]),"Invalid path replacement");s.scene.paths[key]=clone(p.replacement);}
      s.scene.sourceIds.push(e.id);break;}
    case "world.place":{
      exact(p,"actorId,zone,basis");need(s.scene&&txt(p.basis),"No active scene or basis");actor(s,p.actorId);
      need(!s.encounter?.participants.some(x=>x.id===p.actorId),"Cannot teleport an encounter participant");
      if(p.zone===null){need(own(s.scene.positions,p.actorId),"Actor not present");delete s.scene.positions[p.actorId];}
      else{zone(s,p.zone);need(!own(s.scene.positions,p.actorId),"Already present; use a route");s.scene.positions[p.actorId]=p.zone;}
      s.scene.sourceIds.push(e.id);break;}
    case "world.move":{
      exact(p,"actorId,destination,mode,elapsedSeconds,basis");need(!s.encounter&&txt(p.basis),"Use canonical encounter movement in combat");const a=actor(s,p.actorId),r=registeredRoute(s,p.actorId,p.destination,p.mode);
      need(a.d20&&a.resources.hp.current>0&&!a.d20.rest&&own(a.d20.speeds,r.mode)&&a.d20.speeds[r.mode]>0,"No established usable movement ability");
      tick(s,p.elapsedSeconds);s.scene.positions[p.actorId]=p.destination;s.scene.sourceIds.push(e.id);break;}
    case "world.scene-close":
      exact(p,"basis");need(s.scene&&!s.encounter&&txt(p.basis),"Cannot close active encounter scene");delete s.scene;break;
    case "world.actor-note":{
      exact(p,"actorId,id,category,text,status,basis");const a=actor(s,p.actorId);
      need(id(p.id)&&["identity","history","value","relationship","motive","plan","condition"].includes(p.category)&&txt(p.text)&&txt(p.basis)&&["current","retired"].includes(p.status)&&(e.audience.length===0||canonical(e.audience)===canonical([p.actorId])),"Invalid scoped actor note");
      a.notes??={};const old=a.notes[p.id];
      need(old?old.category===p.category&&canonical(old.audience)===canonical(e.audience):p.status==="current","Note revisions cannot change category/audience; retired note requires original");
      a.notes[p.id]={category:p.category,text:p.text,status:p.status,audience:e.audience,revision:(old?.revision??0)+1,sourceIds:[...(old?.sourceIds??[]),e.id]};break;}
    default:throw Error("Unknown world operation "+e.type);
  }
  return s;
}
function prepareCombatMove(s,q,e){
  const position=s.scene?.positions;
  if(q.kind!=="move"||!position||!own(position,q.actorId)){need(!own(q,"destination"),"Destination requires registered scene position");return q;}
  need(own(q,"destination"),"Placed actor movement must follow registered route");
  const r=registeredRoute(s,q.actorId,q.destination,q.mode);need(r.cost===q.cost,"Movement cost differs from registered route");
  const {destination,...combat}=q;s.scene.positions[q.actorId]=destination;s.scene.sourceIds.push(e.id);return combat;
}
module.exports={apply,scheduled,checkClock,prepareCombatMove};
