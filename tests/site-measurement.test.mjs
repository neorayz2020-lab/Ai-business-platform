import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import worker from '../worker.js';import {SITE_MEASUREMENT_SCRIPT} from '../site-measurement-runtime.js';
const origin='https://app.getnovabuild.workers.dev', env={ASSETS:{fetch:async()=>new Response('asset')}};
test('old sites remain byte-identical and only explicitly enabled public sites get hash-restricted code',async()=>{
 const original='<html><body>Hello</body></html>';
 let enabled=false;globalThis.fetch=async()=>Response.json([{html:original,analytics_enabled:enabled}]);
 let res=await worker.fetch(new Request(origin+'/s/demo-site'),env);
 assert.equal(await res.text(),original);assert.doesNotMatch(res.headers.get('content-security-policy'),/allow-scripts/);
 enabled=true;res=await worker.fetch(new Request(origin+'/s/demo-site'),env);
 const csp=res.headers.get('content-security-policy');const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(SITE_MEASUREMENT_SCRIPT))).toString('base64');
 assert.ok(csp.includes("script-src 'sha256-"+hash+"'"));assert.match(csp,/sandbox allow-scripts allow-forms/);assert.doesNotMatch(csp,/allow-same-origin/);assert.match(csp,/connect-src https:\/\/app.getnovabuild.workers.dev\/api\/site-measurement/);
 assert.match(await res.text(),/<script>/);
});
test('measurement route forwards only limited event fields, rejects oversized/invalid payloads',async()=>{
 const p={slug:'demo-site',id:'c1123456-1111-4111-8111-111111111111',event:'start',seconds:0,version:1,secret:'never forwarded'};
 let n=0;globalThis.fetch=async(url,opts)=>{n++;assert.match(url,/record_site_measurement$/);assert.deepEqual(JSON.parse(opts.body),{p_slug:p.slug,p_visit:p.id,p_event:p.event,p_seconds:0,p_version:1});return Response.json(true)};
 const call=body=>worker.fetch(new Request(origin+'/api/site-measurement',{method:'POST',headers:{'Content-Type':'text/plain'},body}),env);
 assert.equal((await call(JSON.stringify(p))).status,200);
 assert.equal((await call(JSON.stringify({...p,version:0}))).status,400);
 assert.equal((await call('x'.repeat(520))).status,413);assert.equal(n,1);
});
test('sandboxed runtime starts only after accept and sends no exit after withdrawal; page reset asks again',()=>{
 const events=[],listeners={};
 const doc={documentElement:{lang:'he'},createElement(tag){return {tag,children:[],style:{},attrs:{},handlers:{},append(...children){this.children.push(...children)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.handlers[k]=fn},focus(){this.focused=true}}},querySelector:()=>null};
 doc.body=doc.createElement('body');doc.body.prepend=x=>doc.body.children.unshift(x);
 vm.runInNewContext(SITE_MEASUREMENT_SCRIPT,{document:doc,navigator:{webdriver:false},location:new URL(origin+'/s/demo-site'),window:{addEventListener:(k,fn)=>listeners[k]=fn},crypto,URL,Date,fetch:async(_,opts)=>{events.push(JSON.parse(opts.body));assert.equal(opts.credentials,'omit')}});
 let panel=doc.body.children[0],settings=doc.body.children[1],yes=panel.children[1],no=panel.children[2];assert.equal(events.length,0);
 no.handlers.click();assert.equal(events.length,0);settings.handlers.click();yes.handlers.click();assert.equal(events.length,1);assert.equal(events[0].event,'start');
 settings.handlers.click();no.handlers.click();listeners.pagehide();assert.equal(events.length,1);
});
test('migration explicitly gates public events and owner scoped aggregate',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261223132400_site_measurement.sql',import.meta.url),'utf8');
 assert.match(sql,/where slug=p_slug and published and analytics_enabled/);assert.match(sql,/s.user_id=auth.uid\(\)/);assert.match(sql,/revoke all on public.site_measurement_visits from public,anon,authenticated/);
});
test('the off-screen anti-spam field of older sites no longer widens the page, and stays in the form',async()=>{
 const old='<html><body><form><div style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden" aria-hidden="true"><label>x<input name="company_website"></label></div></form></body></html>';
 globalThis.fetch=async()=>Response.json([{html:old,analytics_enabled:false}]);
 const out=await (await worker.fetch(new Request(origin+'/s/demo-site'),env)).text();
 assert.doesNotMatch(out,/-10000px/);assert.match(out,/clip-path:inset\(50%\)/);assert.match(out,/name="company_website"/);
});
