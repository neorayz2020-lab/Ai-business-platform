import {Buffer} from 'node:buffer';
import {safeFetch} from './safe-fetch.mjs';
/** Transport for hosts whose node:https cannot pin an address (Supabase functions). safeFetch has already checked the
 * DNS answer and calls this once per hop. HTTPS only: the certificate must match the public name, so an answer that
 * changes to an internal address between the check and the connection cannot complete a request. No cookies or login. */
export async function webRequester(u,_ip,{deadline,limit,method,allowPartial=false},fetcher=fetch){
 if(u.protocol!=='https:')throw Error('HTTPS required');
 const r=await fetcher(u.href,{method,redirect:'manual',credentials:'omit',headers:{'User-Agent':'NovaBlinkSiteAudit/1.0',Accept:'text/html,application/xhtml+xml'},signal:AbortSignal.timeout(Math.max(1,deadline-Date.now()))});
 const headers=Object.fromEntries(r.headers),done={status:r.status,headers,body:''};
 if([301,302,303,307,308].includes(r.status)||method==='HEAD'){await r.body?.cancel();return done;}
 if(!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(headers['content-type']||'')){await r.body?.cancel();throw Error('Unsupported response format');}
 const reader=r.body?.getReader(),chunks=[];let size=0,partial=false;
 while(reader){
  const {done:end,value}=await reader.read();if(end)break;
  const room=limit-size;
  if(value.length>room&&!allowPartial){await reader.cancel();throw Error('Response too large');}
  chunks.push(value.subarray(0,room));size+=Math.min(room,value.length);
  if(allowPartial&&size>=limit){partial=true;await reader.cancel();break;}
 }
 return {...done,body:Buffer.concat(chunks,size).toString('utf8'),partial,bytesRead:size};
}
export const webFetch=(url,options={})=>{const u=new URL(url);if(u.protocol==='http:')u.protocol='https:';return safeFetch(u.href,{...options,requester:webRequester});};
