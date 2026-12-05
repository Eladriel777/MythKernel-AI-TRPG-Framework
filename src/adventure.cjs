"use strict";
const {need,clone,canonical,isObject,gitBlobShaPortable}=require("./integrity.cjs");
const txt=x=>typeof x==="string"&&x.trim().length>0;
const id=x=>txt(x)&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","constructor","prototype","global"].includes(x);
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length;
const states=["untriggered","pending","repair","offered","resolved","bypassed","not-applicable"];
const closed=new Set(["resolved","bypassed","not-applicable"]);
function exact(o,keys){need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Unexpected adventure fields: "+keys);}
function ref(r){exact(r,"id,locator,contentDigest");need(txt(r.id)&&txt(r.locator)&&/^[a-f0-9]{40,64}$/.test(r.contentDigest),"Invalid source reference");}
function uniqueRefs(rows){const map=new Map();for(const r of rows){ref(r);map.set(canonical(r),r);}return [...map.values()];}
function hasRef(ctx,r){return ctx.sources.some(x=>canonical(x)===canonical(r));}
function validateManifest(m){
  exact(m,"id,version,phases,initialPhase,ruleSources,items");
  need(id(m.id)&&txt(m.version)&&unique(m.phases)&&m.phases.length&&m.phases.every(id)&&m.phases.includes(m.initialPhase)&&Array.isArray(m.ruleSources)&&m.ruleSources.length&&Array.isArray(m.items)&&m.items.length&&unique(m.items.map(x=>x.id)),"Invalid adventure manifest");
  uniqueRefs(m.ruleSources);
  for(const x of m.items){exact(x,"id,phase,kind,condition,source,initial");need(id(x.id)&&(x.phase==="global"||m.phases.includes(x.phase))&&["required","conditional","reference"].includes(x.kind)&&txt(x.condition)&&["untriggered","pending","repair"].includes(x.initial),"Invalid adventure item");ref(x.source);}
  return m;
}
function plan(state,{targetPhase,extraIds=[],finish=false}={}){
  const a=state.adventure;if(!a||a.finished)return null;
  const m=a.manifest;targetPhase??=a.phase;
  need(m.phases.includes(targetPhase)&&unique(extraIds)&&extraIds.every(id=>m.items.some(x=>x.id===id))&&typeof finish==="boolean","Invalid adventure review scope");
  if(finish)need(targetPhase===m.phases.at(-1),"Adventure ending requires final phase");
  const items=m.items.filter(x=>finish||x.phase==="global"||x.phase===a.phase||x.phase===targetPhase||a.progress[x.id].status==="repair"||extraIds.includes(x.id));
  return {phase:a.phase,targetPhase,finish,items:items.map(x=>({...clone(x),current:clone(a.progress[x.id])})),references:uniqueRefs([...m.ruleSources,...items.map(x=>x.source)])};
}
function apply(s,e,ctx){
  const p=e.payload;need(e.audience.length===0,"Adventure state is GM-only");
  if(e.type==="adventure.install"){
    exact(p,"manifest,reference");need(!s.adventure,"Adventure already installed");validateManifest(p.manifest);ref(p.reference);
    need(p.reference.contentDigest===gitBlobShaPortable(canonical(p.manifest))&&hasRef(ctx,p.reference),"Manifest content is not bound to a declared source");
    s.adventure={manifest:clone(p.manifest),manifestReference:clone(p.reference),phase:p.manifest.initialPhase,finished:false,progress:Object.fromEntries(p.manifest.items.map(x=>[x.id,{status:x.initial,basis:x.condition,next:x.condition,updatedBy:e.id}])),lastReview:null};return s;
  }
  need(e.type==="adventure.review","Unknown adventure event");
  exact(p,"targetPhase,extraIds,finish,unchanged,updates,reason");
  const a=s.adventure,q=plan(s,p);need(q&&txt(p.reason)&&unique(p.unchanged)&&Array.isArray(p.updates)&&unique(p.updates.map(x=>x.id)),"Missing adventure review");
  need(q.references.every(r=>hasRef(ctx,r)),"Required rule/adventure source missing");
  const ids=[...p.unchanged,...p.updates.map(x=>x.id)];need(unique(ids)&&canonical(ids.slice().sort())===canonical(q.items.map(x=>x.id).sort()),"Adventure review omitted or repeated an item");
  for(const row of p.updates){
    exact(row,"id,status,basis,next,evidenceEvents,playerExcerpt,correction,adaptation");
    const item=q.items.find(x=>x.id===row.id),previous=a.progress[row.id];
    need(states.includes(row.status)&&txt(row.basis)&&typeof row.next==="string"&&unique(row.evidenceEvents)&&row.evidenceEvents.every(id=>ctx.history.slice(ctx.startIndex).some(x=>x.id===id)&&e.sources.includes(id)),"Invalid adventure review evidence");
    if(!closed.has(row.status))need(txt(row.next),"Open opportunity needs next condition");
    if(previous.status==="repair")need(["repair","offered","resolved","bypassed"].includes(row.status),"Known omission cannot disappear");
    if(closed.has(previous.status)&&previous.status!==row.status||previous.status==="offered"&&["untriggered","pending","not-applicable"].includes(row.status))need(txt(row.correction)&&row.evidenceEvents.length,"Reopening needs corrective evidence");
    else need(row.correction===null||txt(row.correction),"Invalid correction");
    if(previous.status!==row.status&&["offered","resolved","bypassed"].includes(row.status))need(row.evidenceEvents.length,"Opportunity change needs actual event");
    if(row.status==="bypassed"&&previous.status!==row.status)need(txt(row.playerExcerpt)&&ctx.input.includes(row.playerExcerpt),"Player bypass requires actual player input");
    else need(row.playerExcerpt===null||txt(row.playerExcerpt),"Invalid player excerpt");
    if(row.status==="not-applicable")need(item.kind!=="required"&&txt(row.next),"Required opportunity cannot become not applicable");
    if(row.adaptation!==null){
      const ad=row.adaptation;exact(ad,"kind,original,change,reason,impact,playerExcerpt");
      need(["rules-version","party","established-history","player-authorized"].includes(ad.kind)&&[ad.original,ad.change,ad.reason,ad.impact].every(txt)&&row.evidenceEvents.length,"Adaptation needs source comparison and event");
      if(ad.kind==="player-authorized")need(txt(ad.playerExcerpt)&&ctx.input.includes(ad.playerExcerpt),"Adaptation lacks actual authorization excerpt");
    }
    a.progress[row.id]={status:row.status,basis:row.basis,next:row.next,updatedBy:e.id};
  }
  if(a.phase!==q.targetPhase||q.finish)for(const item of a.manifest.items.filter(x=>x.kind==="required"&&(x.phase===a.phase||q.finish)))need((q.finish?["resolved","bypassed"]:["offered","resolved","bypassed"]).includes(a.progress[item.id].status),"Required opportunity not yet accounted for: "+item.id);
  if(q.finish)for(const item of a.manifest.items.filter(x=>x.kind!=="reference"))need(closed.has(a.progress[item.id].status),"Unresolved adventure branch: "+item.id);
  a.phase=q.targetPhase;a.finished=q.finish;a.lastReview=e.id;return s;
}
function checkTurn(before,after,events){
  if(before.adventure?.finished)return;
  if(before.adventure||after.adventure){
    const rows=events.filter(e=>e.type==="adventure.review");
    need(rows.length===1&&events.at(-2)?.id===rows[0].id,"Active adventure requires one final coverage review per confirmed turn");
  }
}
module.exports={validateManifest,plan,apply,checkTurn};
