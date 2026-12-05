"use strict";
const crypto=require("node:crypto"),{need}=require("./integrity.cjs");
// Explicit trusted-host allowlist; a caller must also enforce network egress
// policy. No downloads are initiated by the kernel or during its tests.
function allowed(raw,hosts){
  const u=new URL(raw);
  need(u.protocol==="https:"&&!u.username&&!u.password&&(!u.port||u.port==="443")&&hosts.includes(u.hostname.toLowerCase())&&!u.hash,"Source URL outside allowlist");
  return u;
}
async function capture({url,allowedHosts,fetchImpl=globalThis.fetch,maxBytes=8*1024*1024,maxRedirects=3,timeoutMs=15000}){
  need(Array.isArray(allowedHosts)&&allowedHosts.length&&allowedHosts.every(h=>typeof h==="string"&&/^[a-z0-9.-]+$/.test(h))&&Number.isSafeInteger(maxBytes)&&maxBytes>0&&Number.isSafeInteger(maxRedirects)&&maxRedirects>=0&&maxRedirects<=10&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&typeof fetchImpl==="function","Invalid capture policy");
  let current=allowed(url,allowedHosts),response;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs),redirects=[];
  try{
    for(let n=0;;n++){
      response=await fetchImpl(current.href,{redirect:"manual",signal:controller.signal,headers:{accept:"application/pdf,text/plain,text/html,application/json"}});
      if([301,302,303,307,308].includes(response.status)){
        need(n<maxRedirects,"Redirect limit");const location=response.headers.get("location");need(location,"Missing redirect location");
        const next=allowed(new URL(location,current.href).href,allowedHosts);redirects.push(next.href);
        if(response.body?.cancel)await response.body.cancel();current=next;continue;
      }
      break;
    }
    need(response.ok&&(!response.url||allowed(response.url,allowedHosts).href===current.href),"Source fetch failed or unexpected final URL");
    const length=response.headers.get("content-length");if(length!==null)need(/^\d+$/.test(length)&&Number(length)<=maxBytes,"Source too large");
    need(response.body&&typeof response.body.getReader==="function","Bounded streaming body required");
    const reader=response.body.getReader(),chunks=[];let count=0;
    try{for(;;){const r=await reader.read();if(r.done)break;const b=Buffer.from(r.value);count+=b.length;need(count<=maxBytes,"Source exceeds byte limit");chunks.push(b);}}
    catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
    const bytes=Buffer.concat(chunks);
    return {url:current.href,redirects,mime:response.headers.get("content-type"),byteLength:count,sha256:crypto.createHash("sha256").update(bytes).digest("hex"),bytes,scope:"Actual captured bytes; rights, authority and comprehension not established"};
  }finally{clearTimeout(timer);}
}
function extract(captured,locator,extractor){
  need(captured&&Buffer.isBuffer(captured.bytes)&&crypto.createHash("sha256").update(captured.bytes).digest("hex")===captured.sha256&&typeof locator==="string"&&locator.trim()&&typeof extractor==="function","Invalid captured source");
  const text=extractor(Buffer.from(captured.bytes),locator);need(typeof text==="string"&&text.trim(),"No actual source excerpt");
  return {locator,text,sourceSha256:captured.sha256,textSha256:crypto.createHash("sha256").update(text,"utf8").digest("hex")};
}
module.exports={capture,extract};
