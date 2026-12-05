"use strict";
const {need,gitBlobShaPortable}=require("./integrity.cjs");
// Local, caller-supplied licensed text. No claim of model comprehension.
function createSourceRegistry(){
  const documents=new Map();
  return Object.freeze({
    register(id,text,sections){
      need(typeof id==="string"&&id.trim()&&typeof text==="string"&&text.trim()&&Array.isArray(sections)&&sections.length,"Invalid source");
      const lines=text.split("\n"),index=new Map();
      for(const s of sections){
        need(typeof s.locator==="string"&&s.locator.trim()&&!index.has(s.locator)&&Number.isSafeInteger(s.startLine)&&Number.isSafeInteger(s.endLine)&&s.startLine>=1&&s.endLine>=s.startLine&&s.endLine<=lines.length,"Invalid locator");
        index.set(s.locator,lines.slice(s.startLine-1,s.endLine).join("\n"));
      }
      need(!documents.has(id),"Source ID is immutable; use a new version ID");
      documents.set(id,index);return {id,documentDigest:gitBlobShaPortable(text)};
    },
    read(id,locator){
      const text=documents.get(id)?.get(locator);need(text!==undefined,"Unknown source locator");
      return {reference:{id,locator,contentDigest:gitBlobShaPortable(text)},text};
    },
    verify(ref){
      if(!ref||typeof ref!=="object")return false;
      const text=documents.get(ref.id)?.get(ref.locator);
      return text!==undefined&&gitBlobShaPortable(text)===ref.contentDigest;
    }
  });
}
module.exports={createSourceRegistry};
