import http from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {audit} from './audit.mjs';
import {safeFetch} from './safe-fetch.mjs';
import {createWPClient} from './wordpress.mjs';
const key=process.env.NOVA_SCANNER_SECRET||'';
if(key.length<32)throw Error('Set NOVA_SCANNER_SECRET');
const authorized=v=>{const a=Buffer.from(v||''),b=Buffer.from('Bearer '+key);return a.length===b.length&&timingSafeEqual(a,b);};
let active=0;
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
 if(req.method!=='POST'||!authorized(req.headers.authorization))return send(401,{error:'Unauthorized'});
 if(active>=3)return send(429,{error:'Scanner busy'});active++;
 try{
  let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>(req.url==='/wordpress'?1500000:4096)){return send(413,{error:'Invalid input'});}chunks.push(chunk);}
  const input=JSON.parse(Buffer.concat(chunks));if(req.url==='/audit')return send(200,await audit(input.url));
  if(req.url==='/wordpress'){
   const client=createWPClient(input.origin,input.credentials);
   const me=await client.identity();
   if(input.operation==='connect')return send(200,{identity:me});
   if(input.operation==='prepare')return send(200,{review:await client.prepare(input.payload,me)});
   if(input.operation==='apply')return send(200,{result:await client.apply(input.review,input.payload,me)});
   if(input.operation==='undo')return send(200,{result:await client.undo(input.review,input.result,me)});
   return send(400,{error:'Unsupported operation'});
  }
  if(req.url==='/verify'){
   if(!/^[a-f0-9-]{36}$/.test(input.id)||!/^https:\/\/[^/]+$/.test(input.widgetOrigin))return send(400,{error:'Invalid confirmation'});
   const root=new URL(input.url).origin;const r=await safeFetch(root);const scripts=[...r.body.replace(/<!--[^]*?-->/g,'').matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(x=>x[1]);
   const expected=input.widgetOrigin+'/api/external-widget.js?id='+input.id;
   return send(200,{verified:r.status===200&&new URL(r.url).origin===new URL(input.url).origin&&scripts.includes(expected)});
  }return send(404,{error:'Unknown operation'});
 }catch{return send(400,{error:'Public scan failed or blocked by security policy'});}finally{active--;}
});server.requestTimeout=15000;server.headersTimeout=5000;server.listen(Number(process.env.PORT||8788),'0.0.0.0');
