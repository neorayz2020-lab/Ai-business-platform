import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';
const window={};vm.runInNewContext(fs.readFileSync(new URL('../site-legal.js',import.meta.url),'utf8'),{window});
const legal=window.NovaSiteLegal;
test('no invented business details or automatic compliance claims',()=>{
 assert.ok(legal.missing({}).includes('legalName'));assert.throws(()=>legal.render({}));
 const p=Object.fromEntries(Object.keys(legal.fields).map(k=>[k,k==='registration'?'':k+' <script>']));
 const h=legal.attach('<html lang="he"><main></main><footer></footer></html>',p);
 assert.match(h,/id="nb-privacy"/);assert.match(h,/href="#nb-accessibility"/);assert.match(h,/&lt;script&gt;/);assert.doesNotMatch(h,/<script>|עומד בתקן/);assert.doesNotMatch(h,/מספר רישום/);
});
test('publication explicitly requires completed and reviewed owner details',()=>{
 const p=fs.readFileSync(new URL('../publish-site.js',import.meta.url),'utf8');
 assert.match(p,/missing.length\|\|!state.reviewed/);assert.match(p,/NovaSiteLegal.attach/);assert.match(p,/state.reviewed=false/);
});
test('prefill uses known facts only and keeps text the owner already reviewed',()=>{
 const p=legal.prefill({terms:'שלי'},{business_name:'מספרה',public_phone:'050-1234567'},'',true);
 assert.equal(p.legalName,'מספרה');assert.equal(p.contact,'050-1234567');assert.equal(p.jurisdiction,'ישראל');assert.equal(p.terms,'שלי');
 assert.equal(legal.missing(p).join(),'address,retention,access');
 assert.equal(legal.prefill(null,null,'',true).legalName,'');
 for(const l of ['he','en'])assert.equal(Object.keys(legal.labels[l]).join(),Object.keys(legal.fields).join());
});
test('onboarding opens the profile only from the entry screens',()=>{
 const src=fs.readFileSync(new URL('../business-onboarding.js',import.meta.url),'utf8');
 const run=active=>{const h={};let clicks=0;const w={addEventListener:(n,f)=>h[n]=f,NovaBuildAuth:{getCurrentUser:()=>({id:'u',created_at:new Date().toISOString()})}};
  vm.runInNewContext(src,{window:w,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById:()=>null,querySelector:s=>s==='.view.active'?{id:active}:{click:()=>clicks++}}});h['novabuild:business-profile']({detail:{profile:null}});return clicks;};
 assert.equal(run('view-account'),1);assert.equal(run('view-store'),0);assert.equal(run('view-builder'),0);
});
