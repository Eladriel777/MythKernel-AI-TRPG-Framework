"use strict";
const crypto=require("node:crypto");
const {need,canonical,clone,digest,isObject}=require("./integrity.cjs");
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const requestDigest=args=>crypto.createHash("sha256").update(canonical(args),"utf8").digest("hex");
const ACTIONS=new Set(["open","roll","rollBatch","handoffBatch","stage","reject","confirm","recordSide"]);
function authority(key,{now=()=>Date.now(),maxLifetimeMs=300000}={}){
  need(Buffer.isBuffer(key)&&key.length>=32&&Number.isSafeInteger(maxLifetimeMs)&&maxLifetimeMs>0,"Use a host-held key of at least 32 bytes");
  key=Buffer.from(key);
  const mac=body=>crypto.createHmac("sha256",key).update("mythkernel-action-v1\0"+canonical(body),"utf8").digest("hex");
  function check(body){
    need(isObject(body)&&Object.keys(body).sort().join(",")==="action,expiresAt,head,issuedAt,nonce,principal,requestDigest,revision,session"&&nonempty(body.principal)&&nonempty(body.session)&&nonempty(body.nonce)&&ACTIONS.has(body.action)&&Number.isSafeInteger(body.revision)&&body.revision>=0&&(body.head===null||/^[0-9a-f]{40}$/.test(body.head))&&/^[0-9a-f]{64}$/.test(body.requestDigest)&&Number.isSafeInteger(body.issuedAt)&&Number.isSafeInteger(body.expiresAt)&&body.expiresAt>body.issuedAt&&body.expiresAt-body.issuedAt<=maxLifetimeMs,"Invalid authorization scope");
  }
  return Object.freeze({
    issue({principal,session,action,status,args,lifetimeMs=60000}){
      const issuedAt=now();need(Number.isSafeInteger(lifetimeMs)&&lifetimeMs>0&&lifetimeMs<=maxLifetimeMs,"Invalid lifetime");
      const body={principal,session,action,head:status.head,revision:status.revision,requestDigest:requestDigest(args),nonce:crypto.randomBytes(16).toString("hex"),issuedAt,expiresAt:issuedAt+lifetimeMs};check(body);
      return {body,signature:mac(body)};
    },
    verify(envelope,{principal,session,action,status,args}){
      try{
        need(envelope&&typeof envelope.signature==="string"&&/^[0-9a-f]{64}$/.test(envelope.signature),"Invalid signature");
        const b=envelope.body;check(b);const nowMs=now();
        need(b.principal===principal&&b.session===session&&b.action===action&&b.head===status.head&&b.revision===status.revision&&b.requestDigest===requestDigest(args)&&b.issuedAt<=nowMs&&nowMs<b.expiresAt,"Authorization mismatch or expired");
        return crypto.timingSafeEqual(Buffer.from(envelope.signature,"hex"),Buffer.from(mac(b),"hex"));
      }catch{return false;}
    }
  });
}
// The grant is checked inside the same store transaction as the write. A
// successful mutation advances revision, making a grant unusable a second time.
// The raw host and signing key must never be available to an untrusted model.
function dispatch(host,auth,{principal,session,action,args,envelope}){
  need(ACTIONS.has(action)&&Array.isArray(args)&&args.length===1,"Unsupported scoped operation");
  need(typeof host.authorized==="function","Host lacks atomic authorization hook");
  return host.authorized(action,args[0],status=>auth.verify(envelope,{principal,session,action,status,args}));
}
module.exports={authority,dispatch};
