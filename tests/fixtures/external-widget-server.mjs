/* Disposable test server: actual Worker widget handler; PostgREST calls explicitly bridged to
 * a local CI postgres via psql, never a real user database. No arbitrary SQL input. */
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {externalRoute} from '../../external-sites-worker.js';
const site='55555555-0000-0000-0000-000000000001',owner='aaaaaaaa-0000-0000-0000-000000000001',origin='http://127.0.0.1:8791',app='http://127.0.0.1:8792';
const live=process.env.NOVA_QA_POSTGRES==='1';
const settings={whatsapp:'972500000000',instagram:'',banner:'QA widget',leads:true,analytics:true,commerce:true,privacyURL:'https://example.com/privacy'};
const events=[];
const sql=q=>execFileSync('psql',['-h','localhost','-U','postgres','-v','ON_ERROR_STOP=1','-Atc',q],{encoding:'utf8'}).trim();
const q=x=>"'"+String(x??'').replaceAll("'","''")+"'";
if(live)sql('insert into public.external_sites(id,user_id,url,origin,verified_at,settings) values('+[site,owner,origin,origin].map(q).join(',')+',now(),'+q(JSON.stringify(settings))+') on conflict(id) do update set settings=excluded.settings');
const response=x=>Response.json(x);
const fetcher=async(url,opts)=>{const u=new URL(url);if(u.pathname.endsWith('/external_sites'))return response([{id:site,user_id:owner,origin,verified_at:'2026-01-01',settings}]);
 const name=u.pathname.split('/').pop(),b=JSON.parse(opts.body);
 if(name==='external_shop_cart'){const ok=live?sql('select public.external_shop_cart('+[b.p_id,b.p_origin,b.p_session,JSON.stringify(b.p_items)].map(q).join(',')+','+Number(b.p_total)+','+q(b.p_currency)+')')==='t':true;if(ok)events.push({p_kind:'cart',...b});return response(ok);}
 if(name==='external_site_event'||name==='external_shop_event'){
  let accepted=true;
  if(live){
   const args=name==='external_site_event'?[b.p_id,b.p_origin,b.p_kind,b.p_name,b.p_contact,b.p_note]:[b.p_id,b.p_origin,b.p_session,b.p_kind,b.p_product,b.p_quantity,b.p_amount,b.p_currency];
   accepted=sql('select public.'+name+'('+args.map(x=>typeof x==='number'?String(x):q(x)).join(',')+')')==='t';
  }
  if(accepted)events.push(b);return response(accepted);
 }
 throw Error('Unexpected fixture DB request');
};
// A store with its own code that keeps the cart in the browser.
const AVERA='<script>window.AveraPrices={couronne:{now:299}};window.AveraBasketOffer={quote:r=>({total:r.reduce((s,x)=>s+x.count*x.unit,0)})};window.averaAdd=()=>{const k="avera.owner-items.v1",v=JSON.parse(localStorage.getItem(k)||"[]");v.push(["couronne","rose",1,"7"]);localStorage.setItem(k,JSON.stringify(v))}<\/script>';
const tag='<script async src="'+app+'/external-widget.js?id='+site+'"><\/script>',shop={shopify:[],woo:[]};
const page=http.createServer((req,res)=>{
 const send=(type,body)=>{res.writeHead(200,{'Content-Type':type});res.end(body);},json=x=>send('application/json',JSON.stringify(x));
 if(req.url==='/reset'){shop.shopify=[];shop.woo=[];return json({});}
 if(req.url==='/shopify/add'){shop.shopify.push({product_title:'Gold ring',variant_title:'Size 7',quantity:2,final_price:12000,customer:'must not leave'});return json({});}
 if(req.url==='/shopify/cart.js')return json({token:'must not leave',currency:'ILS',total_price:shop.shopify.length*24000,items:shop.shopify});
 if(req.url==='/woo/add'){shop.woo.push({name:'Blue &amp; white shirt',quantity:1,variation:[{attribute:'Size',value:'M'}],prices:{price:'8990'}});return json({});}
 if(req.url==='/wp-json/wc/store/v1/cart')return json({items:shop.woo,billing_address:{email:'must not leave'},totals:{total_price:String(shop.woo.length*8990),currency_code:'ILS',currency_minor_unit:2}});
 const kind=/^\/(shopify|woo|avera)\/(page|second)$/.exec(req.url);
 if(kind)return send('text/html; charset=utf-8','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body class="'+(kind[1]==='woo'?'woocommerce-page':'')+'">'+(kind[1]==='shopify'?'<script>window.Shopify={routes:{root:"/shopify/"}}<\/script>':'')+(kind[1]==='avera'?AVERA:'')+'<h1>'+kind[1]+'</h1><button id="add" onclick="'+(kind[1]==='avera'?'averaAdd()':'fetch(\'/'+kind[1]+'/add\')')+'">Add</button><a id="pay" href="/checkout" onclick="event.preventDefault()">Pay</a>'+tag);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fixture</title><h1>Test storefront</h1><button id="add" onclick="window.dispatchEvent(new CustomEvent(\'novablink:commerce\',{detail:{kind:\'add\',product:\'QA-1\',quantity:2,amountMinor:1500,currency:\'ILS\'}}))">Add fixture cart</button><script async src="'+app+'/external-widget.js?id='+site+'"><\/script>');});page.listen(8791,'127.0.0.1');
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,app);
 if(url.pathname==='/external-widget.js'){res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8'});res.end(await readFile(new URL('../../external-widget.js',import.meta.url)));return;}
 if(url.pathname==='/fixture-results'){let db=null;if(live)db=JSON.parse(sql('select jsonb_build_object(\'leads\',(select count(*) from public.leads where user_id='+q(owner)+' and name=\'Widget QA\'),\'funnel\',public.external_shop_funnel('+q(site)+','+q(owner)+'))'));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({events,db,mode:live?'actual worker handler + real disposable PostgreSQL RPC':'actual worker handler + mocked DB'}));return;}
 const list=[];for await(const chunk of req)list.push(chunk);
 const request=new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(list)})});
 const r=await externalRoute(request,{NOVA_EXTERNAL_SERVICE_ROLE_KEY:'fixture-local-only'},{supabaseURL:'https://fixture-db.test',publishableKey:'fixture-public',fetcher});
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end('fixture failed');}
});server.listen(8792,'127.0.0.1');
