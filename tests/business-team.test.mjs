import test from 'node:test';import assert from 'node:assert/strict';import worker from '../worker.js';
test('all ten agents dispatch server-owned work and never publish/spend or invent data',async()=>{
 const calls=[];globalThis.fetch=async(url,init={})=>{calls.push(String(url));const u=String(url);if(u.includes('/auth/v1/user'))return Response.json({id:'owner'});if(u.includes('/business_profiles'))return Response.json([{business_name:'Example',industry:'fitness'}]);if(u.includes('/ad_metrics'))return Response.json([{spend:50,clicks:10,leads:2}]);if(u.includes('/rpc/consume_ai_quota'))return Response.json({allowed:true});if(u.includes('functions/v1/'))return Response.json({draft:true});throw Error(u);};
 const AI={run:async(model,args)=>model.includes('lucid')?{image:'iVBORfoo'}:{response:args.messages[0].content.includes('catalogue planner')?'{"products":[{"name":"Test","description":"test"}]}':args.messages[0].content.includes('three distinct social post')?JSON.stringify({variants:[1,2,3].map(i=>({headline:'Post '+i,primaryText:'Body '+i,cta:'Contact'}))}):'draft text'}};
 for(const kind of ['website','store','logo','image','posts','ads','leads','seo','research','performance']){
  const r=await worker.fetch(new Request('https://app.getnovabuild.workers.dev/api/team-task',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({agent:kind,task:'Build test project',name:'Example'})}),{AI});assert.equal(r.status,200,kind);const body=await r.json();assert.equal(body.agent,kind);assert.equal(body.externalActionPerformed,false);if(kind==='posts')assert.equal(body.result.campaigns[0].variants.length,3);
 }
 assert.ok(calls.every(x=>!/publish|create_order|charge/i.test(x)));assert.ok(calls.some(x=>x.includes('business-trends')));assert.ok(calls.some(x=>x.includes('generate-website')));
});

test('independent task does not read saved profile or performance data, malformed posts fail visibly',async()=>{
 const calls=[];globalThis.fetch=async(url)=>{calls.push(String(url));if(String(url).includes('/auth/v1/user'))return Response.json({id:'owner'});if(String(url).includes('/rpc/consume_ai_quota'))return Response.json({allowed:true});throw Error(String(url));};
 const env={AI:{run:async()=>({response:'not structured JSON'})}};
 const request=agent=>new Request('https://app.getnovabuild.workers.dev/api/team-task',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({agent,task:'Draft for another business',noBusiness:true})});
 assert.equal((await worker.fetch(request('posts'),env)).status,502);
 assert.equal((await worker.fetch(request('performance'),env)).status,409);
 assert.ok(calls.every(x=>!x.includes('/business_profiles')&&!x.includes('/ad_metrics')));
});
