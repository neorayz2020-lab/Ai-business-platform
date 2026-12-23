import {safeFetch} from './safe-fetch.mjs';
/** The code must be present in the public HTML of the store's own home page. Shop home pages are often larger than 512KB. */
export async function verifyInstall({url,id,widgetOrigin},fetcher=safeFetch){
 if(!/^[a-f0-9-]{36}$/.test(id)||!/^https:\/\/[^/]+$/.test(widgetOrigin))throw Error('Invalid confirmation');
 const root=new URL(url).origin,r=await fetcher(root,{limit:4*1024*1024});
 const scripts=[...r.body.replace(/<!--[^]*?-->/g,'').matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(x=>x[1]);
 return {verified:r.status===200&&new URL(r.url).origin===root&&scripts.includes(widgetOrigin+'/api/external-widget.js?id='+id)};
}
