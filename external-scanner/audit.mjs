import { safeFetch,validatedURL } from './safe-fetch.mjs';
const clean=(x='')=>String(x).replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|quot|lt|gt|#[0-9]+);/g,' ').replace(/\s+/g,' ').trim().slice(0,1000);
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]]));
const absolute=(raw,base)=>{try{return validatedURL(new URL(raw,base)).href;}catch{return '';}};
export function inspectHTML(html,url) {
 const source=String(html).slice(0,524288), visible=source.replace(/<!--[^]*?(?:-->|$)|<(script|style|template|noscript)\b[^>]*>[^]*?(?:<\/\1\s*>|$)/gi,' ');
 const meta={};for(const m of visible.matchAll(/<meta\b[^>]*>/gi)){const a=attrs(m[0]);if(a.name||a.property)meta[(a.name||a.property).toLowerCase()]=a.content||'';}
 const title=clean(source.match(/<title\b[^>]*>([^]*?)<\/title>/i)?.[1]);const headings=[...visible.matchAll(/<h[1-3]\b[^>]*>([^]*?)<\/h[1-3]>/gi)].map(m=>clean(m[1])).filter(Boolean).slice(0,12);
 const images=[...visible.matchAll(/<img\b[^>]*>/gi)].map(m=>{const a=attrs(m[0]);return {url:absolute(a.src||'',url),alt:clean(a.alt)}}).filter(x=>x.url&&x.url!==url).slice(0,8);
 const links=[...new Set([...visible.matchAll(/<a\b[^>]*>/gi)].map(m=>attrs(m[0]).href||'').filter(x=>x&&!x.startsWith('#')).map(x=>absolute(x,url)).filter(x=>x&&new URL(x).origin===new URL(url).origin&&x!==url&&!new URL(x).search&&!/(?:^|[\/._-])(logout|signout|delete|remove|cart|checkout|account|admin|login|order|purchase|add-to-cart)(?:[\/._-]|$)/i.test(new URL(x).pathname)))].slice(0,4);
 const platform=/cdn\.shopify\.com|Shopify\.theme|myshopify\.com/i.test(source)?'Shopify':/wixstatic|wixsite\.com|wix-thunderbolt/i.test(source)?'Wix':/squarespace-cdn|static1\.squarespace|squarespace\.com/i.test(source)?'Squarespace':/data-wf-(?:site|page)|webflow\.css|webflow\.js|webflow\.io/i.test(source)?'Webflow':/wp-content|wp-json|wordpress/i.test(source)?'WordPress':/squarespace/i.test(source)?'Squarespace':/webflow/i.test(source)?'Webflow':'Other';
 const logo=images.find(x=>/logo|לוגו/i.test(x.alt+' '+x.url))?.url||'';
 const phone=visible.match(/href\s*=\s*["']tel:([^"']+)/i)?.[1]||'';
 return {platform,elementor:/elementor|divi-builder|wpbakery/i.test(source),name:clean(meta['og:site_name']||title||headings[0]),description:clean(meta.description||meta['og:description']),services:headings.slice(1).join(' · ').slice(0,1000),headings,logo,images,phone:clean(phone),colors:[...new Set(source.match(/#[0-9a-f]{6}\b/gi)||[])].slice(0,8),hasTitle:!!title,hasDescription:!!meta.description,hasViewport:!!meta.viewport,hasCTA:/tel:|mailto:|wa\.me|<form\b/i.test(visible),links};
}
export async function audit(url,fetcher=safeFetch){
 const started=Date.now(),deadline=started+12000;
 const page=await fetcher(url,{deadline,allowPartial:true});if(page.status!==200)throw Error('Public page did not return HTTP 200');
 const result=inspectHTML(page.body,page.url);
 const partial=page.partial===true;
 const linkResults=partial?[]:await Promise.all(result.links.map(async url=>{try{const r=await fetcher(url,{method:'HEAD',deadline,limit:1024});return {url,status:r.status};}catch{return {url,status:null};}}));
 return {...result,links:partial?[]:result.links,partial,bytesRead:page.bytesRead??null,url:page.url,htmlFetchMs:Date.now()-started,brokenLinks:linkResults.filter(x=>[404,410].includes(x.status)),checkedLinks:linkResults.length,unknownLinks:linkResults.filter(x=>x.status===null||[403,405,429].includes(x.status)).length,measurement:partial?'Bounded HTML prefix only; report incomplete; no links checked':'HTML-only; actual rendering/mobile speed not tested'};
}
