"use strict";
const assert=require("node:assert/strict"),{capture,extract}=require("../src/source-capture.cjs");
(async()=>{
const responses=new Map([["https://example.invalid/start",()=>new Response(null,{status:302,headers:{location:"/source"}})],["https://example.invalid/source",()=>new Response("Original text",{status:200,headers:{"content-type":"text/plain"}})]]);
const fetchImpl=async u=>responses.get(u)();
const c=await capture({url:"https://example.invalid/start",allowedHosts:["example.invalid"],fetchImpl});assert.equal(c.byteLength,13);assert.equal(c.redirects.length,1);assert.equal(extract(c,"line 1",b=>b.toString()).text,"Original text");
await assert.rejects(()=>capture({url:"https://example.invalid/start",allowedHosts:["example.invalid"],fetchImpl,maxBytes:3}));
await assert.rejects(()=>capture({url:"https://example.invalid/start",allowedHosts:["example.invalid"],fetchImpl:async()=>new Response(null,{status:302,headers:{location:"https://other.invalid/"}})}));
console.log("PASS source byte capture, bounded streaming, redirects and extraction integrity (synthetic transport)");
})().catch(e=>{console.error(e);process.exitCode=1});
