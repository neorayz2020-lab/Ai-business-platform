import {shopifyRoute} from './external-shopify-worker.js';
import {wordpressRoute} from './external-wordpress-worker.js';
const PUBLIC_FIELDS='id,url,origin,platform,verified_at,settings,created_at';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const reply=(obj,status=200,extra={})=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const err=(message,status)=>reply({error:message},status);
const limitText=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function widgetSettings(input){
 let wa=limitText(input?.whatsapp,32).replace(/[^0-9]/g,'');if(wa.startsWith('0'))wa='972'+wa.slice(1);
 let ig=limitText(input?.instagram,80).replace(/^@/,'');
 return {whatsapp:/^[1-9]\d{7,14}$/.test(wa)?wa:'',instagram:/^[a-zA-Z0-9_.]{1,30}$/.test(ig)?ig:'',banner:limitText(input?.banner,180),leads:input?.leads===true,analytics:input?.analytics===true,commerce:input?.analytics===true&&input?.commerce===true,privacyURL:privacyURL(input?.privacyURL)};
}
function privacyURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href.slice(0,500):'';}catch{return '';}}
function publicURL(value){const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||u.href.length>2000)throw Error('Invalid URL');u.hash='';return u.href;}
async function body(request,max=8192){const len=Number(request.headers.get('content-length')||0);if(len>max)throw Error('Large input');const reader=request.body?.getReader();if(!reader)throw Error('Missing input');let n=0;const decoder=new TextDecoder();let text='';for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('Large input');}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}
export async function externalRoute(request,env,{supabaseURL,publishableKey,fetcher=fetch,localScan=null,widgetOrigin=''}){
 const u=new URL(request.url),action=u.pathname.split('/').pop();
 const external=action==='external-widget-config'||action==='external-widget-event';
 const service=env.NOVA_EXTERNAL_SERVICE_ROLE_KEY;
 const scanner=env.NOVA_SCANNER_URL;
 const scanSecret=env.NOVA_SCANNER_SECRET;
 const cors=origin=>({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin'});
 const db=async(path,opts={})=>{
  const r=await fetcher(supabaseURL+'/rest/v1/'+path,{...opts,redirect:'manual',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=representation',...opts.headers},signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('Database operation failed');return r.status===204?null:r.json();
 };
 const scanReady=Boolean(localScan||scanner&&scanSecret);
 const scan=async(path,data)=>{
  if(localScan)return localScan(path,data);
  if(!scanner||!scanSecret||!/^https:\/\/[^/]+(?:\/)?$/.test(scanner))throw Error('Scanner unavailable');
  const r=await fetcher(scanner.replace(/\/$/,'')+path,{method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+scanSecret,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(path==='/wordpress'?45000:16000)});
  if(!r.ok)throw Error('Scan blocked or failed');return r.json();
 };
 try{
 if(external){
  if(!service)return err('Widget unavailable',503);
  const id=u.searchParams.get('id'),origin=request.headers.get('Origin')||'';
  if(!uuid(id)||!origin)return err('Not found',404);
  const rows=await db('external_sites?select='+PUBLIC_FIELDS+'&id=eq.'+id+'&limit=1');
  const site=rows[0];if(!site?.verified_at||site.origin!==origin)return err('Not found',404);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors(origin)});
  if(action==='external-widget-config'&&request.method==='GET')return reply(widgetSettings(site.settings),200,cors(origin));
  if(action==='external-widget-event'&&request.method==='POST'){
   const b=await body(request);
   if(b.consent===true&&['entry','heartbeat','exit','product_view','add','remove','cart_summary','checkout','whatsapp_click'].includes(b.kind)){
    if(!uuid(b.session))return reply({error:'Invalid session'},400,cors(origin));
    const product=typeof b.product==='string'&&/^[a-zA-Z0-9_.-]{1,80}$/.test(b.product)?b.product:'';
    const quantity=Number.isInteger(b.quantity)&&b.quantity>=0&&b.quantity<=10000?b.quantity:0;
    const amount=Number.isInteger(b.amountMinor)&&b.amountMinor>=0&&b.amountMinor<=100000000?b.amountMinor:0;
    const currency=['ILS','USD','EUR','GBP'].includes(b.currency)?b.currency:'ILS';
    if(['product_view','add','remove'].includes(b.kind)&&!product)return reply({error:'Invalid product identifier'},400,cors(origin));
    const data=await db('rpc/external_shop_event',{method:'POST',body:JSON.stringify({p_id:id,p_origin:origin,p_session:b.session,p_kind:b.kind,p_product:product,p_quantity:quantity,p_amount:amount,p_currency:currency})});
    return reply(data===true?{ok:true}:{error:'Event refused'},data===true?200:429,cors(origin));
   }
   if(b.consent===true&&b.kind==='cart'){
    if(!uuid(b.session)||!Array.isArray(b.items)||b.items.length>30)return reply({error:'Invalid cart'},400,cors(origin));
    const minor=v=>Number.isInteger(v)&&v>=0&&v<=100000000?v:0;
    // Only product facts are kept; anything else the page sends (names, addresses, notes) is dropped here.
    const items=b.items.map(i=>({name:limitText(i?.name,160),variant:limitText(i?.variant,120),qty:Number.isInteger(i?.qty)&&i.qty>0&&i.qty<1000?i.qty:0,price:minor(i?.price)})).filter(i=>i.name&&i.qty);
    const data=await db('rpc/external_shop_cart',{method:'POST',body:JSON.stringify({p_id:id,p_origin:origin,p_session:b.session,p_items:items,p_total:minor(b.totalMinor),p_currency:/^[A-Z]{3}$/.test(b.currency)?b.currency:'ILS'})});
    return reply(data===true?{ok:true}:{error:'Event refused'},data===true?200:429,cors(origin));
   }
   if(b.consent!==true||!['lead','visit'].includes(b.kind))return reply({error:'Consent required'},400,cors(origin));
   const data=await db('rpc/external_site_event',{method:'POST',body:JSON.stringify({p_id:id,p_origin:origin,p_kind:b.kind,p_name:limitText(b.name,160),p_contact:limitText(b.contact,200),p_note:limitText(b.note,900)})});
   return reply(data===true?{ok:true}:{error:'Event refused'},data===true?200:429,cors(origin));
  }return err('Method not allowed',405);
 }
 if(request.method!=='POST')return err('Method not allowed',405);
 const auth=request.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return err('יש להתחבר לחשבון',401);
 const who=await fetcher(supabaseURL+'/auth/v1/user',{headers:{apikey:publishableKey,Authorization:auth},signal:AbortSignal.timeout(8000)});
 if(!who.ok)return err('יש להתחבר לחשבון',401);const user=await who.json();if(!uuid(user.id))return err('יש להתחבר לחשבון',401);
 const b=await body(request,1500000);
 if(b.action==='scan'){
  if(!scanReady)return err('שרת הסריקה המאובטח עדיין לא מחובר.',503);
  const quota=await fetcher(supabaseURL+'/rest/v1/rpc/consume_ai_quota',{method:'POST',headers:{apikey:publishableKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_kind:'text',p_cost:1}),signal:AbortSignal.timeout(5000)});if(!quota.ok||(await quota.json()).allowed!==true)return err('מכסת הבקשות אינה זמינה או נוצלה.',429);
  return reply(await scan('/audit',{url:publicURL(b.url)}));
 }
 if(!service)return err('ניהול החיבורים עדיין לא מחובר.',503);
 const mine='user_id=eq.'+user.id;
 if(b.action==='list')return reply({sites:await db('external_sites?select='+PUBLIC_FIELDS+'&'+mine+'&order=created_at.desc&limit=20')});
 if(b.action==='connect_store'){
  let entered;try{entered=new URL(publicURL(/^https?:\/\//i.test(b.url||'')?b.url:'https://'+limitText(b.url,1900)));}catch{return err('הכתובת לא תקינה. לדוגמה: www.mystore.co.il',400);}
  if(!scanReady)return err('שרת הסריקה המאובטח עדיין לא מחובר.',503);
  const quota=await fetcher(supabaseURL+'/rest/v1/rpc/consume_ai_quota',{method:'POST',headers:{apikey:publishableKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_kind:'text',p_cost:1}),signal:AbortSignal.timeout(5000)});if(!quota.ok||(await quota.json()).allowed!==true)return err('מכסת הבקשות אינה זמינה או נוצלה.',429);
  // The address the store really answers on (for example with www) is the one its pages will report from.
  let found;try{found=await scan('/audit',{url:entered.origin+'/'});}catch{return err('לא הצלחנו לפתוח את החנות. בדקו שהכתובת נכונה ושהחנות פתוחה לציבור, בלי סיסמה.',422);}
  const origin=new URL(found.url).origin;if(!origin.startsWith('https://'))return err('החנות חייבת לעבוד בכתובת מאובטחת (https).',400);
  const existing=await db('external_sites?select='+PUBLIC_FIELDS+'&'+mine+'&limit=20'),same=existing.find(x=>x.origin===origin);
  if(same)return reply({site:same});
  if(existing.length>=20)return err('הגעת למגבלת האתרים.',429);
  return reply({site:(await db('external_sites',{method:'POST',body:JSON.stringify({user_id:user.id,url:origin+'/',origin,platform:limitText(found.platform,30)||'Other'})}))[0]});
 }
 if(b.action==='create'){
  const url=publicURL(b.url);if(new URL(url).protocol!=='https:')return err('חיבור רכיבים דורש HTTPS.',400);
  const existing=await db('external_sites?select=id&'+mine+'&limit=20');if(existing.length>=20)return err('הגעת למגבלת האתרים.',429);
  const site=(await db('external_sites',{method:'POST',body:JSON.stringify({user_id:user.id,url,origin:new URL(url).origin,platform:limitText(b.platform,30)||'Other'})}))[0];
  return reply({site});
 }
 if(!uuid(b.id))return err('אתר לא נמצא',404);
 const path='external_sites?id=eq.'+b.id+'&'+mine,site=(await db(path+'&select='+PUBLIC_FIELDS))[0];
 if(!site)return err('אתר לא נמצא',404);
 if(typeof b.action==='string'&&b.action.startsWith('shopify_'))return await shopifyRoute({b,site,user,env,db,reply,err,fetcher,request});
 if(typeof b.action==='string'&&b.action.startsWith('wp_')){
  const quota=async()=>{const r=await fetcher(supabaseURL+'/rest/v1/rpc/consume_ai_quota',{method:'POST',headers:{apikey:publishableKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_kind:'text',p_cost:1}),signal:AbortSignal.timeout(5000)});return r.ok&&(await r.json()).allowed===true;};
  return await wordpressRoute({b,site,user,env,db,scan,reply,err,quota});
 }
 if(b.action==='verify'){
  const quota=await fetcher(supabaseURL+'/rest/v1/rpc/consume_ai_quota',{method:'POST',headers:{apikey:publishableKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_kind:'text',p_cost:1}),signal:AbortSignal.timeout(5000)});if(!quota.ok||(await quota.json()).allowed!==true)return err('מכסת הבקשות אינה זמינה או נוצלה.',429);
  const check=await scan('/verify',{url:site.url,id:site.id,widgetOrigin:widgetOrigin||u.origin});
  const updated=(await db(path,{method:'PATCH',body:JSON.stringify({verified_at:check.verified===true?new Date().toISOString():null})}))[0];
  return reply({site:updated,verified:check.verified===true});
 }
 if(b.action==='disconnect'){await db(path,{method:'DELETE'});return reply({ok:true});}
 if(b.action==='settings'||b.action==='rollback'){
  if(!site.verified_at)return err('אמתו בעלות לפני הפעלת רכיבים.',403);
  let settings=widgetSettings(b.settings);
  if(b.action==='rollback'){const revision=(await db('external_site_revisions?site_id=eq.'+site.id+'&select=before_settings,after_settings&order=created_at.desc&limit=1'))[0];if(!revision)return err('אין שינוי קודם',404);settings=widgetSettings(revision.before_settings);}if((settings.leads||settings.analytics)&&!settings.privacyURL)return err('נדרש קישור HTTPS למדיניות הפרטיות.',400);
  if(b.confirmed!==true)return err('נדרש אישור מפורש לשינוי.',400);
  const changed=await db('rpc/external_site_settings',{method:'POST',body:JSON.stringify({p_id:site.id,p_owner:user.id,p_settings:settings,p_expected:site.settings})});if(changed!==true)return err('ההגדרה השתנתה. רעננו ונסו שוב.',409);
  return reply({site:(await db(path+'&select='+PUBLIC_FIELDS))[0]});
 }
 if(b.action==='revisions')return reply({revisions:await db('external_site_revisions?site_id=eq.'+site.id+'&select=id,before_settings,after_settings,created_at&order=created_at.desc&limit=20')});
 if(b.action==='store_stats')return reply({stats:await db('rpc/external_shop_overview',{method:'POST',body:JSON.stringify({p_id:site.id,p_owner:user.id})})});
 if(b.action==='stats'){const [days,sessions,events,funnel]=await Promise.all([db('external_site_daily?select=day,visits,leads&site_id=eq.'+site.id+'&order=day.desc&limit=30'),db('external_shop_sessions?select=entered_at,last_seen,exited_at&site_id=eq.'+site.id+'&order=entered_at.desc&limit=100'),db('external_shop_events?select=kind,product_id,quantity,amount_minor,currency,created_at&site_id=eq.'+site.id+'&order=created_at.desc&limit=100'),db('rpc/external_shop_funnel',{method:'POST',body:JSON.stringify({p_id:site.id,p_owner:user.id})})]);return reply({days,sessions,events,funnel});}
 return err('פעולה לא נתמכת',400);
 }catch{return err('הבקשה נכשלה או נחסמה על ידי הגנת האבטחה.',400);}
}
