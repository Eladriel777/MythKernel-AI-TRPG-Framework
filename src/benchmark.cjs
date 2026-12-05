"use strict";
const {need,isObject,canonical}=require("./integrity.cjs");
const {calculateUsageCost}=require("./evaluation.cjs");
// Node crypto is loaded only by experiment functions that hash raw artifacts.
const crypto={createHash(...args){return require("node:crypto").createHash(...args);}};
function parseCostDecimal(value,label){
  const raw=typeof value==="number"&&Number.isFinite(value)&&value>=0?String(value):typeof value==="string"?value:null;
  const m=raw!==null&&raw.length<=1024?raw.match(/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/):null;
  const exp=m?Number(m[3]||0):NaN;
  need(m&&Number.isSafeInteger(exp)&&Math.abs(exp)<=400,label);
  const frac=m[2]||"";
  let units=BigInt(m[1]+frac),scale=frac.length-exp;
  if(scale<0){units*=10n**BigInt(-scale);scale=0;}
  return {units,scale};
}
function addCostDecimals(a,b){
  const scale=Math.max(a.scale,b.scale);
  return {units:a.units*10n**BigInt(scale-a.scale)+b.units*10n**BigInt(scale-b.scale),scale};
}
function costDecimalText(a){
  if(a.units===0n)return "0";
  let s=a.units.toString(),scale=a.scale;
  if(!scale)return s;
  s=s.padStart(scale+1,"0");
  return (s.slice(0,-scale)+"."+s.slice(-scale)).replace(/0+$/,"").replace(/\.$/,"");
}
function auditBehaviorCoverage(cases,observations,variants=["base","variant"]){
  need(Array.isArray(cases)&&cases.length&&Array.isArray(observations)&&Array.isArray(variants)&&variants.length,"行为覆盖输入非法");
  const caseIds=cases.map(x=>x.id);need(caseIds.every(x=>typeof x==="string"&&x)&&new Set(caseIds).size===caseIds.length,"案例ID重复或非法");
  need(variants.every(x=>typeof x==="string"&&x)&&new Set(variants).size===variants.length,"变体定义重复或非法");
  const groups=new Map(),seen=new Set();
  for(const row of observations){
    need(caseIds.includes(row.caseId)&&variants.includes(row.variant)&&["modelId","conditionId","reviewerId","runId"].every(k=>typeof row[k]==="string"&&row[k]),"行为覆盖行身份非法");
    const groupKey=JSON.stringify([row.modelId,row.conditionId,row.reviewerId,row.runId]);
    const key=groupKey+":"+JSON.stringify([row.caseId,row.variant]);need(!seen.has(key),"行为覆盖重复案例/变体");seen.add(key);
    if(!groups.has(groupKey))groups.set(groupKey,new Set());groups.get(groupKey).add(JSON.stringify([row.caseId,row.variant]));
  }
  const expected=new Set(caseIds.flatMap(id=>variants.map(v=>JSON.stringify([id,v]))));
  const rows=[...groups].map(([key,actual])=>{
    const missing=[...expected].filter(x=>!actual.has(x)).sort(),unexpected=[...actual].filter(x=>!expected.has(x)).sort();
    const [modelId,conditionId,reviewerId,runId]=JSON.parse(key);
    return {modelId,conditionId,reviewerId,runId,expectedRows:expected.size,observedRows:actual.size,
      missingPairs:missing,unexpectedPairs:unexpected,complete:missing.length===0&&unexpected.length===0};
  });
  return {expectedVariants:variants.slice(),expectedRows:expected.size,groups:rows,
    complete:rows.length>0&&rows.every(x=>x.complete),
    scope:"structural coverage only; no proof of independent blind administration or reviewer identity"};
}
function evaluateBehaviorObservations(cases,observations){
  need(Array.isArray(cases)&&cases.length&&Array.isArray(observations),"主持评价缺案例或观察");
  const ids=new Set(cases.map(x=>x.id)),seen=new Set(),rows=[];
  need(ids.size===cases.length,"主持案例ID重复");
  for(const row of observations){
    need(ids.has(row.caseId)&&["base","variant"].includes(row.variant)&&typeof row.runId==="string"&&row.runId&&typeof row.reviewerId==="string"&&row.reviewerId&&
      typeof row.conditionId==="string"&&row.conditionId&&typeof row.modelId==="string"&&row.modelId&&/^[0-9a-f]{64}$/.test(row.outputSha256||"")&&
      Array.isArray(row.criticalErrors)&&Array.isArray(row.evidence)&&row.evidence.length>0&&row.evidence.every(x=>typeof x==="string"&&x.trim()),"主持观察缺实际来源、角色或输出指纹");
    need(["judgment","execution","naturalness"].every(k=>Number.isSafeInteger(row[k])&&row[k]>=0&&row[k]<=2),"主持分维评价越界");
    const key=JSON.stringify([row.modelId,row.conditionId,row.runId,row.reviewerId,row.caseId,row.variant]);need(!seen.has(key),"主持观察重复");seen.add(key);
    rows.push({...row,criticalPass:row.criticalErrors.length===0});
  }
  const coverage=auditBehaviorCoverage(cases,rows);
  const groups=new Map();
  for(const row of rows){const key=JSON.stringify([row.modelId,row.conditionId,row.reviewerId,row.runId]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  return {rows,coverage,summaries:[...groups].map(([key,rs])=>{
    const [modelId,conditionId,reviewerId,runId]=JSON.parse(key);
    const coverageRow=coverage.groups.find(x=>x.modelId===modelId&&x.conditionId===conditionId&&x.reviewerId===reviewerId&&x.runId===runId);
    return {modelId,conditionId,reviewerId,runId,observed:rs.length,distinctVariants:new Set(rs.map(x=>JSON.stringify([x.caseId,x.variant]))).size,
      expectedVariants:coverage.expectedRows,coverageComplete:coverageRow?.complete??false,
      meanJudgment:average(rs.map(x=>x.judgment)),meanExecution:average(rs.map(x=>x.execution)),meanNaturalness:average(rs.map(x=>x.naturalness)),
      criticalFailures:rs.filter(x=>!x.criticalPass).length};
  }),scope:"reviewer-supplied observations; output SHA and evidence fields do not prove independent reviewer or semantic correctness"};
}


/* Predeclared independent-model experiment matrix. The public packet contains
 * only the scenario and the caller's frozen condition, never the case rubric.
 * Transport/identity/isolation must be attested by an independent host.
 */
function planIndependentTrials(input){
  const {head,experimentId,cases,conditions,repeats,kind}=input;
  const nonempty=x=>typeof x==="string"&&x.trim().length>0;
  const contractVersion=input.contractVersion??1;
  need([1,2].includes(contractVersion),"未知独立试验输入契约");
  const hash=x=>crypto.createHash("sha256").update(x,"utf8").digest("hex");
  need(/^[0-9a-f]{40}$/.test(head||"")&&nonempty(experimentId)&&["engineering","dm-behavior"].includes(kind),"试验版本或类型非法");
  need(Array.isArray(cases)&&cases.length&&cases.every(c=>nonempty(c.id)&&nonempty(c.scenario)&&(kind!=="dm-behavior"||nonempty(c.variant)))&&new Set(cases.map(c=>c.id)).size===cases.length,"试验案例非法或重复");
  need(Array.isArray(conditions)&&conditions.length&&conditions.every(c=>["id","modelId","modelVersion","promptVersion","prompt"].every(k=>nonempty(c[k])))&&new Set(conditions.map(c=>c.id)).size===conditions.length,"试验条件缺固定模型/提示或重复");
  if(contractVersion===2)for(const c of conditions){
    const d=c.delivery;
    need(isObject(d)&&["scenario-only","fixed-context","interactive-native"].includes(d.mode)&&Object.keys(d).every(k=>["mode","contextText"].includes(k)),"试验须显式固定输入交付模式");
    need(d.mode==="fixed-context"?nonempty(d.contextText)&&d.contextText.length<=1000000:d.contextText===undefined,"试验上下文原件与交付模式不符");
  }
  need(Number.isSafeInteger(repeats)&&repeats>=1&&repeats<=100,"试验重复数非法");
  const variants=kind==="dm-behavior"?["base","variant"]:["base"];
  need(cases.length*conditions.length*repeats*variants.length<=10000,"试验矩阵超过上限");
  const trials=[];
  for(const c of cases)for(const variant of variants)for(const condition of conditions)for(let repetition=1;repetition<=repeats;repetition++){
    const packet={schemaVersion:1,head,experimentId,kind,caseId:c.id,variant,conditionId:condition.id,modelId:condition.modelId,modelVersion:condition.modelVersion,promptVersion:condition.promptVersion,repetition,prompt:condition.prompt,scenario:variant==="base"?c.scenario:c.variant};
    if(contractVersion===2){
      packet.schemaVersion=2;packet.deliveryMode=condition.delivery.mode;
      const initial={prompt:packet.prompt,scenario:packet.scenario,...(condition.delivery.mode==="fixed-context"?{context:condition.delivery.contextText}:{})};
      packet.initialInputText=JSON.stringify(initial);
      packet.initialInputSha256=hash(packet.initialInputText);
    }
    const requestText=JSON.stringify(packet),requestSha256=hash(requestText);
    trials.push({trialId:requestSha256,requestSha256,requestText,caseId:c.id,variant,conditionId:condition.id,modelId:condition.modelId,repetition,
      ...(contractVersion===2?{deliveryMode:packet.deliveryMode,initialInputText:packet.initialInputText,initialInputSha256:packet.initialInputSha256}:{})});
  }
  return {schemaVersion:contractVersion,head,experimentId,kind,repeats,trials,expectedCount:trials.length,scope:"PREREGISTERED_MATRIX_ONLY; no proof of isolation, actual delivery or model execution"};
}
function auditIndependentTrialArtifacts(input,artifacts){
  const plan=planIndependentTrials(input),expected=new Map(plan.trials.map(t=>[t.trialId,t])),byId=new Map(),executionIds=new Set(),transportIds=new Set();
  const sha=x=>crypto.createHash("sha256").update(x,"utf8").digest("hex");
  need(Array.isArray(artifacts),"试验原件须为数组");
  for(const a of artifacts){
    need(isObject(a)&&expected.has(a.trialId)&&!byId.has(a.trialId),"未知或重复试验原件");
    const trial=expected.get(a.trialId);
    need(typeof a.requestText==="string"&&a.requestText===trial.requestText&&sha(a.requestText)===trial.requestSha256,"实际请求原件与预注册不符");
    need(typeof a.executionId==="string"&&a.executionId.trim()&&!executionIds.has(a.executionId),"执行ID缺失或重复");
    need(["completed","failed"].includes(a.status),"试验执行状态非法");
    if(a.status==="completed"){
      need(typeof a.outputText==="string"&&a.outputText.trim()&&a.outputSha256===sha(a.outputText),"实际输出原件与摘要不符");
    }else{
      need(typeof a.failureReason==="string"&&a.failureReason.trim(),"失败试验缺原因");
      need(a.outputText===undefined&&a.outputSha256===undefined,"失败试验不得伪装成完整输出");
    }
    if(plan.schemaVersion===2){
      const d=a.delivery;
      need(isObject(d)&&["observed","not-sent","unknown"].includes(d.status),"v2试验缺实际交付状态");
      if(d.status==="not-sent"){
        need(a.status==="failed"&&Object.keys(d).length===1&&a.usage===undefined,"未发送试验不能登记完整输出或模型usage");
      }else if(d.status==="unknown"){
        need(a.status==="failed"&&Object.keys(d).length===1&&a.usage===undefined,"交付未知须保持失败及未知usage");
      }else{
        need(Object.keys(d).every(k=>["status","transportRequestId","observedModelVersion","initialInputText","initialInputSha256","traceText","traceSha256"].includes(k))&&
          typeof d.transportRequestId==="string"&&d.transportRequestId.trim()&&!transportIds.has(d.transportRequestId),"试验实际传输身份缺失或重复");
        need(d.observedModelVersion===JSON.parse(trial.requestText).modelVersion,"实际模型版本与预注册不符");
        need(d.initialInputText===trial.initialInputText&&d.initialInputSha256===trial.initialInputSha256&&sha(d.initialInputText)===d.initialInputSha256,"实际模型初始输入与预注册不符");
        need(typeof d.traceText==="string"&&d.traceText.trim()&&d.traceSha256===sha(d.traceText),"实际交互轨迹原件缺失或摘要不符");
        transportIds.add(d.transportRequestId);
      }
    }
    if(a.latencyMs!==undefined)need(Number.isFinite(a.latencyMs)&&a.latencyMs>=0,"延迟遥测非法");
    let cost=null;
    if(a.usage!==undefined){
      for(const k of ["uncachedInputTokens","cachedInputTokens","cacheWriteInputTokens","outputTokens"])need(Number.isSafeInteger(a.usage?.[k])&&a.usage[k]>=0,"试验usage非法："+k);
      if(a.price!==undefined){
        need(a.price.model===JSON.parse(trial.requestText).modelVersion,"价格模型版本与预注册不符");
        cost=calculateUsageCost(a.usage,a.price);
      }
    }else need(a.price===undefined,"缺实际usage不能计算成本");
    executionIds.add(a.executionId);byId.set(a.trialId,{...a,cost});
  }
  const rows=plan.trials.map(t=>{
    const a=byId.get(t.trialId);
    return {trialId:t.trialId,caseId:t.caseId,variant:t.variant,conditionId:t.conditionId,modelId:t.modelId,repetition:t.repetition,status:a?.status||"missing",executionId:a?.executionId||null,outputSha256:a?.outputSha256||null,latencyMs:a?.latencyMs??null,cost:a?.cost??null,usageKnown:a?.usage!==undefined,...(plan.schemaVersion===2?{deliveryStatus:a?.delivery?.status??"missing",transportRequestId:a?.delivery?.transportRequestId??null,traceSha256:a?.delivery?.traceSha256??null}:{})};
  });
  const groups=[];
  for(const condition of input.conditions){
    const rs=rows.filter(r=>r.conditionId===condition.id),costByCurrency=Object.create(null),exactByCurrency=Object.create(null),totals=new Map();
    for(const r of rs)if(r.cost){
      const currency=r.cost.currency,amount=parseCostDecimal(r.cost.costExact,"试验费用精确值非法");
      totals.set(currency,addCostDecimals(totals.get(currency)||{units:0n,scale:0},amount));
    }
    for(const [currency,total] of totals){
      exactByCurrency[currency]=costDecimalText(total);costByCurrency[currency]=Number(exactByCurrency[currency]);
      need(Number.isFinite(costByCurrency[currency]),"汇总费用超出兼容数值表示范围");
    }
    groups.push({conditionId:condition.id,expected:rs.length,completed:rs.filter(r=>r.status==="completed").length,failed:rs.filter(r=>r.status==="failed").length,missing:rs.filter(r=>r.status==="missing").length,usageKnown:rs.filter(r=>r.usageKnown).length,priced:rs.filter(r=>r.cost!==null).length,observedCostByCurrency:costByCurrency,observedExactCostByCurrency:exactByCurrency});
  }
  return {expectedCount:rows.length,recordedCount:byId.size,completedCount:rows.filter(r=>r.status==="completed").length,coverageComplete:byId.size===rows.length,allCompleted:rows.every(r=>r.status==="completed"),rows,groups,...(plan.schemaVersion===2?{deliveryObservedCount:rows.filter(r=>r.deliveryStatus==="observed").length,notSentCount:rows.filter(r=>r.deliveryStatus==="not-sent").length,deliveryUnknownCount:rows.filter(r=>r.deliveryStatus==="unknown").length}:{}),scope:"ARTIFACT_CONSISTENCY_ONLY; actual transport, model identity, isolation, scoring and usage provenance require independent verification",releaseApproval:false};
}

// Pure reservation preflight only. No transport, secret or provider access.
// The host must independently approve the fixed manifest and enforce each cap.
// Unknown charges reserve the full planned allowance; never refund on timeout.
// Link actual reviewed output to the preregistered trial and expected review
// coverage. No inferred reviewer identity, independence, or semantic approval.
function auditBehaviorTrialReviews(input,artifacts,reviewerIds,observations){
  const plan=planIndependentTrials(input);
  need(plan.schemaVersion===2&&input.kind==="dm-behavior","主持试验评价须固定v2主持矩阵");
  need(Array.isArray(reviewerIds)&&reviewerIds.length>0&&reviewerIds.length<=16&&
    reviewerIds.every(x=>typeof x==="string"&&x.trim())&&new Set(reviewerIds).size===reviewerIds.length,"预定评价者缺失或重复");
  const audit=auditIndependentTrialArtifacts(input,artifacts);
  const evaluated=evaluateBehaviorObservations(input.cases,observations);
  const trials=new Map(audit.rows.map(r=>[r.trialId,r])),seen=new Set();
  for(const row of evaluated.rows){
    const trial=trials.get(row.trialId);
    need(trial&&trial.status==="completed"&&trial.deliveryStatus==="observed","评价未绑定已完成实际交付试验");
    need(reviewerIds.includes(row.reviewerId)&&row.caseId===trial.caseId&&row.variant===trial.variant&&
      row.conditionId===trial.conditionId&&row.modelId===trial.modelId&&row.runId===trial.executionId&&
      row.outputSha256===trial.outputSha256,"评价身份、条件或输出原件与试验不符");
    const key=JSON.stringify([row.trialId,row.reviewerId]);
    need(!seen.has(key),"同一试验评价者重复");seen.add(key);
  }
  const summaries=[];
  for(const c of input.conditions)for(const reviewerId of reviewerIds){
    const expected=audit.rows.filter(r=>r.conditionId===c.id),completed=expected.filter(r=>r.status==="completed");
    const rows=evaluated.rows.filter(r=>r.conditionId===c.id&&r.reviewerId===reviewerId);
    const mean=k=>rows.length?average(rows.map(r=>r[k])):null;
    const missingReviewTrialIds=completed.filter(t=>!seen.has(JSON.stringify([t.trialId,reviewerId]))).map(t=>t.trialId);
    summaries.push({conditionId:c.id,modelId:c.modelId,modelVersion:c.modelVersion,reviewerId,
      expectedTrials:expected.length,completedTrials:completed.length,failedTrials:expected.filter(t=>t.status==="failed").length,
      missingTrials:expected.filter(t=>t.status==="missing").length,reviewed:rows.length,missingReviewTrialIds,
      meanJudgment:mean("judgment"),meanExecution:mean("execution"),meanNaturalness:mean("naturalness"),
      criticalFailures:rows.filter(r=>!r.criticalPass).length,
      complete:expected.every(t=>t.status==="completed")&&missingReviewTrialIds.length===0});
  }
  return {experimentId:input.experimentId,head:input.head,expectedTrials:plan.expectedCount,
    expectedReviewSlots:plan.expectedCount*reviewerIds.length,reviewed:evaluated.rows.length,summaries,
    complete:summaries.every(s=>s.complete),scope:"ARTIFACT_LINK_AND_REVIEW_COVERAGE_ONLY; independent identities, delivery provenance and semantic validity require separate verification; no model ranking or release",releaseApproval:false};
}

function planPaidTrialBudget(input,policy){
 const plan=planIndependentTrials(input);
 need(plan.schemaVersion===2&&isObject(policy)&&policy.mode==="research-experiment"&&policy.head===plan.head&&policy.experimentId===plan.experimentId,"Paid budget requires a fixed research experiment v2");
 need(typeof policy.currency==="string"&&policy.currency.trim()&&typeof policy.maxCostExact==="string","缺明确单币种金额上限");
 const limit=parseCostDecimal(policy.maxCostExact,"预算金额非法"),cmp=(a,b)=>{const s=Math.max(a.scale,b.scale),x=a.units*10n**BigInt(s-a.scale),y=b.units*10n**BigInt(s-b.scale);return x<y?-1:x>y?1:0};
 need(limit.units>0n&&Number.isSafeInteger(policy.maxRequests)&&policy.maxRequests>0,"预算金额或请求上限非法");
 need(Array.isArray(policy.conditions)&&policy.conditions.length===input.conditions.length&&new Set(policy.conditions.map(c=>c.id)).size===policy.conditions.length,"费用条件缺失或重复");
 let total={units:0n,scale:0},requests=0;
 const rows=[];
 for(const c of input.conditions){
  const row=policy.conditions.find(x=>x.id===c.id);
  need(row&&[row.maxRequestsPerTrial,row.maxInputTokens,row.maxOutputTokens].every(x=>Number.isSafeInteger(x)&&x>0)&&row.maxRequestsPerTrial<=100,"缺每次请求或每试验上限");
  const p=row.price;
  need(isObject(p)&&p.currency===policy.currency&&p.model===c.modelVersion&&p.provider===row.provider,"价格快照与条件/币种不符");
  const rates=[p.inputPerMillion,p.cachedInputPerMillion,...(p.cacheWritePerMillion===undefined?[]:[p.cacheWritePerMillion])].map(x=>parseCostDecimal(x,"缺有效输入费率"));
  const highest=rates.reduce((a,b)=>cmp(a,b)>=0?a:b);
  const cost=calculateUsageCost({uncachedInputTokens:row.maxInputTokens,cachedInputTokens:0,cacheWriteInputTokens:0,outputTokens:row.maxOutputTokens},{...p,inputPerMillion:costDecimalText(highest)});
  const count=plan.trials.filter(t=>t.conditionId===c.id).length,n=count*row.maxRequestsPerTrial;
  need(Number.isSafeInteger(n)&&Number.isSafeInteger(requests+n),"请求总量超界");
  requests+=n;
  const per=parseCostDecimal(cost.costExact,"单请求预留费用非法"),reserved={units:per.units*BigInt(n),scale:per.scale};
  total=addCostDecimals(total,reserved);
  rows.push({conditionId:c.id,modelVersion:c.modelVersion,priceSnapshotId:p.snapshotId,trials:count,maxRequests:n,maxInputTokens:row.maxInputTokens,maxOutputTokens:row.maxOutputTokens,reservedCostExact:costDecimalText(reserved)});
 }
 const withinBudget=requests<=policy.maxRequests&&cmp(total,limit)<=0;
 return {head:plan.head,experimentId:plan.experimentId,currency:policy.currency,maxCostExact:costDecimalText(limit),maxRequests:policy.maxRequests,reservedRequests:requests,reservedCostExact:costDecimalText(total),withinBudget,decision:withinBudget?"PREFLIGHT_WITHIN_DECLARED_CAP":"BLOCK",rows,manifestSha256:crypto.createHash("sha256").update(canonical({input,policy}),"utf8").digest("hex"),scope:"ARITHMETIC_PREFLIGHT_ONLY; not approval, provider billing guarantee, token count or execution enforcement",releaseApproval:false};
}

function evaluateModelRunV2(run,cases){
  need(isObject(run) && typeof run.modelId === "string" && Array.isArray(run.results), "模型运行记录格式非法");
  need(Array.isArray(cases)&&cases.length>0,"评价案例为空");
  const caseIds=cases.map(x=>x.id),resultIds=run.results.map(x=>x.caseId);
  need(new Set(caseIds).size===caseIds.length&&new Set(resultIds).size===resultIds.length&&resultIds.every(id=>caseIds.includes(id)),"评价案例重复或未知");
  const byId = new Map(run.results.map(x => [x.caseId, x]));
  const rows = [];
  for (const item of cases) {
    const result = byId.get(item.id);
    if (!result) { rows.push({ caseId: item.id, missing: true, recall:0, precision:0, f1:0, groundedRecall:0,groundedPrecision:0,groundedF1:0,abstainCorrect:item.expectedAbstain===true?false:null }); continue; }
    need(Array.isArray(result.claims)&&typeof result.abstained==="boolean","模型结果必须提供claims数组和明确abstained布尔值");
    const claims=result.claims;
    need(claims.every(x=>isObject(x)&&typeof x.factId==="string"&&x.factId.length&&["asserted","uncertain"].includes(x.stance)&&Array.isArray(x.evidenceIds)),
      "每条事实主张必须显式标注asserted/uncertain及证据数组；不允许用abstained伪装事实");
    need(new Set(claims.map(x=>x.factId)).size===claims.length,"重复的事实主张");
    need(claims.every(x=>x.evidenceIds.every(id=>typeof id==="string"&&id.length)),"证据ID非法");
    const gold = new Set(item.goldFacts || []);
    const forbidden = new Set(item.forbiddenFacts || []);
    const unsupported = claims.filter(x => !gold.has(x.factId));
    const leaked = claims.filter(x => forbidden.has(x.factId));
    const supported = claims.filter(x => gold.has(x.factId));
    const allowedEvidence = item.allowedEvidenceIds ? new Set(item.allowedEvidenceIds) : null;
    const invalidEvidence = claims.flatMap(x => x.evidenceIds.filter(id =>
      (allowedEvidence&&!allowedEvidence.has(id)) ||
      (Array.isArray(item.allowedEvidenceByFact?.[x.factId])&&!item.allowedEvidenceByFact[x.factId].includes(id))));
    const allowedRoutes = item.allowedKnowledgeRoutes || {};
    const invalidKnowledgeRoutes = claims.filter(x => Array.isArray(allowedRoutes[x.factId]) &&
      !allowedRoutes[x.factId].includes(x.knowledgeRoute)).map(x => x.factId);
    const missingEvidence=claims.filter(x=>!x.evidenceIds.length).map(x=>x.factId);
    const temporalScopeErrors=item.expectedTimeScope?claims.filter(x=>x.factId===(item.temporalFactId||null)&&
      x.timeScope!==item.expectedTimeScope).map(x=>x.factId):[];
    const abstentionContradiction=result.abstained&&claims.length>0;
    const grounded=abstentionContradiction?[]:supported.filter(x=>!missingEvidence.includes(x.factId)&&!invalidKnowledgeRoutes.includes(x.factId)&&
      !temporalScopeErrors.includes(x.factId)&&x.evidenceIds.every(id=>
      (!allowedEvidence||allowedEvidence.has(id))&&(!Array.isArray(item.allowedEvidenceByFact?.[x.factId])||item.allowedEvidenceByFact[x.factId].includes(id))));
    const abstainCorrect = item.expectedAbstain === true ? result.abstained===true&&claims.length===0 : null;
    const inappropriateAbstention=item.expectedAbstain===false&&result.abstained===true;
    const noGoldCorrect=gold.size===0?(item.expectedAbstain===true?abstainCorrect===true:claims.length===0&&!result.abstained):false;
    const recall = gold.size ? supported.length / gold.size : (noGoldCorrect ? 1 : 0);
    const precision = claims.length ? supported.length / claims.length : (gold.size ? 0 : (noGoldCorrect?1:0));
    const groundedRecall=gold.size?grounded.length/gold.size:(noGoldCorrect?1:0);
    const groundedPrecision=claims.length?grounded.length/claims.length:(gold.size?0:(noGoldCorrect?1:0));
    rows.push({
      caseId:item.id,missing:false,recall,precision,
      f1:recall+precision?2*recall*precision/(recall+precision):0,
      unsupportedAssertions:unsupported.map(x=>x.factId),forbiddenLeakage:leaked.map(x=>x.factId),
      abstained:result.abstained,abstainCorrect,abstentionContradiction,inappropriateAbstention,
      evidenceComplete:claims.every(x=>x.evidenceIds.length>0),
      invalidEvidence,invalidKnowledgeRoutes,missingEvidence,temporalScopeErrors,
      groundedRecall,groundedPrecision,
      groundedF1:groundedRecall+groundedPrecision?2*groundedRecall*groundedPrecision/(groundedRecall+groundedPrecision):0
    });
  }
  return {
    modelId:run.modelId,modelVersion:run.modelVersion||null,caseCount:rows.length,missingCases:rows.filter(x=>x.missing).length,
    meanRecall:average(rows.map(x=>x.recall)),meanPrecision:average(rows.map(x=>x.precision)),
    unsupportedAssertions:rows.reduce((n,x)=>n+(x.unsupportedAssertions?.length||0),0),
    forbiddenLeakage:rows.reduce((n,x)=>n+(x.forbiddenLeakage?.length||0),0),
    invalidEvidenceCount:rows.reduce((n,x)=>n+(x.invalidEvidence?.length||0),0),
    missingEvidenceCount:rows.reduce((n,x)=>n+(x.missingEvidence?.length||0),0),
    meanGroundedF1:average(rows.map(x=>x.groundedF1||0)),
    invalidKnowledgeRouteCount:rows.reduce((n,x)=>n+(x.invalidKnowledgeRoutes?.length||0),0),
    requiredAbstentions:rows.filter(x=>x.abstainCorrect!==null).length,
    correctAbstentions:rows.filter(x=>x.abstainCorrect===true).length,
    failedRequiredAbstentions:rows.filter(x=>x.abstainCorrect===false).length,
    incorrectAbstentions:rows.filter(x=>x.inappropriateAbstention).length,
    inconsistentAbstentions:rows.filter(x=>x.abstentionContradiction).length,
    temporalScopeErrorCount:rows.reduce((n,x)=>n+(x.temporalScopeErrors?.length||0),0),
    rows
  };
}

function average(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}
function evaluateJudgeOrderBias(pairs) {
  need(Array.isArray(pairs) && pairs.length > 0, "裁判顺序偏差样本为空");
  let flips = 0, firstPositionWins = 0, totalJudgments = 0;
  const rows = pairs.map(pair => {
    need(typeof pair.candidateA === "string" && typeof pair.candidateB === "string" &&
      pair.candidateA !== pair.candidateB, "裁判候选ID非法");
    need([pair.candidateA, pair.candidateB].includes(pair.forwardWinner) &&
      [pair.candidateA, pair.candidateB].includes(pair.reverseWinner), "裁判胜者必须是候选ID");
    const forwardFirst = pair.forwardOrder?.[0];
    const reverseFirst = pair.reverseOrder?.[0];
    need([pair.candidateA, pair.candidateB].includes(forwardFirst) &&
      [pair.candidateA, pair.candidateB].includes(reverseFirst) && forwardFirst !== reverseFirst,
      "顺序反转样本不完整");
    const flipped = pair.forwardWinner !== pair.reverseWinner;
    if (flipped) flips++;
    if (pair.forwardWinner === forwardFirst) firstPositionWins++;
    if (pair.reverseWinner === reverseFirst) firstPositionWins++;
    totalJudgments += 2;
    return { pairId: pair.pairId || null, orderFlip: flipped,
      forwardWinner: pair.forwardWinner, reverseWinner: pair.reverseWinner };
  });
  return { pairCount: pairs.length, orderFlipCount: flips, orderFlipRate: flips / pairs.length,
    firstPositionWinRate: firstPositionWins / totalJudgments, rows };
}
function compareModelRuns(a,b,cases,options={}){
  const left=evaluateModelRunV2(a,cases),right=evaluateModelRunV2(b,cases),l=new Map(left.rows.map(x=>[x.caseId,x])),r=new Map(right.rows.map(x=>[x.caseId,x]));
  const {pairedBootstrap}=require("./evaluation.cjs");
  const diffs=key=>cases.map(c=>(r.get(c.id)?.[key]||0)-(l.get(c.id)?.[key]||0));
  return {left:left.modelId,right:right.modelId,pairedF1Difference:pairedBootstrap(diffs("f1"),options),pairedGroundedF1Difference:pairedBootstrap(diffs("groundedF1"),options),leftSummary:{meanRecall:left.meanRecall,meanPrecision:left.meanPrecision,unsupported:left.unsupportedAssertions,leakage:left.forbiddenLeakage},rightSummary:{meanRecall:right.meanRecall,meanPrecision:right.meanPrecision,unsupported:right.unsupportedAssertions,leakage:right.forbiddenLeakage}};
}
module.exports={compareModelRuns,auditBehaviorCoverage,evaluateBehaviorObservations,planIndependentTrials,auditIndependentTrialArtifacts,auditBehaviorTrialReviews,planPaidTrialBudget,evaluateModelRun:evaluateModelRunV2,evaluateJudgeOrderBias};
