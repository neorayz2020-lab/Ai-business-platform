import test from 'node:test'; import assert from 'node:assert/strict'; import worker from '../worker.js';
test('public site probe reads anonymous published HTML without cookies or authorization',async()=>{
 const base='https://app.getnovabuild.workers.dev/s/qa-123';
 for(const value of [[{html:'<!doctype html><html>ok</html>'}],[],[{html:'  '}],null]){
  globalThis.fetch=async (url,options)=>{assert.match(url,/published=eq.true/); assert.equal(options.headers.Authorization,undefined); return value===null?new Response('',{status:503}):Response.json(value)};
  const r=await worker.fetch(new Request(base,{method:'HEAD',headers:{Authorization:'Bearer owner'}}),{});
  let ready=!!value?.[0]?.html?.trim(); assert.equal(r.status,ready?200:value===null?502:404); assert.equal(r.headers.get('X-Nova-Public-Site'),ready?'ready':null);
  if(ready){assert.equal(r.headers.get('Cache-Control'),'no-store'); assert.equal(await r.text(),'');}
 }
});
