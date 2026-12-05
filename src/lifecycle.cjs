"use strict";
function need(ok, message) { if (!ok) throw new Error(message); }
function isObject(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
function eventNumber(id) {
  const m = /^EV-(\d{4,})$/.exec(id || "");
  const n=m?Number(m[1]):null;
  return Number.isSafeInteger(n)&&n>0?n:null;
}
const LIFECYCLE_STATES=["pending","active","paused","completed","withdrawn","expired","superseded"];
const TRANSITIONS={
  activate:{from:["pending"],to:"active"},
  pause:{from:["active"],to:"paused"},
  resume:{from:["paused"],to:"active"},
  complete:{from:["active"],to:"completed"},
  withdraw:{from:["pending","active","paused"],to:"withdrawn"},
  expire:{from:["pending","active","paused"],to:"expired"},
  supersede:{from:["pending","active","paused"],to:"superseded"}
};
function createLifecycleItem(input, evidence) {
  need(isObject(input) && typeof input.id === "string" && input.id, "新生命周期事项缺ID");
  need(isObject(evidence) && /^EV-\d{4,}$/.test(evidence.eventId || "") &&
    typeof evidence.reason === "string" && evidence.reason.trim(), "新事项必须有正式创建事件和理由");
  need(Array.isArray(evidence.knownEventIds)&&evidence.knownEventIds.includes(evidence.eventId), "创建事件不在已核验事件账本");
  const item = {
    id: input.id, kind: input.kind, status: "pending", visibility: input.visibility,
    createdByEvent: evidence.eventId, updatedByEvent: evidence.eventId,
    dependencies: input.dependencies || [], actors: input.actors || [],
    trigger: input.trigger || "", reason: evidence.reason, revision: 1
  };
  validateLifecycleItem(item);
  return item;
}
function validateLifecycleItem(item) {
  need(isObject(item) && typeof item.id === "string" && item.id, "生命周期事项缺ID");
  need(LIFECYCLE_STATES.includes(item.status), "生命周期状态非法");
  need(typeof item.kind === "string" && item.kind, "生命周期事项缺类型");
  need(typeof item.visibility === "string" && item.visibility, "生命周期事项缺可见性");
  need(typeof item.createdByEvent === "string" && /^EV-\d{4,}$/.test(item.createdByEvent), "生命周期事项缺创建事件");
  need(typeof item.updatedByEvent === "string" && /^EV-\d{4,}$/.test(item.updatedByEvent), "生命周期事项缺更新事件");
  need(eventNumber(item.updatedByEvent)>=eventNumber(item.createdByEvent),"更新事件早于创建事件");
  need(Array.isArray(item.dependencies) && Array.isArray(item.actors), "生命周期依赖/人物字段非法");
  need(typeof item.trigger === "string" && typeof item.reason === "string" && item.reason.trim(), "生命周期触发/理由缺失");
  if (item.revision !== undefined) need(Number.isSafeInteger(item.revision) && item.revision >= 1, "生命周期修订号非法");
  return true;
}
function transitionLifecycle(item, action, evidence) {
  validateLifecycleItem(item);
  const rule = TRANSITIONS[action];
  need(rule, "未知生命周期动作：" + action);
  need(rule.from.includes(item.status), "禁止的生命周期转换：" + item.status + " -> " + action);
  need(isObject(evidence) && /^EV-\d{4,}$/.test(evidence.eventId || "") &&
    typeof evidence.reason === "string" && evidence.reason.trim(), "生命周期转换必须有正式事件及具体理由");
  if (action === "activate") need(evidence.triggerSatisfied === true, "未证明触发条件满足，不能激活事项");
  if (action === "resume") need(evidence.resumeConditionMet === true, "未证明恢复条件满足，不能恢复事项");
  if (action === "expire") need(evidence.expiryConditionMet === true, "未证明到期条件满足，不能使事项失效");
  if (action === "withdraw") need(typeof evidence.authorizedBy === "string" && evidence.authorizedBy.trim(), "撤回事项必须记录授权主体");
  if (action === "complete") need(typeof evidence.completionEvidence === "string" && evidence.completionEvidence.trim(), "完成事项必须记录完成证据");
  if (action === "supersede") need(typeof evidence.replacementId === "string" && evidence.replacementId && evidence.replacementId !== item.id, "废止替代必须指向不同的新事项ID");
  need(Array.isArray(evidence.knownEventIds)&&[item.createdByEvent,item.updatedByEvent,evidence.eventId].every(id=>evidence.knownEventIds.includes(id)),"转换事件不在已核验事件账本");
  need(eventNumber(evidence.eventId)>eventNumber(item.updatedByEvent),"转换事件必须晚于上次更新");
  const next = JSON.parse(JSON.stringify(item));
  next.revision = (Number.isSafeInteger(item.revision) ? item.revision : 1) + 1;
  next.status = rule.to;
  next.updatedByEvent = evidence.eventId;
  next.reason = evidence.reason;
  if (action === "supersede") next.replacedBy = evidence.replacementId;
  if (action === "pause") next.pausedAtEvent = evidence.eventId;
  if (action === "resume") next.resumedAtEvent = evidence.eventId;
  if (action === "complete") { next.completedAtEvent = evidence.eventId; next.completionEvidence = evidence.completionEvidence; }
  if (action === "withdraw") { next.withdrawnAtEvent = evidence.eventId; next.withdrawalAuthority = evidence.authorizedBy; }
  if (action === "expire") { next.expiredAtEvent = evidence.eventId; next.expiryEvidence = evidence.expiryEvidence || evidence.reason; }
  validateLifecycleItem(next);
  return {
    before: JSON.parse(JSON.stringify(item)), after: next,
    persistence: "PROPOSAL_ONLY",
    requiresFormalEvent: true,
    eventMembership:"CALLER_SUPPLIED_EVENT_SET_NOT_AUTHENTICATED",
    requiresStateSchemaIntegration: true,
    noInPlaceHistoricalRewrite: true
  };
}
module.exports={LIFECYCLE_STATES,createLifecycleItem,validateLifecycleItem,transitionLifecycle};
