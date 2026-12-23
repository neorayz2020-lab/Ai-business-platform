import {encryptCredentials,decryptCredentials} from './external-wordpress-worker.js';
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',typeof x==='string'?enc.encode(x):x));
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
const hmac=async(secret,value)=>crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),typeof value==='string'?enc.encode(value):value);
export const SHOPIFY_SCOPES=['write_products','write_online_store_pages'];
export const API_VERSION='2026-10';
export function canonicalShop(value){const v=String(value||'').trim().toLowerCase();if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/.test(v))throw Error('Invalid Shopify domain');return v;}
export async function validCallback(url,secret,now=Date.now()){
 const params=new URL(url).searchParams;const values=[...params.entries()];if(new Set(values.map(x=>x[0])).size!==values.length||values.length>12||values.some(([k,v])=>!/^\w+$/.test(k)||/[&\r\n]/.test(v)))return false;
 if(!/^[0-9a-f]{64}$/.test(params.get('hmac')||'')||!/^\d{10}$/.test(params.get('timestamp')||'')||Math.abs(now-Number(params.get('timestamp'))*1000)>300000)return false;
 if(!/^[0-9a-f]{64}$/.test(params.get('state')||'')||! /^[a-zA-Z0-9_-]{1,512}$/.test(params.get('code')||''))return false;
 try{canonicalShop(params.get('shop'));}catch{return false;}
 const message=values.filter(([k])=>k!=='hmac').sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('&');
 return equal(hex(await hmac(secret,message)),params.get('hmac'));
}
function cfg(env){if(!env.NOVA_SHOPIFY_CLIENT_ID||!env.NOVA_SHOPIFY_CLIENT_SECRET||!env.NOVA_SHOPIFY_CREDENTIAL_KEY||!/^https:\/\/[^/]+$/.test(env.NOVA_SHOPIFY_APP_ORIGIN||''))return null;try{if(atob(env.NOVA_SHOPIFY_CREDENTIAL_KEY).length!==32)return null;}catch{return null;}return {id:env.NOVA_SHOPIFY_CLIENT_ID,secret:env.NOVA_SHOPIFY_CLIENT_SECRET,key:env.NOVA_SHOPIFY_CREDENTIAL_KEY,origin:env.NOVA_SHOPIFY_APP_ORIGIN};}
const aad=c=>'shopify:'+c.site_id+':'+c.shop;
const safeResponse=(obj,status=200,extra={})=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer',...extra}});
function dbFactory(env,supabaseURL,fetcher){const key=env.NOVA_EXTERNAL_SERVICE_ROLE_KEY;return async(path,opts={})=>{if(!key)throw Error('Unavailable');const r=await fetcher(supabaseURL+'/rest/v1/'+path,{...opts,redirect:'manual',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation',...opts.headers},signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Database operation failed');return r.status===204||opts.headers?.Prefer?.includes('return=minimal')?null:r.json();};}
async function tokenExchange(c,shop,fields,fetcher){const resp=await fetcher('https://'+canonicalShop(shop)+'/admin/oauth/access_token',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,...fields}),signal:AbortSignal.timeout(10000)});if(!resp.ok)throw Error('Token refused');const t=await resp.json();
 const scopes=String(t.scope||'').split(',').filter(Boolean);const allowed=[...SHOPIFY_SCOPES,'read_products','read_online_store_pages'];if(scopes.some(s=>!allowed.includes(s))||SHOPIFY_SCOPES.some(s=>!scopes.includes(s))||typeof t.access_token!=='string'||typeof t.refresh_token!=='string'||!Number.isFinite(t.expires_in)||!Number.isFinite(t.refresh_token_expires_in)||t.expires_in<=0||t.refresh_token_expires_in<=0)throw Error('Missing scopes or expiring token');
 return {access:t.access_token,refresh:t.refresh_token,scope:scopes,expires:Date.now()+t.expires_in*1000,refreshExpires:Date.now()+t.refresh_token_expires_in*1000};
}
export const QUERIES={
 identity:'query NovaIdentity { shop { id myshopifyDomain } currentAppInstallation { accessScopes { handle } } }',
 product:'query NovaProduct($id:ID!){ product(id:$id){ id title descriptionHtml updatedAt status } }',
 page:'query NovaPage($id:ID!){ page(id:$id){ id title body updatedAt isPublished } }',
 productUpdate:'mutation NovaProductUpdate($product:ProductUpdateInput!){ productUpdate(product:$product){ product { id title descriptionHtml updatedAt status } userErrors { field message } } }',
 pageUpdate:'mutation NovaPageUpdate($id:ID!,$page:PageUpdateInput!){ pageUpdate(id:$id,page:$page){ page { id title body updatedAt isPublished } userErrors { field message } } }'
};
async function gql(shop,token,query,variables,fetcher){const r=await fetcher('https://'+canonicalShop(shop)+'/admin/api/'+API_VERSION+'/graphql.json',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':token},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(10000)});if(!r.ok){const e=Error('Shopify API refused');e.status=r.status;throw e;}const out=await r.json();if(out.errors?.length||!out.data)throw Error('Shopify request failed');return out.data;}
async function identity(shop,t,fetcher){const result=await gql(shop,t.access,QUERIES.identity,{},fetcher);if(result.shop?.myshopifyDomain!==shop||!/^gid:\/\/shopify\/Shop\/\d+$/.test(result.shop?.id||'')||SHOPIFY_SCOPES.some(s=>!result.currentAppInstallation?.accessScopes?.some(x=>x.handle===s)))throw Error('Shop identity or scopes could not be verified');return result.shop.id;}
const cookie='__Host-nova_shop_state';
const clearCookie=cookie+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
export async function shopifyCallback(request,env,{supabaseURL,fetcher=fetch}){
 const c=cfg(env);if(!c)return safeResponse({error:'Shopify not configured'},503);
 const url=new URL(request.url),db=dbFactory(env,supabaseURL,fetcher);
 if(request.method!=='GET'||url.origin!==c.origin||!await validCallback(url,c.secret))return safeResponse({error:'OAuth callback refused'},403);
 const state=url.searchParams.get('state'),shop=canonicalShop(url.searchParams.get('shop'));
 const saved=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
 if(!equal(state,saved))return safeResponse({error:'OAuth state refused'},403);
 try{
  const statePath='external_shopify_states?state_hash=eq.'+await hash(state)+'&shop=eq.'+shop+'&claimed=eq.false&expires_at=gt.'+encodeURIComponent(new Date().toISOString());
  const claim=(await db(statePath,{method:'PATCH',body:JSON.stringify({claimed:true})}))[0];
  if(!claim)return safeResponse({error:'Expired or used state'},403);
  const path='external_shopify_connections?site_id=eq.'+claim.site_id+'&owner_id=eq.'+claim.owner_id+'&shop=eq.'+shop;
  const conn=(await db(path+'&status=eq.pending',{method:'PATCH',body:JSON.stringify({status:'exchanging'})}))[0];
  if(!conn)return safeResponse({error:'Connection changed'},409);
  try{
   const t=await tokenExchange(c,shop,{code:url.searchParams.get('code'),expiring:'1'},fetcher);
   const shopID=await identity(shop,t,fetcher),cipher=await encryptCredentials(c.key,aad(conn),conn.owner_id,t);
   const saved=(await db(path+'&status=eq.exchanging',{method:'PATCH',body:JSON.stringify({cipher,scopes:t.scope,shop_id:shopID,status:'connected',updated_at:new Date().toISOString()})}))[0];if(!saved)throw Error('Connection changed');
   return new Response(null,{status:303,headers:{Location:c.origin+'/?shopify=connected','Set-Cookie':clearCookie,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }catch{await db(path+'&status=eq.exchanging',{method:'PATCH',body:JSON.stringify({status:'reconnect',cipher:null})}).catch(()=>{});throw Error('OAuth exchange failed');}
 }catch{return safeResponse({error:'OAuth connection failed; reconnect from NovaBlink'},400,{'Set-Cookie':clearCookie});}
}
function resource(kind,id){if(!['product','page'].includes(kind)||!/^\d{1,18}$/.test(String(id)))throw Error('Invalid resource');return 'gid://shopify/'+(kind==='product'?'Product':'Page')+'/'+id;}
const clean=(x,n)=>{if(typeof x!=='string'||!x.trim()||x.length>n||/[<>]/.test(x))throw Error('Use plain text');return x.trim();};
const encodeHtml=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/\n/g,'<br>');
function snapshot(kind,r){if(!r||typeof r.title!=='string'||typeof r.updatedAt!=='string')throw Error('Resource not found');return {id:r.id,title:r.title,description:kind==='product'?r.descriptionHtml:r.body,updatedAt:r.updatedAt,publication:kind==='product'?r.status:r.isPublished};}
export function createShopifyEditor(shop,token,fetcher=fetch){
 const read=async(kind,id)=>snapshot(kind,(await gql(shop,token,QUERIES[kind],{id},fetcher))[kind]);
 const update=async(kind,id,change)=>{const product=kind==='product',field=product?'descriptionHtml':'body',values={};if(typeof change.title==='string')values.title=change.title;if(typeof change.description==='string')values[field]=change.description;
  const data=await gql(shop,token,QUERIES[product?'productUpdate':'pageUpdate'],product?{product:{id,...values}}:{id,page:values},fetcher);
  const result=data[product?'productUpdate':'pageUpdate'];if(result?.userErrors?.length)throw Error('Shopify refused update');return snapshot(kind,result?.[kind]);};
 async function prepare(p){const kind=p.kind,id=resource(kind,p.id),before=await read(kind,id);if(typeof before.description!=='string'||before.description.length>20000)throw Error('Description too long to safely version');const after={};
  if(p.editTitle===true)after.title=clean(p.title,160);if(p.editDescription===true)after.description=encodeHtml(clean(p.description,4000));if(!Object.keys(after).length)throw Error('No change');
  return {kind,id,before,after,version:await hash(JSON.stringify(before))};}
 async function apply(review){const before=await read(review.kind,review.id);if(await hash(JSON.stringify(before))!==review.version)throw Error('Version conflict');const updated=await update(review.kind,review.id,review.after);
  if(updated.title!==(review.after.title??before.title)||updated.description!==(review.after.description??before.description)||updated.publication!==before.publication)throw Error('Remote result did not match review');return {snapshot:updated,version:await hash(JSON.stringify(updated))};}
 async function undo(review,result){const current=await read(review.kind,review.id);if(await hash(JSON.stringify(current))!==result.version)throw Error('Version conflict');const before={};if('title'in review.after)before.title=review.before.title;if('description'in review.after)before.description=review.before.description;const updated=await update(review.kind,review.id,before);if(updated.title!==review.before.title||updated.description!==review.before.description||updated.publication!==current.publication)throw Error('Rollback unconfirmed');return {snapshot:updated,version:await hash(JSON.stringify(updated))};}
 return {prepare,apply,undo};
}
export async function shopifyRoute({b,site,user,env,db,reply,err,fetcher=fetch,request}){
 const c=cfg(env);if(!c||new URL(request.url).origin!==c.origin)return err('Shopify עדיין לא הוגדר עבור סביבה זו.',503);
 const where='site_id=eq.'+site.id+'&owner_id=eq.'+user.id,path='external_shopify_connections?'+where;
 let conn=(await db(path+'&limit=1'))[0];
 if(b.action==='shopify_status')return reply({configured:true,connected:conn?.status==='connected',status:conn?.status||'unconnected',shop:conn?.shop||'',scopes:conn?.scopes||[]});
 if(b.action==='shopify_disconnect'){
  if(b.confirmed!==true)return err('נדרש אישור',400);
  // Local token and refresh token deleted, including previews and outstanding OAuth states.
  // Merchant must uninstall the app in Shopify admin to revoke the installation itself.
  await db(path,{method:'DELETE'});return reply({ok:true});
 }
 if(b.action==='shopify_start'){
  if(b.confirmed!==true)return err('נדרש אישור חיבור',400);
  const shop=canonicalShop(b.shop);
  if(conn&&conn.shop!==shop)return err('יש לנתק את החנות הקודמת.',409);
  if(conn?.status==='connected'||conn?.status==='refreshing'||conn?.status==='exchanging')return err('חיבור קיים או מתבצע.',409);
  if(!conn){await db('external_shopify_connections?shop=eq.'+shop+'&status=eq.pending&updated_at=lt.'+encodeURIComponent(new Date(Date.now()-600000).toISOString()),{method:'DELETE'});conn=(await db('external_shopify_connections',{method:'POST',body:JSON.stringify({site_id:site.id,owner_id:user.id,shop})}))[0];}
  else {await db(path+'&status=eq.'+conn.status,{method:'PATCH',body:JSON.stringify({status:'pending',cipher:null,updated_at:new Date().toISOString()})});await db('external_shopify_states?'+where,{method:'DELETE'});}
  const state=hex(crypto.getRandomValues(new Uint8Array(32)));
  await db('external_shopify_states',{method:'POST',body:JSON.stringify({state_hash:await hash(state),site_id:site.id,owner_id:user.id,shop,expires_at:new Date(Date.now()+300000).toISOString()})});
  const auth=new URL('https://'+shop+'/admin/oauth/authorize');auth.search=new URLSearchParams({client_id:c.id,scope:SHOPIFY_SCOPES.join(','),redirect_uri:c.origin+'/api/external-shopify-callback',state}).toString();
  return reply({authorizeURL:auth.href},200,{'Set-Cookie':cookie+'='+state+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=300'});
 }
 if(conn?.status!=='connected'||!conn.cipher)return err('יש להתחבר ל-Shopify או לחדש חיבור.',403);
 const reviews='external_shopify_reviews?'+where;
 if(b.action==='shopify_list')return reply({reviews:await db(reviews+'&select=id,review,result,status,created_at&order=created_at.desc&limit=20')});
 const access=async()=>{
  let t=await decryptCredentials(c.key,aad(conn),user.id,conn.cipher);
  if(t.expires>Date.now()+60000)return t.access;
  if(t.refreshExpires<=Date.now())throw Error('Reauthorization required');
  const locked=(await db(path+'&status=eq.connected',{method:'PATCH',body:JSON.stringify({status:'refreshing'})}))[0];if(!locked)throw Error('Concurrent refresh');
  try{
   // The lock can follow a different successful refresh: read the claimed row's cipher rather than stale input.
   t=await decryptCredentials(c.key,aad(locked),user.id,locked.cipher);
   if(t.expires<=Date.now()+60000)t=await tokenExchange(c,conn.shop,{grant_type:'refresh_token',refresh_token:t.refresh},fetcher);
   const cipher=await encryptCredentials(c.key,aad(conn),user.id,t);
   if(!(await db(path+'&status=eq.refreshing',{method:'PATCH',body:JSON.stringify({status:'connected',cipher,scopes:t.scope,updated_at:new Date().toISOString()})})).length)throw Error('Connection changed');
   return t.access;
  }catch{await db(path+'&status=eq.refreshing',{method:'PATCH',body:JSON.stringify({status:'reconnect',cipher:null})}).catch(()=>{});throw Error('Reauthorization required');}
 };
 if(b.action==='shopify_prepare'){
  const editor=createShopifyEditor(conn.shop,await access(),fetcher);
  const review=await editor.prepare(b.payload||{});
  const row=(await db('external_shopify_reviews',{method:'POST',body:JSON.stringify({site_id:site.id,owner_id:user.id,review})}))[0];
  return reply({review:row});
 }
 if(!['shopify_apply','shopify_undo'].includes(b.action)||!uuid(b.reviewID)||b.confirmed!==true)return err('פעולה או אישור חסרים',400);
 const undo=b.action==='shopify_undo',expected=undo?'applied':'pending',active=undo?'undoing':'applying';
 const rpath=reviews+'&id=eq.'+b.reviewID;
 const row=(await db(rpath+'&status=eq.'+expected,{method:'PATCH',body:JSON.stringify({status:active})}))[0];
 if(!row)return err('הפעולה כבר בוצעה או אינה זמינה',409);
 try{
  const editor=createShopifyEditor(conn.shop,await access(),fetcher);
  const result=undo?await editor.undo(row.review,row.result):await editor.apply(row.review);
  const saved=(await db(rpath+'&status=eq.'+active,{method:'PATCH',body:JSON.stringify({status:undo?'undone':'applied',result})}))[0];
  if(!saved)throw Error('Outcome uncertain');return reply({review:saved});
 }catch{await db(rpath+'&status=eq.'+active,{method:'PATCH',body:JSON.stringify({status:'uncertain'})}).catch(()=>{});return err('התוצאה לא אומתה. בדקו באתר, אין ניסיון חוזר אוטומטי.',409);}
}
export async function shopifyUninstall(request,env,{supabaseURL,fetcher=fetch}){
 const c=cfg(env);if(!c)return safeResponse({},503);
 if(request.method!=='POST'||request.headers.get('X-Shopify-Topic')!=='app/uninstalled')return safeResponse({},400);
 const db=dbFactory(env,supabaseURL,fetcher);
 try{
  const reader=request.body.getReader();let n=0,chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>65536){await reader.cancel();return safeResponse({},413);}chunks.push(value);}
  const raw=new Uint8Array(n);let at=0;for(const chunk of chunks){raw.set(chunk,at);at+=chunk.length;}
  if(!equal(b64(await hmac(c.secret,raw)),request.headers.get('X-Shopify-Hmac-Sha256')))return safeResponse({},401);
  const body=JSON.parse(new TextDecoder().decode(raw));const shop=canonicalShop(body.myshopify_domain);
  if(shop!==canonicalShop(request.headers.get('X-Shopify-Shop-Domain'))||!/^\d+$/.test(String(body.id)))return safeResponse({},400);
  const digest=await hash(raw);
  if((await db('external_shopify_webhooks?digest=eq.'+digest+'&limit=1')).length)return safeResponse({ok:true});
  const path='external_shopify_connections?shop=eq.'+shop+'&shop_id=eq.'+encodeURIComponent('gid://shopify/Shop/'+body.id);
  const conn=(await db(path+'&limit=1'))[0];
  // A delayed uninstall must not erase a currently working fresh installation. Check a still-valid token.
  if(conn?.cipher){const t=await decryptCredentials(c.key,aad(conn),conn.owner_id,conn.cipher);
   if(t.expires>Date.now()+5000){try{await identity(shop,t,fetcher);return safeResponse({ok:true,ignored:'active installation'});}catch(e){if(e.status!==401&&e.status!==403)return safeResponse({},503);/* token revoked */}}
   // Drop secrets; merchant explicitly reconnects after any uncertain provider event.
   await db(path,{method:'DELETE'});
  }
  await db('external_shopify_webhooks',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({digest})});
  return safeResponse({ok:true});
 }catch{return safeResponse({},400);}
}
