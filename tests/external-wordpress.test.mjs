import test from 'node:test';
import assert from 'node:assert/strict';
import {pinnedJSON} from '../external-scanner/safe-fetch.mjs';
import {createWPClient} from '../external-scanner/wordpress.mjs';
import {encryptCredentials,decryptCredentials,wordpressRoute} from '../external-wordpress-worker.js';
test('AES-GCM vault binds ciphertext to site and tenant, detects tampering',async()=>{
 const key=Buffer.alloc(32,7).toString('base64'),creds={username:'wordpress-user',password:'application password'};
 const value=await encryptCredentials(key,'site1','owner1',creds);assert.ok(!value.includes(creds.password));
 assert.deepEqual(await decryptCredentials(key,'site1','owner1',value),creds);
 await assert.rejects(decryptCredentials(key,'site2','owner1',value));
 await assert.rejects(decryptCredentials(key,'site1','owner2',value));
 await assert.rejects(decryptCredentials(Buffer.alloc(32,8).toString('base64'),'site1','owner1',value));
});
test('authenticated transport refuses HTTP, private DNS, and all redirects without credential forwarding',async()=>{
 const authorization='Basic TEST';const resolve=async()=>[{address:'93.184.216.34',family:4}];
 let calls=0;
 await assert.rejects(pinnedJSON('https://www.public.com/wp-json/wp/v2/users/me',{authorization,resolve,requester:async(url,ip,o)=>{calls++;assert.equal(ip,'93.184.216.34');assert.equal(o.authorization,authorization);return {status:302,headers:{location:'https://evil.com/'},body:''};}}));assert.equal(calls,1);
 await assert.rejects(pinnedJSON('http://www.public.com/wp-json/wp/v2/users/me',{authorization,resolve}));
 await assert.rejects(pinnedJSON('https://www.public.com/wp-json/wp/v2/users/me',{authorization,resolve:async()=>[{address:'127.0.0.1',family:4}],requester:()=>{throw Error('Must not call');}}));
});
test('WordPress contract title review/update/rollback with version guard, builder blocking, post draft and media',async()=>{
 let page={id:5,title:{raw:'Before'},content:{raw:'Text'},modified_gmt:'2026-12-23T00:00:00',status:'draft',meta:{}};
 let sequence=0,calls=[];
 const transport=async(url,opts)=>{calls.push({url,opts});assert.ok(url.startsWith('https://public.com/wp-json/wp/v2/'));assert.ok(opts.authorization.startsWith('Basic '));
  if(url.includes('users/me'))return {id:1,capabilities:{edit_posts:true,edit_pages:true,upload_files:true}};
  if(url.includes('pages/5')){if(opts.method==='POST'){const payload=JSON.parse(opts.body);assert.deepEqual(Object.keys(payload),['title']);page={...page,title:{raw:payload.title},modified_gmt:'2026-12-23T00:00:0'+(++sequence)};}return structuredClone(page);}
  if(url.endsWith('/posts')){assert.equal(JSON.parse(opts.body).status,'draft');return {id:6,status:'draft'};}
  if(url.endsWith('/media')){assert.ok(opts.contentType.startsWith('multipart/form-data; boundary='));return {id:7,mime_type:'image/png'};}
  throw Error('Unexpected path');
 };
 const client=createWPClient('https://public.com',{username:'editor',password:'password'},transport),me=await client.identity();
 let review=await client.prepare({kind:'title',type:'pages',id:5,title:'After'},me);assert.equal(review.before.title,'Before');assert.equal(page.title.raw,'Before');
 const result=await client.apply(review,undefined,me);assert.equal(result.snapshot.title,'After');
 await client.undo(review,result,me);assert.equal(page.title.raw,'Before');
 review=await client.prepare({kind:'title',type:'pages',id:5,title:'After'},me);page.modified_gmt='different';await assert.rejects(client.apply(review,undefined,me),/Version conflict/);
 page.content.raw='[elementor-template]';await assert.rejects(client.prepare({kind:'title',type:'pages',id:5,title:'After'},me),/builder/);
 const draft=await client.prepare({kind:'draft',title:'Draft title',content:'Only text'},me);assert.equal((await client.apply(draft,undefined,me)).status,'draft');
 const png=Buffer.from([137,80,78,71,13,10,26,10,0]).toString('base64'),payload={kind:'media',filename:'qa.png',mime:'image/png',data:png};const media=await client.prepare(payload,me);assert.equal((await client.apply(media,payload,me)).id,7);
 await assert.rejects(client.apply(media,{...payload,data:Buffer.from([137,80,78,71,13,10,26,10,1]).toString('base64')},me),/changed/);
 await assert.rejects(client.prepare({kind:'publish',title:'Bad'},me));
});
test('WP route returns no secrets and requires ownership-scoped record plus explicit approval',async()=>{
 const site={id:'aaaaaaaa-0000-0000-0000-000000000001',origin:'https://public.com'},user={id:'bbbbbbbb-0000-0000-0000-000000000002'},env={NOVA_WP_CREDENTIAL_KEY:Buffer.alloc(32,1).toString('base64'),NOVA_SCANNER_URL:'https://scanner.com',NOVA_SCANNER_SECRET:'secret'};
 let stored=null,writes=0;
 const db=async(path,opts)=>{if(path.startsWith('external_wordpress_credentials?')){assert.ok(path.includes('owner_id=eq.'+user.id));return stored?[stored]:[];}
  if(path==='external_wordpress_credentials'){stored=JSON.parse(opts.body);writes++;return [stored];}throw Error('Unexpected db call');};
 const route=b=>wordpressRoute({b,site,user,env,db,scan:async(path,p)=>{assert.equal(path,'/wordpress');assert.equal(p.origin,site.origin);return {identity:{id:7,editPosts:true}};},reply:(a,status=200)=>({a,status}),err:(a,status)=>({a,status}),quota:async()=>true});
 assert.equal((await route({action:'wp_connect',username:'editor',password:'secret'})).status,400);assert.equal(writes,0);
 const connected=await route({action:'wp_connect',username:'editor',password:'secret',confirmed:true});assert.equal(connected.status,200);assert.ok(!JSON.stringify(connected).includes('secret'));assert.ok(!stored.cipher.includes('secret'));assert.equal(writes,1);
 const status=await route({action:'wp_status'});assert.ok(!JSON.stringify(status).includes(stored.cipher));
});
test('authenticated JSON does not permit a partial response',async()=>{
 const resolve=async()=>[{family:4,address:'93.184.216.34'}];
 await assert.rejects(pinnedJSON('https://www.public.com/wp-json/wp/v2/users/me',{authorization:'Basic TEST',resolve,requester:async(url,ip,opts)=>{assert.equal(opts.acceptJSON,true);assert.notEqual(opts.allowPartial,true);return {status:200,partial:true,body:'{"id":1}'};}}));
});

test('external Worker rejects another tenant before WordPress credentials or scanner access',async()=>{
 const {externalRoute}=await import('../external-sites-worker.js');
 const user='bbbbbbbb-0000-0000-0000-000000000002',site='aaaaaaaa-0000-0000-0000-000000000001';
 const supabaseURL='https://fixture.invalid',seen=[];
 const env={NOVA_EXTERNAL_SERVICE_ROLE_KEY:'test-service',NOVA_WP_CREDENTIAL_KEY:Buffer.alloc(32,1).toString('base64'),NOVA_SCANNER_URL:'https://scanner.invalid',NOVA_SCANNER_SECRET:'test-scanner'};
 const fetcher=async(url)=>{seen.push(url);
  if(url===supabaseURL+'/auth/v1/user')return Response.json({id:user});
  if(url.startsWith(supabaseURL+'/rest/v1/external_sites?')){
   const params=new URL(url).searchParams;
   assert.equal(params.get('id'),'eq.'+site);assert.equal(params.get('user_id'),'eq.'+user);
   return Response.json([]);
  }
  throw Error('Cross-tenant requests must not access credentials or scanner');
 };
 for(const action of ['wp_connect','wp_prepare','wp_apply','wp_undo','wp_disconnect']){
  const request=new Request('https://novablink.invalid/api/external-sites',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({id:site,action,confirmed:true})});
  const result=await externalRoute(request,env,{supabaseURL,publishableKey:'fixture-key',fetcher});
  assert.equal(result.status,404);
 }
 assert.equal(seen.length,10);
});
