"use strict";
function need(ok, message) { if (!ok) throw new Error(message); }
function isObject(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
function gitBlobShaPortable(text){
 need(typeof text==="string","Git blob must be UTF-8 text");
 const body=[];
 for(const ch of text){
  let c=ch.codePointAt(0);if(c>=0xd800&&c<=0xdfff)c=0xfffd;
  if(c<128)body.push(c);
  else if(c<2048)body.push(192|(c>>>6),128|(c&63));
  else if(c<65536)body.push(224|(c>>>12),128|((c>>>6)&63),128|(c&63));
  else body.push(240|(c>>>18),128|((c>>>12)&63),128|((c>>>6)&63),128|(c&63));
 }
 const header=Array.from("blob "+body.length+"\0",c=>c.charCodeAt(0)),n=header.length+body.length,bits=n*8;
 const data=new Uint8Array(Math.ceil((n+9)/64)*64);data.set(header);data.set(body,header.length);data[n]=128;
 const view=new DataView(data.buffer);view.setUint32(data.length-8,Math.floor(bits/4294967296));view.setUint32(data.length-4,bits>>>0);
 const w=new Uint32Array(80),rol=(x,n)=>(x<<n)|(x>>>(32-n));let h0=0x67452301,h1=0xefcdab89,h2=0x98badcfe,h3=0x10325476,h4=0xc3d2e1f0;
 for(let at=0;at<data.length;at+=64){
  for(let i=0;i<16;i++)w[i]=view.getUint32(at+4*i);for(let i=16;i<80;i++)w[i]=rol(w[i-3]^w[i-8]^w[i-14]^w[i-16],1);
  let a=h0,b=h1,c=h2,d=h3,e=h4;
  for(let i=0;i<80;i++){let q,k;if(i<20){q=(b&c)|(~b&d);k=0x5a827999;}else if(i<40){q=b^c^d;k=0x6ed9eba1;}else if(i<60){q=(b&c)|(b&d)|(c&d);k=0x8f1bbcdc;}else{q=b^c^d;k=0xca62c1d6;}const t=(rol(a,5)+q+e+k+w[i])>>>0;e=d;d=c;c=rol(b,30);b=a;a=t;}
  h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;
 }
 return [h0,h1,h2,h3,h4].map(x=>x.toString(16).padStart(8,"0")).join("");
}
function canonical(x,depth=0) {
  need(depth<80,"JSON nesting too deep");
  if (x===null || typeof x==="boolean" || typeof x==="string") return JSON.stringify(x);
  if (typeof x==="number") {need(Number.isFinite(x),"Non-finite number");return JSON.stringify(x);}
  need(typeof x==="object","Non-JSON value");
  if(Array.isArray(x)){need(Object.keys(x).length===x.length&&Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)).every(Boolean),"Sparse array");return "["+x.map(v=>canonical(v,depth+1)).join(",")+"]";}
  need([Object.prototype,null].includes(Object.getPrototypeOf(x)),"Expected plain JSON object");
  const keys=Object.keys(x).sort();need(keys.every(k=>!["__proto__","constructor","prototype"].includes(k)),"Unsafe JSON key");
  return "{"+keys.map(k=>JSON.stringify(k)+":"+canonical(x[k],depth+1)).join(",")+"}";
}
const clone=x=>JSON.parse(canonical(x));
const digest=x=>gitBlobShaPortable(canonical(x));
module.exports={canonical,clone,digest,gitBlobShaPortable,need,isObject};
