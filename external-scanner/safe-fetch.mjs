import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';

export function publicIPv4(ip) {
  if(isIP(ip)!==4)return false; // fail closed: IPv6-only hosts unsupported until equally strict policy exists
  const [a,b,c]=ip.split('.').map(Number);
  return !(a===0||a===10||a===127||a>=224||
    (a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
    (a===192&&(b===168||b===0||b===88))||(a===198&&(b===18||b===19||b===51&&c===100))||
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
export async function safeFetch(value,{resolve=lookup,requester,deadline=Date.now()+10000,limit=512*1024,method='GET',maxRedirects=3}={}) {
  let u=validatedURL(value);
  for(let i=0;i<=maxRedirects;i++){
    if(Date.now()>=deadline)throw Error('Scan timed out');
    const ip=await Promise.race([resolvePinned(u,resolve),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('DNS timed out')),Math.max(1,deadline-Date.now()));t.unref();})]);
    const response=await (requester||requestPinned)(u,ip,{deadline,limit,method});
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
function requestPinned(u,ip,{deadline,limit,method,authorization,body,contentType,acceptJSON=false}) {
 return new Promise((resolve,reject)=>{
  // Use a literal, vetted destination socket IP, original Host and TLS SNI/certificate.
  // No default DNS lookup, proxy, cookies, auth, or pooled sockets.
  const protocol=u.protocol==='https:'?https:http;
  const req=protocol.request({hostname:ip,port:u.protocol==='https:'?443:80,path:u.pathname+u.search,method,
   servername:u.hostname,agent:false,headers:{Host:u.host,'User-Agent':'NovaBlinkSiteAudit/1.0','Accept':acceptJSON?'application/json':'text/html,application/xhtml+xml','Accept-Encoding':'identity',...(authorization?{Authorization:authorization}:{}),...(body?{'Content-Type':contentType,'Content-Length':body.length}:{})}},res=>{
   const status=res.statusCode,headers=res.headers;
   if([301,302,303,307,308].includes(status)||method==='HEAD'){resolve({status,headers,body:''});res.destroy();return;}
   const type=String(headers['content-type']||'');if(!(acceptJSON?/^application\/(?:json|problem\+json)(?:;|$)/i:/^(text\/html|application\/xhtml\+xml)(?:;|$)/i).test(type)||Number(headers['content-length'])>limit||headers['content-encoding']&&headers['content-encoding']!=='identity'){res.destroy();reject(Error('Unsupported or oversized response'));return;}
   let n=0,chunks=[];res.on('data',buf=>{n+=buf.length;if(n>limit){res.destroy();reject(Error('Response too large'));}else chunks.push(buf);});
   res.on('end',()=>resolve({status,headers,body:Buffer.concat(chunks).toString('utf8')}));
   res.on('error',reject);
  });
  const timer=setTimeout(()=>req.destroy(Error('Scan timed out')),Math.max(1,deadline-Date.now()));req.on('close',()=>clearTimeout(timer));req.on('error',reject);req.end(body);
 });
}

/** Authenticated transport is single-hop and HTTPS only. Caller constructs fixed provider paths.
 * No redirect (including same-origin) may carry authorization. */
export async function pinnedJSON(value,{resolve=lookup,requester,deadline=Date.now()+12000,limit=1024*1024,method='GET',authorization,body,contentType='application/json'}={}) {
 const u=validatedURL(value);if(u.protocol!=='https:'||!authorization||!['GET','POST','DELETE'].includes(method))throw Error('Authenticated HTTPS required');
 const ip=await Promise.race([resolvePinned(u,resolve),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('DNS timed out')),Math.max(1,deadline-Date.now()));t.unref();})]);
 const r=await (requester||requestPinned)(u,ip,{deadline,limit,method,authorization,body,contentType,acceptJSON:true});
 if(r.status>=300&&r.status<400)throw Error('Authenticated redirects denied');
 if(r.status<200||r.status>=300)throw Error('WordPress API request refused');
 return JSON.parse(r.body);
}
