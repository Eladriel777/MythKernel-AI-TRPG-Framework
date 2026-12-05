"use strict";
const {need,clone,canonical,digest,isObject,gitBlobShaPortable}=require("./integrity.cjs");
const k=require("./kernel.cjs");
const nonempty=s=>typeof s==="string"&&s.trim().length>0;
const exact=(o,keys)=>need(isObject(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(","),"Invalid fields: "+keys);
function validateSide(rows){
  need(Array.isArray(rows),"Invalid side history");let previous=null;
  for(const [i,row] of rows.entries()){
    exact(row,"number,kind,input,reply,relatedHead,previous,hash");
    need(row.number===i+1&&["discussion","clarification","calibration","correction"].includes(row.kind)&&nonempty(row.input)&&nonempty(row.reply)&&row.previous===previous&&(row.relatedHead===null||/^[0-9a-f]{40}$/.test(row.relatedHead)),"Invalid side exchange");
    const {hash,...body}=row;need(hash===digest(body),"Side history hash mismatch");previous=hash;
  }
  return rows;
}
function appendSide(rows,exchange,head){
  validateSide(rows);exact(exchange,"kind,input,reply");
  const body={...clone(exchange),number:rows.length+1,relatedHead:head,previous:rows.at(-1)?.hash??null};
  const next=[...clone(rows),{...body,hash:digest(body)}];validateSide(next);return next;
}
// Exact ordered chunks; no text is dropped, including line endings or oversize
// lines. Chunk size is a UTF-16 character count, not a token estimate.
function splitText(text,maxCharacters=12000){
  need(typeof text==="string"&&Number.isSafeInteger(maxCharacters)&&maxCharacters>=2,"Invalid split limit");
  const chunks=[];let start=0;
  while(start<text.length){
    let end=Math.min(text.length,start+maxCharacters);
    if(end<text.length&&/^[\uDC00-\uDFFF]$/.test(text[end])&&/^[\uD800-\uDBFF]$/.test(text[end-1]))end--;
    chunks.push(text.slice(start,end));start=end;
  }
  return chunks.length?chunks:[""];
}
function prepareRecovery(doc,request,registry){
  const {expectedHead,expectedRevision,session,mode="full",recentTurns=4,requiredTurns=[],requiredSide=[],requiredSources=[],maxCharacters=12000,unknownCritical=[],conflicts=[]}=request;
  need(nonempty(session)&&doc.log.head===expectedHead&&doc.revision===expectedRevision,"Recovery is not bound to current trusted head and revision");
  need(["full","practical"].includes(mode)&&Number.isSafeInteger(recentTurns)&&recentTurns>=1&&Array.isArray(requiredTurns)&&Array.isArray(requiredSide)&&Array.isArray(requiredSources)&&Array.isArray(unknownCritical)&&Array.isArray(conflicts),"Invalid recovery scope");
  const replay=k.recovery(doc.log,expectedHead),side=validateSide(doc.side??[]);
  need(side.every(x=>x.relatedHead===null||doc.log.turns.some(t=>t.hash===x.relatedHead)),"Side record points outside confirmed history");
  const select=(rows,required)=>{
    need(required.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=rows.length),"Unknown required history number");
    return rows.filter(x=>mode==="full"||required.includes(x.number)||x.number>rows.length-recentTurns);
  };
  const units=[],seen=new Set();
  function add(id,text,kind){
    need(!seen.has(id),"Duplicate recovery source");seen.add(id);
    const parts=splitText(text,maxCharacters);
    parts.forEach((part,i)=>units.push({id:id+"#"+(i+1),kind,part:i+1,totalParts:parts.length,text:part,contentDigest:gitBlobShaPortable(part)}));
  }
  add("canonical-state",canonical(replay.state),"state");
  if(doc.pending!==null)add("pending",canonical(doc.pending),"pending");
  for(const turn of select(doc.log.turns,requiredTurns))add("turn:"+turn.number,canonical(turn),"game-history");
  for(const row of select(side,requiredSide))add("side:"+row.number,canonical(row),"side-history");
  for(const ref of requiredSources){
    need(registry&&typeof registry.read==="function"&&registry.verify(ref)===true,"Required rule/GM source unavailable");
    const s=registry.read(ref.id,ref.locator);
    need(canonical(s.reference)===canonical(ref)&&gitBlobShaPortable(s.text)===ref.contentDigest,"Required source mismatch");
    add("source:"+canonical([ref.id,ref.locator]),s.text,"source");
  }
  const blockers=[...unknownCritical.map(x=>"unknown:"+x),...conflicts.map(x=>"conflict:"+x)];
  const body={schemaVersion:1,session,mode,head:expectedHead,revision:expectedRevision,stateDigest:replay.stateDigest,pendingDigest:digest(doc.pending),sideHead:side.at(-1)?.hash??null,history:{selectedTurns:select(doc.log.turns,requiredTurns).map(x=>x.number),totalTurns:doc.log.turns.length,selectedSide:select(side,requiredSide).map(x=>x.number),totalSide:side.length},units:units.map(({text,...meta})=>meta),blockers};
  return {manifest:{...body,digest:digest(body)},units,decision:blockers.length?"BLOCK":"READY_FOR_DELIVERY",scope:"Verified structural recovery; no claim of comprehension or permission"};
}
function verifyRecovery(plan,delivered){
  const {digest:hash,...body}=plan.manifest;
  need(hash===digest(body)&&plan.decision==="READY_FOR_DELIVERY"&&!body.blockers.length,"Recovery plan blocked or changed");
  need(Array.isArray(delivered)&&delivered.length===body.units.length,"Incomplete delivery");
  for(const [i,row] of delivered.entries()){
    const expected=body.units[i];need(row.id===expected.id&&typeof row.text==="string"&&gitBlobShaPortable(row.text)===expected.contentDigest,"Missing, reordered or modified delivery unit");
  }
  return {manifestDigest:hash,session:body.session,head:body.head,revision:body.revision,pendingDigest:body.pendingDigest,status:"STRUCTURAL_MATCH",comprehension:"NOT_ESTABLISHED"};
}
module.exports={validateSide,appendSide,splitText,prepareRecovery,verifyRecovery};
