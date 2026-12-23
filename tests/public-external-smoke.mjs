/* Public read-only smoke: no credentials, no screenshots/content capture, no retries.
 * Fixed official demos; exactly one GET and up to four query-free navigation HEADs per demo.
 * Redirects are refused in this smoke to keep the actual total request budget at 25.
 */
import {audit} from '../external-scanner/audit.mjs';
import {safeFetch} from '../external-scanner/safe-fetch.mjs';
import {writeFile} from 'node:fs/promises';
const targets=[
 {expected:'WordPress',url:'https://wp-themes.com/twentytwentyfive/',source:'https://wordpress.org/themes/twentytwentyfive/preview/'},
 {expected:'Shopify',url:'https://dawn-theme-default.myshopify.com/',source:'https://github.com/Shopify/dawn/issues/873'},
 {expected:'Wix',url:'https://www.wix.com/demone2/one-page-harmony',source:'https://www.wix.com/website-template/view/html/wh-1025'},
 {expected:'Squarespace',url:'https://crosby-fluid-demo.squarespace.com/',source:'https://www.squarespace.com/templates/crosby-fluid-demo'},
 {expected:'Webflow',url:'https://axaro0.webflow.io/',source:'https://webflow.com/templates/html/axaro-website-template'}
];
const results=[];
for(const target of targets){
 let gets=0,heads=0;const started=Date.now();
 try{
  const report=await audit(target.url,(url,opts={})=>{
   if(opts.method==='HEAD'){if(++heads>4)throw Error('HEAD budget exceeded');}else if(++gets>1)throw Error('GET budget exceeded');
   return safeFetch(url,{...opts,maxRedirects:0});
  });
  results.push({...target,status:report.platform===target.expected?(report.partial?'matched_partial':'matched'):(report.partial?'platform_unconfirmed_partial':'platform_mismatch'),partial:report.partial,bytesRead:report.bytesRead,detected:report.platform,hasTitle:report.hasTitle,hasDescription:report.hasDescription,hasViewport:report.hasViewport,checkedLinks:report.checkedLinks,brokenLinks:report.brokenLinks.length,unknownLinks:report.unknownLinks,gets,heads,elapsedMs:Date.now()-started});
 }catch(e){results.push({...target,status:'fetch_failed',reason:String(e?.message||e).slice(0,180),gets,heads,elapsedMs:Date.now()-started});}
}
const output={checkedAt:new Date().toISOString(),attempted:results.length,matched:results.filter(r=>r.status==='matched').length,matchedPartial:results.filter(r=>r.status==='matched_partial').length,failed:results.filter(r=>!['matched','matched_partial'].includes(r.status)).length,results};
console.log(JSON.stringify(output,null,2));await writeFile(process.argv[2]||'/tmp/nova-public-scans.json',JSON.stringify(output,null,2)+'\n');
// Network availability is reported as a smoke outcome; does not invalidate deterministic security tests.
