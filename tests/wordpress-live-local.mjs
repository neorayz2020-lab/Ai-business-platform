// Real, disposable WordPress QA. Deliberately isolated from production DNS/TLS:
// the injectable REST transport maps a fake HTTPS hostname only to a fixed loopback
// fixture. Production's pinned transport is still tested separately and never changed.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWPClient} from '../external-scanner/wordpress.mjs';
import {pinnedJSON} from '../external-scanner/safe-fetch.mjs';
const fixture=new URL(process.env.NOVA_WP_FIXTURE_URL||'http://127.0.0.1:9481');
const fake='https://novablink-wordpress-qa.com';
if(fixture.origin!==fixture.href.replace(/\/$/,'')||fixture.protocol!=='http:'||fixture.hostname!=='127.0.0.1'||!fixture.port||Number(fixture.port)<1024)throw Error('Only local disposable WordPress fixture is permitted');
// Playground 3.1.72 deliberately reloads its first browser request once after boot.
// Warm up without credentials; every authenticated REST request still refuses redirects.
await fetch(fixture.origin+'/',{redirect:'manual',signal:AbortSignal.timeout(20000)});
const data=JSON.parse(await readFile(process.env.NOVA_WP_FIXTURE_CREDENTIALS||'/tmp/novawp-qa-secrets/credentials.json','utf8'));
const authorization='Basic '+Buffer.from(data.username+':'+data.password).toString('base64');
const rest=async(url,{authorization:auth,method='GET',body,contentType='application/json'}={})=>{
 const parsed=new URL(url);
 if(parsed.origin!==fake||!parsed.pathname.startsWith('/wp-json/wp/v2/'))throw Error('Unexpected local fixture route');
 const result=await fetch(fixture.origin+parsed.pathname+parsed.search,{method,headers:{Authorization:auth||authorization,Accept:'application/json',...(body?{'Content-Type':contentType}:{})},body,redirect:'manual',signal:AbortSignal.timeout(20000)});
 if(result.status>=300&&result.status<400)throw Error('Unexpected local fixture redirect: '+result.status+' '+result.headers.get('location'));
 if(!result.ok){const reason=await result.json().catch(()=>({}));throw Error('WordPress fixture HTTP '+result.status+' '+String(reason.code||'unknown'));}
 return result.json();
};
const client=createWPClient(fake,{username:data.username,password:data.password},rest);
const pageUrl=fake+'/wp-json/wp/v2/pages/'+data.pageId+'?context=edit';
const before=await rest(pageUrl);
assert.equal(before.status,'draft');
const me=await client.identity();assert.equal(me.id,data.userId);assert.equal(me.editPages,true);assert.equal(me.upload,true);
const title='Nova QA approved title '+Date.now();
const review=await client.prepare({kind:'title',type:'pages',id:data.pageId,title},me);
assert.equal(review.before.title,before.title.raw);
assert.equal((await rest(pageUrl)).title.raw,before.title.raw);
const applied=await client.apply(review,undefined,me);
let edited=await rest(pageUrl);
assert.equal(edited.title.raw,title);assert.equal(edited.content.raw,before.content.raw);assert.equal(edited.status,before.status);
await client.undo(review,applied,me);
let reverted=await rest(pageUrl);
assert.equal(reverted.title.raw,before.title.raw);assert.equal(reverted.content.raw,before.content.raw);
const mediaPayload={kind:'media',filename:'nova-qa-test.png',mime:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/2sQAAAAASUVORK5CYII='};
const uploadReview=await client.prepare(mediaPayload,me);
const upload=await client.apply(uploadReview,mediaPayload,me);
assert.equal(upload.mime,'image/png');
const media=await rest(fake+'/wp-json/wp/v2/media/'+upload.id+'?context=edit');assert.equal(media.mime_type,'image/png');assert.ok(media.source_url);
const draftReview=await client.prepare({kind:'draft',title:'Nova QA draft',content:'This post must not be published.'},me);
const draft=await client.apply(draftReview,undefined,me);assert.equal(draft.status,'draft');
const draftContent=await rest(fake+'/wp-json/wp/v2/posts/'+draft.id+'?context=edit');assert.equal(draftContent.status,'draft');assert.equal(draftContent.title.raw,'Nova QA draft');
// Assert the production transport will never accept our HTTP/loopback fixture.
await assert.rejects(pinnedJSON(fixture.origin+'/wp-json/wp/v2/users/me',{authorization}));
await assert.rejects(pinnedJSON(fake+'/wp-json/wp/v2/users/me',{authorization,resolve:async()=>[{family:4,address:'127.0.0.1'}]}));
console.log(JSON.stringify({success:true,wordpressVersion:data.wpVersion,applicationPassword:'verified',titleReviewed:true,titleApplied:true,titleUndone:true,contentPreserved:true,mediaUploaded:true,draftOnly:true,productionTransportBlockedLoopback:true},null,2));
