import {createHash,randomBytes} from 'node:crypto';
import {pinnedJSON,validatedURL,safeFetch} from './safe-fetch.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const numeric=x=>Number.isSafeInteger(x)&&x>=1;
const text=(x,max)=>typeof x==='string'?x.trim().slice(0,max):'';
function typeOf(x){if(!['pages','posts'].includes(x))throw Error('Unsupported resource');return x;}
export function snapshot(p){if(!numeric(p.id)||typeof p.title?.raw!=='string'||typeof p.modified_gmt!=='string'||typeof p.content?.raw!=='string')throw Error('WordPress edit data unavailable');
 return {id:p.id,title:p.title.raw,modified:p.modified_gmt,status:p.status,contentHash:hash(p.content.raw),builder:/elementor|et_pb_|wpb_|vc_row|bricks|oxygen/i.test(p.content.raw+JSON.stringify(p.meta||{}))||!!p.template&&/elementor|divi|bricks/i.test(p.template)};
}
function plain(value,max){const v=text(value,max);if(!v||/[<>]/.test(v))throw Error('Plain text required');return v;}
export function createWPClient(origin,credential,transport=pinnedJSON){
 const u=validatedURL(origin);if(u.protocol!=='https:'||u.origin!==origin)throw Error('Canonical HTTPS origin required');
 const username=text(credential?.username,100),password=text(credential?.password,150);if(!username||username.includes(':')||!password)throw Error('Application Password required');
 const authorization='Basic '+Buffer.from(username+':'+password).toString('base64');
 const call=(path,method='GET',data,contentType='application/json')=>transport(u.origin+'/wp-json/wp/v2/'+path,{authorization,method,body:data===undefined?undefined:Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data)),contentType});
 async function identity(){const me=await call('users/me?context=edit');if(!numeric(me.id)||me.capabilities?.edit_posts!==true)throw Error('Insufficient WordPress permissions');return {id:me.id,editPages:me.capabilities?.edit_pages===true,editPosts:true,upload:me.capabilities?.upload_files===true};}
 async function resource(type,id){typeOf(type);if(!numeric(id))throw Error('Invalid resource');return call(type+'/'+id+'?context=edit');}
 async function editable(type,id,me){if(type==='pages'&&!me.editPages)throw Error('Insufficient page permissions');const raw=await resource(type,id);const before=snapshot(raw);if(before.builder)throw Error('Page builder unsupported');
  // Elementor and similar builders often store data in private post meta; inspect public rendered page too.
  // Only use same-origin public HTML. If the published page cannot be checked, deny edits.
  if(before.status==='publish'){
   if(typeof raw.link!=='string'||new URL(raw.link).origin!==u.origin)throw Error('Cannot verify public page');
   const page=await safeFetch(raw.link,{deadline:Date.now()+7000});
   if(page.status!==200||new URL(page.url).origin!==u.origin||/elementor|et_pb_|wpb_|vc_row|bricks|oxygen/i.test(page.body))throw Error('Page builder or inaccessible public page');
  }else if(before.status!=='draft')throw Error('Unsupported content status');
  return before;
 }
 async function prepare(op,me){
   if(op.kind==='title'){const type=typeOf(op.type),id=op.id,title=plain(op.title,160),before=await editable(type,id,me);return {kind:'title',type,id,before,after:{title},version:hash(before)};}
   if(op.kind==='draft'){const title=plain(op.title,160),content=text(op.content,4000);if(/[<>]/.test(content))throw Error('Plain text required');return {kind:'draft',before:null,after:{title,content,status:'draft'}};}
   if(op.kind==='media'){if(!me.upload)throw Error('Upload permission required');const data=media(op);return {kind:'media',before:null,after:{filename:data.filename,mime:data.mime,bytes:data.bytes.length,sha256:createHash('sha256').update(data.bytes).digest('hex')}};}
   throw Error('Unsupported operation');
 }
 async function apply(review,payload,me){
   if(review.kind==='title'){const before=await editable(review.type,review.id,me);if(hash(before)!==review.version)throw Error('Version conflict');const updated=snapshot(await call(review.type+'/'+review.id,'POST',{title:review.after.title}));if(updated.title!==review.after.title||updated.contentHash!==before.contentHash||updated.status!==before.status)throw Error('Remote result did not match preview');return {id:updated.id,version:hash(updated),snapshot:updated};}
   if(review.kind==='draft'){const r=await call('posts','POST',{...review.after,status:'draft'});if(!numeric(r.id)||r.status!=='draft')throw Error('Draft not confirmed');return {id:r.id,status:'draft'};}
   if(review.kind==='media'){const data=media(payload);if(createHash('sha256').update(data.bytes).digest('hex')!==review.after.sha256||data.filename!==review.after.filename||data.mime!==review.after.mime)throw Error('Media changed since preview');if(!me.upload)throw Error('Upload permission required');const boundary='Nova'+randomBytes(18).toString('hex');const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+data.filename+'"\r\nContent-Type: '+data.mime+'\r\n\r\n'),data.bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);const r=await call('media','POST',body,'multipart/form-data; boundary='+boundary);if(!numeric(r.id))throw Error('Upload unconfirmed');return {id:r.id,mime:r.mime_type};}
   throw Error('Unsupported operation');
 }
 async function undo(review,result,me){
   if(review.kind!=='title')throw Error('Removing created drafts/media requires separate deletion approval; not implemented');
   const current=await editable(review.type,review.id,me);if(hash(current)!==result.version)throw Error('Version conflict');
   const restored=snapshot(await call(review.type+'/'+review.id,'POST',{title:review.before.title}));
   if(restored.title!==review.before.title||restored.contentHash!==current.contentHash||restored.status!==current.status)throw Error('Rollback unconfirmed');
   return {id:restored.id,version:hash(restored)};
 }
 return {identity,prepare,apply,undo};
}
function media(op){
 const filename=text(op.filename,80),mime=op.mime,data=op.data;
 if(!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/i.test(filename)||!['image/png','image/jpeg','image/webp'].includes(mime)||typeof data!=='string'||data.length>1400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('Unsupported image');
 const bytes=Buffer.from(data,'base64');if(!bytes.length||bytes.length>1024*1024)throw Error('Upload limit 1MB');
 const valid=mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&/\.png$/i.test(filename):mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&/\.jpe?g$/i.test(filename):bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'&&/\.webp$/i.test(filename);
 if(!valid)throw Error('Image signature mismatch');return {filename,mime,bytes};
}
