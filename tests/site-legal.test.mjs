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
