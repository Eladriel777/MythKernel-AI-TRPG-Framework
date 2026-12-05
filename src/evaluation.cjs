"use strict";
function need(ok, message) { if (!ok) throw new Error(message); }
function isObject(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
function assessContextBudget(usage, policy) {
  if (!usage) return { status: "UNKNOWN", decision: "NEED_TELEMETRY",
    reason: "当前宿主未提供精确上下文占用与窗口元数据；不得用字符数或主观体感估算。" };
  need(isObject(usage) && isObject(policy), "上下文预算缺usage或policy");
  for (const key of ["contextWindowTokens", "currentInputTokens", "reservedOutputTokens", "reservedHandoffTokens"]) {
    need(Number.isSafeInteger(usage[key]) && usage[key] >= 0, "上下文usage字段非法：" + key);
  }
  for (const key of ["checkpointThresholdTokens", "minimumTaskTokens"]) {
    need(Number.isSafeInteger(policy[key]) && policy[key] >= 0, "上下文预算策略字段非法：" + key);
  }
  need(policy.checkpointThresholdTokens >= policy.minimumTaskTokens, "checkpoint阈值不得低于最小完整工作预算");
  need(usage.contextWindowTokens > 0 && usage.currentInputTokens <= usage.contextWindowTokens,
    "上下文窗口元数据非法或当前输入已超过窗口");
  need(typeof usage.model === "string" && usage.model &&
    typeof usage.source === "string" && usage.source &&
    typeof usage.observedAt === "string" && usage.observedAt, "上下文usage缺模型/来源/观测时间");
  if (usage.estimatedRemainingTokens !== undefined) {
    need(Number.isSafeInteger(usage.estimatedRemainingTokens) && usage.estimatedRemainingTokens >= 0,
      "剩余工作估算token非法");
  }
  const availableTokens = usage.contextWindowTokens - usage.currentInputTokens -
    usage.reservedOutputTokens - usage.reservedHandoffTokens;
  let decision = "CONTINUE";
  if (availableTokens < policy.minimumTaskTokens) decision = "STOP_AND_PERSIST";
  else if (availableTokens < policy.checkpointThresholdTokens ||
    (usage.estimatedRemainingTokens !== undefined && usage.estimatedRemainingTokens > availableTokens)) {
    decision = "CHECKPOINT_THEN_CONTINUE";
  }
  return {
    status: decision === "CONTINUE" ? "WITHIN_BUDGET" : decision,
    decision, model: usage.model, source: usage.source, observedAt: usage.observedAt,
    contextWindowTokens: usage.contextWindowTokens, currentInputTokens: usage.currentInputTokens,
    reservedOutputTokens: usage.reservedOutputTokens, reservedHandoffTokens: usage.reservedHandoffTokens,
    availableTokens, minimumTaskTokens: policy.minimumTaskTokens,
    checkpointThresholdTokens: policy.checkpointThresholdTokens,
    estimatedRemainingTokens: usage.estimatedRemainingTokens ?? null,
    preserveFullTaskScope: true,
    reason: decision === "CONTINUE" ? "剩余预算满足当前工作与收尾保留量" :
      decision === "CHECKPOINT_THEN_CONTINUE" ? "先持久化断点，再在新上下文继续完整任务范围" :
      "剩余预算不足以可靠完成最小工作和交接，立即持久化并停止当前执行"
  };
}
// Exact base-10 arithmetic for supplied price snapshots. A legacy JS number is
// interpreted as its decimal string, not as an unobserved provider's original text.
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
function calculateUsageCost(usage, price) {
  need(isObject(usage) && isObject(price), "缺真实usage或价格快照");
  const fields=[["uncachedInputTokens","inputPerMillion"],["cachedInputTokens","cachedInputPerMillion"],["cacheWriteInputTokens","cacheWritePerMillion"],["outputTokens","outputPerMillion"]];
  for(const [key] of fields)need(Number.isSafeInteger(usage[key])&&usage[key]>=0,"usage token字段非法："+key);
  let total={units:0n,scale:0};
  for(const [tokenKey,rateKey] of fields){
    if(rateKey==="cacheWritePerMillion"&&price[rateKey]===undefined&&usage[tokenKey]===0)continue;
    const rate=parseCostDecimal(price[rateKey],rateKey==="cacheWritePerMillion"?"缓存写入usage缺独立费率或费率非法":"缺价格字段或费率非法："+rateKey);
    total=addCostDecimals(total,{units:rate.units*BigInt(usage[tokenKey]),scale:rate.scale+6});
  }
  need(typeof price.currency === "string" && price.currency.trim(), "价格快照缺币种");
  need(typeof price.snapshotId === "string" && price.snapshotId.trim(), "价格快照缺版本ID");
  need([price.provider,price.model,price.sourceUrl,price.effectiveAt].every(x=>typeof x==="string"&&x.trim()),"价格快照缺供应商/模型/来源/生效时间");
  const costExact=costDecimalText(total),cost=Number(costExact);
  need(Number.isFinite(cost),"费用超出兼容数值表示范围");
  return { cost, costExact, costExactScope:"exact decimal of supplied rates and observed token counts; numeric cost is a compatibility projection",
    currency: price.currency, priceSnapshotId: price.snapshotId,
    provider: price.provider, model: price.model, sourceUrl: price.sourceUrl,
    effectiveAt: price.effectiveAt, usage: { ...usage } };
}
function pairedBootstrap(differences, options = {}) {
  need(Array.isArray(differences) && differences.length > 0 && differences.every(Number.isFinite), "bootstrap差值无效");
  const iterations = options.iterations ?? 2000;
  const seed = options.seed ?? 20261202;
  need(Number.isSafeInteger(iterations)&&iterations>=100&&iterations<=100000&&Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,"bootstrap迭代或种子无效");
  let state = seed >>> 0;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const means = [];
  for (let b = 0; b < iterations; b++) {
    let sum = 0;
    for (let i = 0; i < differences.length; i++) sum += differences[Math.floor(random() * differences.length)];
    means.push(sum / differences.length);
  }
  means.sort((a, b) => a - b);
  const mean = differences.reduce((a, b) => a + b, 0) / differences.length;
  return {
    n: differences.length, mean,
    ci95: [means[Math.floor(iterations * 0.025)], means[Math.min(iterations - 1, Math.floor(iterations * 0.975))]],
    iterations, seed
  };
}
// These metrics consume observed trial outcomes. They do not infer independence
// from a run ID, and simulated risk scenarios are explicitly marked theoretical.
function repeatedBehaviorReliability(trials,k){
  need(Array.isArray(trials)&&trials.length&&Number.isSafeInteger(k)&&k>0,"重复试验参数非法");
  const groups=new Map(),seen=new Set();
  for(const row of trials){
    need(typeof row.caseId==="string"&&row.caseId&&typeof row.conditionId==="string"&&row.conditionId&&typeof row.modelId==="string"&&row.modelId&&
      Number.isSafeInteger(row.trial)&&row.trial>=1&&typeof row.success==="boolean"&&Array.isArray(row.criticalErrors),"行为试验字段非法");
    need(!(row.success&&row.criticalErrors.length),"关键错误不得计作成功");
    const key=JSON.stringify([row.modelId,row.conditionId,row.caseId]),id=key+":"+row.trial;
    need(!seen.has(id),"重复试验编号");seen.add(id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);
  }
  const results=[];
  for(const [key,rows] of groups){
    need(rows.length===k&&rows.every(x=>x.trial<=k),"重复组缺失或多余试验："+key);
    const [modelId,conditionId,caseId]=JSON.parse(key);
    results.push({modelId,conditionId,caseId,k,successes:rows.filter(x=>x.success).length,allSuccess:rows.every(x=>x.success),criticalTrialCount:rows.filter(x=>x.criticalErrors.length).length});
  }
  const byCondition=new Map();
  for(const row of results){const key=JSON.stringify([row.modelId,row.conditionId]);if(!byCondition.has(key))byCondition.set(key,[]);byCondition.get(key).push(row);}
  return {k,groups:results,summaries:[...byCondition].map(([key,rows])=>{
    const [modelId,conditionId]=JSON.parse(key),all=rows.filter(x=>x.allSuccess).length;
    return {modelId,conditionId,cases:rows.length,attemptSuccessRate:rows.reduce((n,x)=>n+x.successes,0)/(rows.length*k),empiricalPassAll:all/rows.length,
      criticalTrialCount:rows.reduce((n,x)=>n+x.criticalTrialCount,0)};
  }),scope:"observed repeated groups; not independent population inference or proof of long-term reliability"};
}
function scenarioRisk(perTurnProbability,turns){
  need(Number.isFinite(perTurnProbability)&&perTurnProbability>=0&&perTurnProbability<=1&&Number.isSafeInteger(turns)&&turns>0,"风险情景参数非法");
  const p=perTurnProbability;
  return {assumedMarginalProbability:p,turns,independentAtLeastOne:p===1?1:-Math.expm1(turns*Math.log1p(-p)),expectedCount:turns*p,
    anyDependenceBounds:[p,Math.min(1,turns*p)],scope:"THEORETICAL_SCENARIO_NOT_EMPIRICAL_RATE; equal marginal probabilities assumed, independence only for independentAtLeastOne"};
}
function zeroFailureUpperBound(trials,confidence=0.95){
  need(Number.isSafeInteger(trials)&&trials>0&&Number.isFinite(confidence)&&confidence>0&&confidence<1,"零失效区间参数非法");
  return {trials,confidence,upper:-Math.expm1(Math.log1p(-confidence)/trials),scope:"exact one-sided binomial bound for independent representative trials; not valid for hand-picked fixtures"};
}
function criticalRateInterval(failures,trials){
  need(Number.isSafeInteger(trials)&&trials>0&&Number.isSafeInteger(failures)&&failures>=0&&failures<=trials,"关键错误率样本无效");
  const z=1.959963984540054,p=failures/trials,d=1+z*z/trials,center=(p+z*z/(2*trials))/d;
  const half=z*Math.sqrt(p*(1-p)/trials+z*z/(4*trials*trials))/d;
  return {failures,trials,rate:p,ci95:[Math.max(0,center-half),Math.min(1,center+half)],method:"Wilson score; assumes independent sampled cases; smoke fixtures are descriptive only"};
}
function paretoFront(rows,objectives){
  need(Array.isArray(rows)&&rows.length&&Array.isArray(objectives)&&objectives.length,"Pareto比较缺方案或目标");
  need(new Set(rows.map(x=>x.id)).size===rows.length&&rows.every(x=>typeof x.id==="string"&&objectives.every(o=>["min","max"].includes(o.direction)&&Number.isFinite(x[o.key]))),"Pareto指标或ID无效");
  const dominates=(a,b)=>objectives.every(o=>o.direction==="min"?a[o.key]<=b[o.key]:a[o.key]>=b[o.key])&&objectives.some(o=>o.direction==="min"?a[o.key]<b[o.key]:a[o.key]>b[o.key]);
  return rows.filter(b=>!rows.some(a=>a!==b&&dominates(a,b))).map(x=>x.id);
}
function scoreRetrieval(goldIds, retrievedIds, k = 10) {
  need(Array.isArray(goldIds)&&Array.isArray(retrievedIds)&&Number.isSafeInteger(k)&&k>0,"检索评价参数非法");
  need(new Set(goldIds).size===goldIds.length&&new Set(retrievedIds).size===retrievedIds.length,"检索评价ID重复");
  const gold = new Set(goldIds);
  const top = retrievedIds.slice(0, k);
  const found = top.filter(id => gold.has(id));
  let dcg = 0;
  for (let i = 0; i < top.length; i++) if (gold.has(top[i])) dcg += 1 / Math.log2(i + 2);
  const ideal = Array.from({ length: Math.min(gold.size, k) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
  const first = top.findIndex(id => gold.has(id));
  return {
    recall: gold.size ? found.length / gold.size : 1,
    precision: top.length ? found.length / top.length : 0,
    reciprocalRank: first < 0 ? 0 : 1 / (first + 1),
    ndcg: ideal ? dcg / ideal : 1,
    missing: [...gold].filter(id => !top.includes(id))
  };
}
module.exports={assessContextBudget,calculateUsageCost,pairedBootstrap,repeatedBehaviorReliability,scenarioRisk,zeroFailureUpperBound,criticalRateInterval,paretoFront,scoreRetrieval};
