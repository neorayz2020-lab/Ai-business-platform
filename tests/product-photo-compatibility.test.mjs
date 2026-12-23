import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
const source=readFileSync(new URL('../ecommerce.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  const PRODUCT_PHOTO_LIMIT='),source.indexOf("  $('productUpload')?.addEventListener('change'"));
const MB=1024*1024;
const file=(type,size=100,name='photo')=>({type,size,name});
function harness({decode=true,encodes=[],width=4032,height=3024,onDecode,uploadError=false,existing=[]}={}) {
  const retained=[...existing],uploaded=[],revoked=[],dimensions=[],status=[],requested=[];
  const inputs={productUpload:{},saveProductButton:{}};
  let currentId='owner-1';
  const urlApi={createObjectURL:()=> 'blob:fixture',revokeObjectURL:x=>revoked.push(x)};
  class MockImage {
    naturalWidth=width; naturalHeight=height;
    set src(value){ queueMicrotask(()=>{onDecode?.(()=>currentId='other-owner'); (decode?this.onload:this.onerror)();}); }
  }
  const canvas={width:0,height:0,getContext:()=>({drawImage:(_img,_x,_y,w,h)=>dimensions.push([w,h])}),
    toBlob:(cb,type,quality)=>{requested.push([type,quality]);cb(encodes.length?encodes.shift():{type,size:1000});}};
  const bucket={upload:async(path,blob,opts)=>{uploaded.push({path,blob,opts});return uploadError?{error:new Error('mock failure')}:{};},
    getPublicUrl:path=>({data:{publicUrl:'https://fixture.test/'+path}})};
  const context=vm.createContext({URL:urlApi,Image:MockImage,document:{createElement:()=>canvas},
    crypto:{randomUUID:()=>String(uploaded.length+1)},$:id=>inputs[id],
    auth:()=>({getCurrentUser:()=>({id:currentId}),getClient:()=>({storage:{from:()=>bucket}})}),
    photoList:()=>retained.slice(),setPhotoList:urls=>retained.splice(0,retained.length,...urls),
    setStatus:(_id,message,error)=>status.push({message,error}),validImageUrl:url=>url.startsWith('https://'),
    uploadBusy:false,productFormVersion:1});
  vm.runInContext(code,context);
  return {inputs,retained,uploaded,revoked,dimensions,status,requested,canvas,prepare:context.prepareProductPhoto,upload:context.uploadProductImages};
}
test('picker advertises compatible and HEIC formats, with an honest source limit',()=>{
  const input=html.match(/<input id="productUpload"[^>]+>/)[0];
  assert.match(input,/image\/heic/);assert.match(input,/\.heif/);assert.match(html,/עד 40 MB למקור/);
});
test('existing JPEG, PNG and WebP stay byte-identical',async()=>{
  const h=harness();
  for(const type of ['image/jpeg','image/png','image/webp']){
    const f=file(type,5*MB);
    const p=await h.prepare(f);assert.equal(p.blob,f);assert.equal(p.type,type);assert.equal(p.converted,false);
  }
  assert.equal(h.revoked.length,0);
});
test('large JPEG is resized and retried below the bucket limit',async()=>{
  const h=harness({encodes:[{type:'image/jpeg',size:6*MB},{type:'image/jpeg',size:1*MB}]});
  const p=await h.prepare(file('image/jpeg',12*MB,'phone.jpg'));
  assert.equal(p.type,'image/jpeg');assert.equal(p.ext,'jpg');assert.equal(p.converted,true);assert.equal(p.blob.size,MB);
  assert.deepEqual(h.dimensions,[[2400,1800],[2000,1500]]);assert.deepEqual(h.revoked,['blob:fixture']);
  assert.equal(h.canvas.width,0);
});
test('PNG alpha-friendly conversion accepts PNG fallback, matching MIME and extension',async()=>{
  const h=harness({encodes:[{type:'image/png',size:2*MB}]});
  const p=await h.prepare(file('image/png',8*MB));
  assert.equal(h.requested[0][0],'image/webp');assert.equal(p.type,'image/png');assert.equal(p.ext,'png');
});
test('HEIC decode is converted to JPEG, including MIME-less .HEIC',async()=>{
  for(const f of [file('image/heic',3*MB,'phone.heic'),file('',3*MB,'IMG_123.HEIC')]){
    const h=harness();
    const p=await h.prepare(f);
    assert.equal(p.type,'image/jpeg');assert.equal(p.ext,'jpg');assert.equal(p.converted,true);assert.equal(h.revoked.length,1);
  }
});
test('no image conversion on unsupported types, empty and excessively large input',async()=>{
  const h=harness();
  await assert.rejects(h.prepare(file('image/svg+xml',50,'bad.svg')),/photo-format/);
  await assert.rejects(h.prepare(file('image/jpeg',0)),/photo-format/);
  await assert.rejects(h.prepare(file('image/jpeg',41*MB)),/photo-size/);
  assert.equal(h.revoked.length,0);
});
test('conversion that cannot fit storage is rejected and releases resources',async()=>{
  const h=harness({encodes:Array.from({length:4},()=>({type:'image/jpeg',size:6*MB}))});
  await h.upload([file('image/jpeg',12*MB,'large.jpg')]);
  assert.equal(h.uploaded.length,0);assert.equal(h.requested.length,4);assert.deepEqual(h.revoked,['blob:fixture']);
  assert.match(h.status.at(-1).message,/גדולה מדי/);assert.equal(h.canvas.width,0);
});
test('HEIC decode error does not upload or silently choose another image',async()=>{
  const h=harness({decode:false});
  await h.upload([file('image/heic',4*MB,'iPhone.HEIC')]);
  assert.equal(h.uploaded.length,0);assert.equal(h.retained.length,0);
  assert.match(h.status.at(-1).message,/הדפדפן לא קורא HEIC/);assert.equal(h.revoked.length,1);
  assert.equal(h.inputs.saveProductButton.disabled,false);
});
test('mixed batch keeps good uploads and uses correct storage MIME',async()=>{
  const h=harness();
  await h.upload([file('image/png'),file('image/heic',7*MB,'original.heic'),file('image/svg+xml')]);
  assert.equal(h.uploaded.length,2);assert.equal(h.retained.length,2);
  assert.equal(h.uploaded[0].opts.contentType,'image/png');assert.match(h.uploaded[0].path,/^owner-1\/product-1\.png$/);
  assert.equal(h.uploaded[1].opts.contentType,'image/jpeg');assert.match(h.uploaded[1].path,/^owner-1\/product-2\.jpg$/);
  assert.equal(h.uploaded[1].opts.upsert,false);assert.match(h.status.at(-1).message,/1 הותאמו/);assert.match(h.status.at(-1).message,/1 לא נוספו/);
});
test('does not upload after the authenticated owner changes during conversion',async()=>{
  const h=harness({onDecode:changeOwner=>changeOwner()});
  await h.upload([file('image/heic')]);
  assert.equal(h.uploaded.length,0);assert.equal(h.retained.length,0);assert.equal(h.inputs.saveProductButton.disabled,false);
});
test('does not exceed existing image capacity',async()=>{
  const h=harness({existing:Array.from({length:12},(_,i)=>'https://fixture.test/old-'+i)});
  await h.upload([file('image/jpeg'),file('image/png')]);
  assert.equal(h.uploaded.length,1);assert.equal(h.retained.length,13);assert.match(h.status.at(-1).message,/1 לא נוספו/);
});
test('upload error leaves gallery unchanged and controls enabled',async()=>{
  const h=harness({uploadError:true});
  await h.upload([file('image/jpeg')]);
  assert.equal(h.retained.length,0);assert.match(h.status.at(-1).message,/1 לא הועלו/);assert.equal(h.inputs.productUpload.disabled,false);
});
