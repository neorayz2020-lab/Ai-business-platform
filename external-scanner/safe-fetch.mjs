import {Buffer} from 'node:buffer';
import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';

export function publicIPv4(ip) {
  if(isIP(ip)!==4)return false; // fail closed: IPv6-only hosts unsupported until equally strict policy exists
  const [a,b,c]=ip.split('.').map(Number);
  return !(a===0||a===10||a===127||a>=224||
    (a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
    (a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99))||(a===198&&(b===18||b===19||b===51&&c===100))||
    (a===203&&b===0&&c===113));
}
export function validatedURL(value) {
  const u=new URL(value);
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||u.hostname.includes('%')||
     !u.hostname.includes('.')||isIP(u.hostname)||/\.(localhost|local|internal|home|lan|test|invalid|example)$/i.test(u.hostname)||
     u.hostname.endsWith('.'))throw Error('Address not allowed');
  u.hash='';return u;
}
export async function resolvePinned(url,resolve=lookup) {
  const ips=await resolve(url.hostname,{all:true,verbatim:true});
  // Reject mixed answers including private IPv4. IPv6 records are never connected to and IPv6-only fails closed.
  const ipv4=ips.filter(x=>x.family===4);
  if(!ipv4.length||ipv4.some(x=>!publicIPv4(x.address)))throw Error('Address not allowed');
  return ipv4[0].address;
}
export async function safeFetch(value,{resolve=lookup,requester,deadline=Date.now()+10000,limit=512*1024,method='GET',maxRedirects=3,allowPartial=false}={}) {
  let u=validatedURL(value);
  for(let i=0;i<=maxRedirects;i++){
    if(Date.now()>=deadline)throw Error('Scan timed out');
    const ip=await Promise.race([resolvePinned(u,resolve),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('DNS timed out')),Math.max(1,deadline-Date.now()));t.unref?.();})]);
    const partial=allowPartial===true&&method==='GET';
    const response=await (requester||requestPinned)(u,ip,{deadline,limit:partial?Math.min(limit,512*1024):limit,method,allowPartial:partial});
    if([301,302,303,307,308].includes(response.status)){
      if(i===maxRedirects)throw Error('Redirect limit reached');
      if(!response.headers.location)throw Error('Invalid redirect');
      const next=validatedURL(new URL(response.headers.location,u));
      if(u.protocol==='https:'&&next.protocol!=='https:')throw Error('HTTPS downgrade denied');
      u=next;continue;
    }
    return {...response,url:u.href};
  }
  throw Error('Too many redirects');
}
function requestPinned(u,ip,{deadline,limit,method,authorization,body,contentType,acceptJSON=false,allowPartial=false}) {
 return new Promise((resolve,reject)=>{
  // Use a literal, vetted destination socket IP, original Host and TLS SNI/certificate.
  // No default DNS lookup, proxy, cookies, auth, or pooled sockets.
  const protocol=u.protocol==='https:'?https:http;
  const req=protocol.request({hostname:ip,port:u.protocol==='https:'?443:80,path:u.pathname+u.search,method,
   servername:u.hostname,agent:false,headers:{Host:u.host,'User-Agent':'NovaBlinkSiteAudit/1.0','Accept':acceptJSON?'application/json':'text/html,application/xhtml+xml','Accept-Encoding':'identity',...(authorization?{Authorization:authorization}:{}),...(body?{'Content-Type':contentType,'Content-Length':body.length}:{})}},res=>{
   const status=res.statusCode,headers=res.headers;
   if([301,302,303,307,308].includes(status)||method==='HEAD'){resolve({status,headers,body:''});res.destroy();return;}
   const type=String(headers['content-type']||'');
   if(!(acceptJSON?/^application\/(?:json|problem\+json)(?:;|$)/i:/^(text\/html|application\/xhtml\+xml)(?:;|$)/i).test(type)||headers['content-encoding']&&headers['content-encoding']!=='identity'){res.destroy();reject(Error('Unsupported response format'));return;}
   const partialAllowed=allowPartial===true&&method==='GET'&&!authorization&&!acceptJSON;
   readBoundedBody(res,{limit,declared:Number(headers['content-length']),allowPartial:partialAllowed}).then(value=>resolve({status,headers,...value}),reject);
  });
  const timer=setTimeout(()=>req.destroy(Error('Scan timed out')),Math.max(1,deadline-Date.now()));req.on('close',()=>clearTimeout(timer));req.on('error',reject);req.end(body);
 });
}

/** Store no more than the budget. A public prefix is opt-in for read-only audit only.
 * Cancel the response as soon as the cap is reached; never parse/decompress beyond it.
 * Strict callers reject oversize and do not get partial data. */
export function readBoundedBody(stream,{limit,declared,allowPartial=false}){
 return new Promise((resolve,reject)=>{
  if(!Number.isSafeInteger(limit)||limit<1){stream.destroy();reject(Error('Invalid byte budget'));return;}
  if(Number.isFinite(declared)&&declared>limit&&!allowPartial){stream.destroy();reject(Error('Response too large'));return;}
  let size=0,settled=false;const chunks=[];
  const finish=(partial)=>{if(settled)return;settled=true;resolve({body:Buffer.concat(chunks,size).toString('utf8'),partial,bytesRead:size});};
  const fail=error=>{if(!settled){settled=true;reject(error);}};
  stream.on('error',fail);
  stream.on('data',buf=>{
   if(settled)return;
   const remaining=limit-size;
   if(!allowPartial&&buf.length>remaining){fail(Error('Response too large'));stream.destroy();return;}
   const accepted=buf.subarray(0,Math.max(0,remaining));if(accepted.length)chunks.push(Buffer.from(accepted));size+=accepted.length;
   if(allowPartial&&size>=limit){finish(true);stream.destroy();}
  });
  stream.on('end',()=>finish(false));
  stream.on('aborted',()=>fail(Error('Response aborted')));
  stream.on('close',()=>{if(!settled)fail(Error('Response closed'));});
 });
}
/** Authenticated transport is single-hop and HTTPS only. Caller constructs fixed provider paths.
 * No redirect (including same-origin) may carry authorization. */
export async function pinnedJSON(value,{resolve=lookup,requester,deadline=Date.now()+12000,limit=1024*1024,method='GET',authorization,body,contentType='application/json'}={}) {
 const u=validatedURL(value);if(u.protocol!=='https:'||!authorization||!['GET','POST','DELETE'].includes(method))throw Error('Authenticated HTTPS required');
 const ip=await Promise.race([resolvePinned(u,resolve),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('DNS timed out')),Math.max(1,deadline-Date.now()));t.unref?.();})]);
 const r=await (requester||requestPinned)(u,ip,{deadline,limit,method,authorization,body,contentType,acceptJSON:true});
 if(r.status>=300&&r.status<400)throw Error('Authenticated redirects denied');
 if(r.status<200||r.status>=300||r.partial)throw Error('WordPress API request refused');
 return JSON.parse(r.body);
}
