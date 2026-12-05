"use strict";
function need(ok, message) { if (!ok) throw new Error(message); }
function isObject(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
function buildWeakPostings(records,groups){
  const buckets=new Map(),byRecord=new Map();let memberships=0;
  for(const [relation,index] of groups)for(const [key,ids] of index){
    const unique=[...new Set(ids)].filter(id=>records.has(id));if(unique.length<2)continue;
    const bucket=relation+"#"+key;
    buckets.set(bucket,{relation,ids:unique});
    for(const id of unique){if(!byRecord.has(id))byRecord.set(id,[]);byRecord.get(id).push(bucket);memberships++;}
  }
  return {buckets,byRecord,memberships};
}
function weakNeighbors(records,seedId,scores,allowedRecords,maxPerGroup=24){
  const out=new Map(),weak=records.weakPostings;if(!weak)return out;
  for(const groupId of weak.byRecord.get(seedId)||[]){
    const group=weak.buckets.get(groupId);
    const ids=group.ids.filter(id=>id!==seedId&&allowedRecords.has(id))
      .sort((a,b)=>(scores.get(b)||0)-(scores.get(a)||0)||a.localeCompare(b)).slice(0,maxPerGroup);
    for(const id of ids){if(!out.has(id))out.set(id,new Set());out.get(id).add(group.relation);}
  }
  return out;
}
function reciprocalRankFusion(rankings,k=60){
  need(Array.isArray(rankings)&&rankings.length&&Number.isFinite(k)&&k>0,"RRF参数非法");
  const scores=new Map();
  for(const ranking of rankings){
    need(Array.isArray(ranking)&&new Set(ranking).size===ranking.length,"RRF排名重复或无效");
    ranking.forEach((id,i)=>scores.set(id,(scores.get(id)||0)+1/(k+i+1)));
  }
  return scores;
}
function overlap(a, b) {
  for (const x of a || []) if (b?.has(x)) return true;
  return false;
}
function tokenize(value) {
  const text = String(value || "").normalize("NFKC").toLowerCase();
  const out = [];
  const latin = text.match(/[a-z0-9]+(?:[-_.:][a-z0-9]+)*/g) || [];
  out.push(...latin);
  const runs = text.match(/[\u3400-\u9fff]+/g) || [];
  for (const run of runs) {
    if (run.length <= 2) out.push(run);
    else {
      out.push(run);
      for (let i = 0; i < run.length - 1; i++) out.push(run.slice(i, i + 2));
    }
  }
  return out.filter(x => x.length > 0);
}
function bm25ReferenceScores(records, query) {
  const docs = [...records.values()];
  const q = [...new Set(tokenize(query))];
  const tokenDocs = docs.map(d => tokenize(d.text));
  const avg = tokenDocs.reduce((n, x) => n + x.length, 0) / Math.max(1, tokenDocs.length);
  const df = new Map();
  for (const tokens of tokenDocs) for (const t of new Set(tokens)) df.set(t, (df.get(t) || 0) + 1);
  const scores = new Map();
  for (let i = 0; i < docs.length; i++) {
    const tokens = tokenDocs[i], tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    let score = 0;
    for (const term of q) {
      const f = tf.get(term) || 0;
      if (!f) continue;
      const n = df.get(term) || 0;
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * tokens.length / Math.max(1, avg)));
    }
    scores.set(docs[i].id, score);
  }
  return scores;
}
// Process-local derived token cache: all hits are checked against current exact
// text; postings are rebuilt from the actual visible/time-filtered record set.
const trustedLexicalCaches=new WeakSet();
function createLexicalCache(maxScopes=8){
  need(Number.isSafeInteger(maxScopes)&&maxScopes>=1&&maxScopes<=64,"检索缓存作用域上限非法");
  const scopes=new Map();
  let stats={reused:0,tokenized:0,removed:0,scopes:0};
  const cache=Object.freeze({
    score(records,query,scope){
      need(typeof scope==="string"&&scope.length>0,"检索缓存缺视角作用域");
      const old=scopes.get(scope)||new Map(),next=new Map(),df=new Map(),postings=new Map();
      let totalLength=0,reused=0,tokenized=0;
      for(const [id,d] of records){
        need(d.id===id&&typeof d.text==="string","检索记录身份或正文不符");
        let row=old.get(id);
        if(row?.text===d.text)reused++;
        else{const tokens=tokenize(d.text),tf=new Map();for(const term of tokens)tf.set(term,(tf.get(term)||0)+1);row={text:d.text,length:tokens.length,tf};tokenized++;}
        next.set(id,row);totalLength+=row.length;
        for(const [term,count] of row.tf){
          df.set(term,(df.get(term)||0)+1);
          if(!postings.has(term))postings.set(term,[]);
          postings.get(term).push([id,count,row.length]);
        }
      }
      scopes.delete(scope);scopes.set(scope,next);
      while(scopes.size>maxScopes)scopes.delete(scopes.keys().next().value);
      stats={reused,tokenized,removed:[...old.keys()].filter(id=>!next.has(id)).length,scopes:scopes.size};
      const scores=new Map([...records.keys()].map(id=>[id,0])),avg=totalLength/Math.max(1,next.size);
      // Same term order and exact BM25 arithmetic as the reference implementation.
      for(const term of new Set(tokenize(query))){
        const n=df.get(term)||0,idf=Math.log(1+(next.size-n+0.5)/(n+0.5));
        for(const [id,count,length] of postings.get(term)||[])
          scores.set(id,scores.get(id)+idf*(count*2.2)/(count+1.2*(0.25+0.75*length/Math.max(1,avg))));
      }
      return scores;
    },
    inspect(){return {...stats};},
    clear(){scopes.clear();stats={reused:0,tokenized:0,removed:0,scopes:0};}
  });
  trustedLexicalCaches.add(cache);return cache;
}
function bm25Scores(records,query,cache=null,scope="fresh"){
  if(cache!==null)need(trustedLexicalCaches.has(cache),"未经本引擎创建的检索缓存");
  return (cache||createLexicalCache(1)).score(records,query,scope);
}
function eventNumber(id) {
  const m = /^EV-(\d{4,})$/.exec(id || "");
  const n=m?Number(m[1]):null;
  return Number.isSafeInteger(n)&&n>0?n:null;
}
function retrieve(records, query, options = {}) {
  const strategy = options.strategy || "hybrid";
  need(["bm25", "hybrid","rrf"].includes(strategy), "未知检索策略");
  const temporal = options.temporal || {};
  const hasAfter=temporal.afterEventId!==undefined,hasBefore=temporal.beforeEventId!==undefined;
  const after = hasAfter ? eventNumber(temporal.afterEventId) : null;
  const before = hasBefore ? eventNumber(temporal.beforeEventId) : null;
  const temporalActive=hasAfter||hasBefore;
  need(!hasAfter||after!==null,"非法时间窗起点");
  need(!hasBefore||before!==null,"非法时间窗终点");
  need(!hasAfter||!hasBefore||after<before,"时间窗起点必须早于终点");
  const allowedRecords = new Map([...records].filter(([, record]) => {
    if(!temporalActive)return true;
    if(record.metadata.temporalSourceComplete===false)return false;
    const ids = record.metadata.eventIds || (record.metadata.eventId ? [record.metadata.eventId] : []);
    if(!ids.length)return false;
    const nums=ids.map(eventNumber);
    if(nums.some(n=>n===null))return false;
    return nums.every(n=>(after===null||n>after)&&(before===null||n<before));
  }));
  const scores = bm25Scores(allowedRecords,query,options.lexicalCache||null,options.cacheScope||"fresh");
  const explicitIds = new Set(options.entityIds || []);
  const requiredIds = new Set(options.requiredRecordIds || []);
  for (const [id, record] of allowedRecords) {
    if (explicitIds.has(id) || explicitIds.has(record.metadata.actorId) ||
        explicitIds.has(record.metadata.claimId) || explicitIds.has(record.metadata.taskId)) {
      scores.set(id, (scores.get(id) || 0) + 100);
    }
    if (requiredIds.has(id)) scores.set(id, (scores.get(id) || 0) + 1000);
  }
  const seeds = [...scores.entries()].filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).slice(0, options.seedLimit || 8);
  const graphBoost = new Map(), graphRelations=new Map();
  if (strategy !== "bm25") {
    for (const [seedId, seedScore] of seeds) {
      const seed = records.get(seedId);
      const neighbors=weakNeighbors(records,seedId,scores,allowedRecords);
      for(const id of seed?.links||[])if(allowedRecords.has(id)){
        if(!neighbors.has(id))neighbors.set(id,new Set());
        for(const type of seed.linkTypes?.[id]||[])neighbors.get(id).add(type);
      }
      for (const [linkedId,types] of neighbors) {
        const linked = records.get(linkedId);
        if (!linked) continue;
        const relationTypes = [...types];
        const relationWeight = relationTypes.reduce((n, type) => n + ({ "actor-knows-claim": 2, "backstage-claim": 2, "task-claim-source": 1.5, "shared-source-message": 1.25, "backstage-person": 1.25, "actor-profile": 1, "shared-state-path": 0.65, "explicit-task-dependency": 2.5, "explicit-task-claim": 2, "explicit-task-event": 2, "explicit-event-dependency": 2.5 }[type] || 0.5), 0);
        const boost = Math.max(0.2, Math.min(4, seedScore * 0.15 * Math.max(0.5, relationWeight)));
        graphBoost.set(linkedId, (graphBoost.get(linkedId) || 0) + boost);
        if(!graphRelations.has(linkedId))graphRelations.set(linkedId,new Set());for(const type of relationTypes)graphRelations.get(linkedId).add(type);
      }
    }
  }
  const rankPositive=map=>[...map].filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(x=>x[0]);
  const fused=strategy==="rrf"?reciprocalRankFusion([rankPositive(scores),rankPositive(graphBoost)]):null;
  const ranked = [...allowedRecords.values()].map(record => ({
    id: record.id, score: fused?(requiredIds.has(record.id)?1000:0)+(fused.get(record.id)||0)+record.priority*0.000001:
      (scores.get(record.id) || 0) + (graphBoost.get(record.id) || 0) + record.priority * 0.001,
    reason: requiredIds.has(record.id) ? "explicit-required" :
      explicitIds.has(record.id) ? "explicit-entity" :
      (graphBoost.get(record.id) || 0) > 0 ? "hybrid-graph" : "lexical-bm25",
    relations: [...(graphRelations.get(record.id)||[])].sort(),
    record
  })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return ranked;
}
const {canonical,digest,clone}=require("./integrity.cjs");
const audienceAllows=(audience,view)=>view.role==="gm"||audience.includes("public")||audience.includes(view.actorId);
function checkView(view){need(view&&["gm","actor","player"].includes(view.role)&&(view.role==="gm"||typeof view.actorId==="string"&&view.actorId),"Invalid perspective");}
function rankCandidates(input){
  const {records,events,view,query="",requiredIds=[],temporal={},strategy="hybrid",lexicalCache=null,entityIds=[]}=input;
  checkView(view);
  need(Array.isArray(records)&&Array.isArray(events)&&Array.isArray(requiredIds)&&new Set(requiredIds).size===requiredIds.length,"Invalid records/events/required IDs");
  const byId=new Map(events.map(e=>[e.id,e]));need(byId.size===events.length,"Duplicate event ID");
  function sources(row){
    if(!Array.isArray(row.sourceIds)||!row.sourceIds.length)return null;
    const found=new Map(), visiting=new Set();
    function walk(id){
      if(visiting.has(id))return false;if(found.has(id))return true;
      const e=byId.get(id);if(!e||!Array.isArray(e.audience)||!audienceAllows(e.audience,view)||!Array.isArray(e.sources))return false;
      visiting.add(id);for(const s of e.sources)if(!walk(s))return false;
      visiting.delete(id);found.set(id,e.hash);return true;
    }
    return row.sourceIds.every(walk)?[...found].map(([id,hash])=>({id,hash})):null;
  }
  const filtered=new Map(),ids=new Set();
  for(const r of records){
    need(typeof r.id==="string"&&r.id&&!ids.has(r.id)&&typeof r.text==="string"&&Array.isArray(r.audience),"Invalid or duplicate record");ids.add(r.id);
    if(!audienceAllows(r.audience,view))continue;
    const refs=sources(r);if(!refs)continue;
    filtered.set(r.id,{id:r.id,text:r.text,kind:r.kind||"memory",priority:0,links:r.links||[],linkTypes:r.linkTypes||{},metadata:{...r.metadata,eventIds:refs.map(x=>x.id),temporalSourceComplete:true},requiredDependencies:r.requiredDependencies||[],sourceRefs:refs});
  }
  const postings=new Map();for(const [id,r] of filtered)for(const source of r.sourceRefs){if(!postings.has(source.id))postings.set(source.id,[]);postings.get(source.id).push(id);}
  filtered.weakPostings=buildWeakPostings(filtered,[["shared-source",postings]]);
  const ranking=retrieve(filtered,query,{strategy,temporal,requiredRecordIds:requiredIds,entityIds,lexicalCache,cacheScope:canonical(view)});
  need(requiredIds.every(id=>ranking.some(r=>r.id===id)),"Required context unavailable in permitted perspective or time window");return ranking;
}
function requiredClosure(ranking,initial){
  const byId=new Map(ranking.map(r=>[r.id,r])),ids=new Set(initial),queue=[...ids];
  for(let i=0;i<queue.length;i++){const row=byId.get(queue[i]);need(row,"Required dependency absent from permitted perspective or time window: "+queue[i]);need(Array.isArray(row.record.requiredDependencies),"Invalid dependency list");for(const dep of row.record.requiredDependencies)if(!ids.has(dep)){ids.add(dep);queue.push(dep);}}
  return [...ids];
}
function buildPacket(input){
  const {view,requiredIds:initialRequired=[],maxRecords=40,maxCharacters=24000,maxTokens,tokenCounter,semanticRanking=null}=input;
  need(Number.isSafeInteger(maxRecords)&&maxRecords>=0&&Number.isSafeInteger(maxCharacters)&&maxCharacters>=0,"Invalid packet budget");
  if(maxTokens!==undefined)need(Number.isSafeInteger(maxTokens)&&maxTokens>=0,"Invalid token budget");
  let ranking=rankCandidates(input);const requiredIds=requiredClosure(ranking,initialRequired);
  if(semanticRanking!==null){
    need(Array.isArray(semanticRanking)&&new Set(semanticRanking).size===semanticRanking.length&&semanticRanking.every(id=>ranking.some(r=>r.id===id)),"Semantic ranking contains unavailable records");
    const fused=reciprocalRankFusion([ranking.filter(r=>r.score>0).map(r=>r.id),semanticRanking]);
    ranking=ranking.map(r=>({...r,score:(requiredIds.includes(r.id)?1000:0)+(fused.get(r.id)||0)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  }
  const mandatory=requiredIds.map(id=>ranking.find(x=>x.id===id));
  need(mandatory.every(Boolean),"Required context unavailable in permitted perspective or time window");
  const selected=[...mandatory];
  const render=rows=>canonical(rows.map(({record:r})=>({id:r.id,text:r.text,kind:r.kind,sourceRefs:r.sourceRefs})));
  const count=s=>{const n=tokenCounter(s);need(Number.isSafeInteger(n)&&n>=0,"Invalid tokenizer result");return n};
  let body=render(selected),tokens=typeof tokenCounter==="function"?count(body):null;
  const overflow=selected.length>maxRecords||body.length>maxCharacters||(maxTokens!==undefined&&tokens!==null&&tokens>maxTokens);
  if(!overflow&&!(maxTokens!==undefined&&tokens===null)){
    for(const row of ranking){
      if(requiredIds.includes(row.id)||row.score<=0||selected.length>=maxRecords)continue;
      const candidate=render([...selected,row]),n=typeof tokenCounter==="function"?count(candidate):null;
      if(candidate.length<=maxCharacters&&(maxTokens===undefined||n<=maxTokens)){selected.push(row);body=candidate;tokens=n;}
    }
  }
  return {status:overflow?"mandatory-overflow":maxTokens!==undefined&&tokens===null?"tokenizer-unavailable":"ready",view:clone(view),text:body,digest:digest(body),selectedIds:selected.map(r=>r.id),characters:body.length,tokens};
}
module.exports={tokenize,bm25ReferenceScores,createLexicalCache,bm25Scores,buildWeakPostings,reciprocalRankFusion,retrieve,rankCandidates,requiredClosure,buildPacket,audienceAllows};
