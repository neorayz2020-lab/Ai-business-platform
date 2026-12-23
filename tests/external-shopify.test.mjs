import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {canonicalShop,validCallback,shopifyCallback,shopifyRoute,shopifyUninstall,createShopifyEditor,SHOPIFY_SCOPES} from '../external-shopify-worker.js';
const secret='test-secret',state='a'.repeat(64),shop='fixture.myshopify.com',origin='https://app.example.com',site='aaaaaaaa-0000-0000-0000-000000000001',owner='bbbbbbbb-0000-0000-0000-000000000002';
const env={NOVA_SHOPIFY_CLIENT_ID:'client',NOVA_SHOPIFY_CLIENT_SECRET:secret,NOVA_SHOPIFY_CREDENTIAL_KEY:Buffer.alloc(32,1).toString('base64'),NOVA_SHOPIFY_APP_ORIGIN:origin,NOVA_EXTERNAL_SERVICE_ROLE_KEY:'server'};
function callback(overrides={}){const params={code:'code',state,shop,timestamp:String(Math.floor(Date.now()/1000)),...overrides};const message=Object.entries(params).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('&');return origin+'/api/external-shopify-callback?'+new URLSearchParams({...params,hmac:createHmac('sha256',secret).update(message).digest('hex')});}
test('canonical domain, signed timestamp and callback duplicate checks',async()=>{
 assert.equal(canonicalShop(shop),shop);
 for(const v of ['https://fixture.myshopify.com','fixture.myshopify.com.evil.com','fixture.myshopify.com@evil.com','fixture.myshopify.com:443','127.0.0.1','fixture.myshopify.com/abc'])assert.throws(()=>canonicalShop(v));
 assert.ok(await validCallback(callback(),secret));
 assert.equal(await validCallback(callback({timestamp:'1000000000'}),secret),false);
 assert.equal(await validCallback(callback()+'&shop=evil.myshopify.com',secret),false);
 assert.equal(await validCallback(callback().replace('code=code','code=bad'),secret),false);
});
test('OAuth state browser and owner binding, one-time claim and encrypted token, no replay',async()=>{
 let used=false,tokenCalls=0,stored;
 const fetcher=async(url,opts)=>{const u=new URL(url);
  if(u.pathname.endsWith('/external_shopify_states')){if(used)return Response.json([]);used=true;return Response.json([{site_id:site,owner_id:owner,shop}]);}
  if(u.pathname.endsWith('/external_shopify_connections')){assert.equal(u.searchParams.get('owner_id'),'eq.'+owner);const b=JSON.parse(opts.body);if(b.status==='exchanging')return Response.json([{site_id:site,owner_id:owner,shop}]);stored=b;return Response.json([{site_id:site,owner_id:owner,shop,...b}]);}
  if(u.pathname==='/admin/oauth/access_token'){tokenCalls++;assert.equal(u.hostname,shop);assert.equal(opts.redirect,'manual');assert.equal(opts.body.get('expiring'),'1');return Response.json({access_token:'access-token',refresh_token:'refresh-token',scope:SHOPIFY_SCOPES.join(','),expires_in:3600,refresh_token_expires_in:7776000});}
  if(u.pathname.endsWith('/graphql.json'))return Response.json({data:{shop:{id:'gid://shopify/Shop/1',myshopifyDomain:shop},currentAppInstallation:{accessScopes:SHOPIFY_SCOPES.map(handle=>({handle}))}}});
  throw Error('unexpected '+url);
 };
 const run=cookie=>shopifyCallback(new Request(callback(),{headers:{cookie}}),env,{supabaseURL:'https://db.example.com',fetcher});
 assert.equal((await run('__Host-nova_shop_state=wrong')).status,403);assert.equal(tokenCalls,0);
 assert.equal((await run('__Host-nova_shop_state='+state)).status,303);assert.equal(tokenCalls,1);assert.ok(stored.cipher&&!stored.cipher.includes('access-token')&&!stored.cipher.includes('refresh-token'));assert.equal(stored.status,'connected');
 assert.equal((await run('__Host-nova_shop_state='+state)).status,403);assert.equal(tokenCalls,1);
});
test('Shopify start validates shop, scopes, tenant and no secret in browser; disabled if not configured',async()=>{
 const inputs=[];
 const db=async(path,opts)=>{inputs.push([path,opts]);if(path.includes('?'))return [];return [{site_id:site,owner_id:owner,shop}];};
 const run=(b,settings=env)=>shopifyRoute({b,site:{id:site},user:{id:owner},env:settings,db,reply:(obj,status=200,headers)=>({obj,status,headers}),err:(obj,status)=>({obj,status}),request:new Request(origin+'/api/external-sites')});
 assert.equal((await run({action:'shopify_status'},{})).status,503);
 assert.equal((await run({action:'shopify_start',shop,confirmed:false})).status,400);
 const r=await run({action:'shopify_start',shop,confirmed:true});assert.equal(r.status,200);const authURL=new URL(r.obj.authorizeURL);assert.equal(authURL.hostname,shop);assert.equal(authURL.searchParams.get('scope'),SHOPIFY_SCOPES.join(','));assert.ok(!r.obj.authorizeURL.includes(secret));assert.ok(r.headers['Set-Cookie'].includes('HttpOnly'));
 assert.ok(inputs.some(([path])=>path.includes('owner_id=eq.'+owner)));const stateRow=JSON.parse(inputs.find(([path])=>path==='external_shopify_states')[1].body);assert.equal(stateRow.owner_id,owner);assert.notEqual(stateRow.state_hash,authURL.searchParams.get('state'));
});
test('reviewed product/page edits and undo, only allowed fields, version conflict',async()=>{
 let product={id:'gid://shopify/Product/1',title:'Before',descriptionHtml:'Original',updatedAt:'1',status:'ACTIVE'};
 let page={id:'gid://shopify/Page/2',title:'Page',body:'Original',updatedAt:'1',isPublished:true};
 const fetcher=async(url,opts)=>{assert.equal(new URL(url).hostname,shop);assert.equal(opts.redirect,'manual');const {query,variables}=JSON.parse(opts.body);
  if(query.includes('NovaProductUpdate')){assert.ok(Object.keys(variables.product).every(k=>['id','title','descriptionHtml'].includes(k)));product={...product,...variables.product,updatedAt:String(Number(product.updatedAt)+1)};return Response.json({data:{productUpdate:{product,userErrors:[]}}});}
  if(query.includes('NovaPageUpdate')){assert.ok(Object.keys(variables.page).every(k=>['title','body'].includes(k)));page={...page,...variables.page,updatedAt:String(Number(page.updatedAt)+1)};return Response.json({data:{pageUpdate:{page,userErrors:[]}}});}
  return Response.json({data:query.includes('NovaProduct')?{product}:{page}});
 };
 const ed=createShopifyEditor(shop,'token',fetcher);
 const r=await ed.prepare({kind:'product',id:1,editTitle:true,title:'New',price:0,publish:true});assert.equal(product.title,'Before');const applied=await ed.apply(r);assert.equal(product.title,'New');assert.equal(product.status,'ACTIVE');await ed.undo(r,applied);assert.equal(product.title,'Before');
 const p=await ed.prepare({kind:'page',id:2,editDescription:true,description:'Revised'});const result=await ed.apply(p);assert.equal(page.body,'Revised');await ed.undo(p,result);assert.equal(page.body,'Original');const conflict=await ed.prepare({kind:'page',id:2,editTitle:true,title:'Changed'});page.updatedAt='999';await assert.rejects(ed.apply(conflict),/Version conflict/);await assert.rejects(ed.prepare({kind:'order',id:1,editTitle:true,title:'Bad'}));
});

test('uninstall HMAC, signed body shop matching, deduplication',async()=>{
 const payload=JSON.stringify({id:1,myshopify_domain:shop}),signature=createHmac('sha256',secret).update(payload).digest('base64');
 let seen=false,writes=0;
 const fetcher=async(url,opts)=>{const u=new URL(url);if(u.pathname.endsWith('/external_shopify_webhooks')){if(opts.method==='POST'){seen=true;writes++;return new Response(null,{status:204});}return Response.json(seen?[{}]:[]);}if(u.pathname.endsWith('/external_shopify_connections'))return Response.json([]);throw Error('Unexpected');};
 const run=(sig=signature,domain=shop)=>shopifyUninstall(new Request(origin+'/api/external-shopify-uninstall',{method:'POST',headers:{'X-Shopify-Topic':'app/uninstalled','X-Shopify-Shop-Domain':domain,'X-Shopify-Hmac-Sha256':sig},body:payload}),env,{supabaseURL:'https://db.example.com',fetcher});
 assert.equal((await run('invalid')).status,401);assert.equal((await run(signature,'other.myshopify.com')).status,400);assert.equal(writes,0);assert.equal((await run()).status,200);assert.equal((await run()).status,200);assert.equal(writes,1);
});
