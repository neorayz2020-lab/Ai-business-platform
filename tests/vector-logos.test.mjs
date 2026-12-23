import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';const window={};vm.runInNewContext(fs.readFileSync(new URL('../vector-logos.js',import.meta.url),'utf8'),{window});
test('six distinct vector concepts retain Hebrew wordmark as text and escape untrusted input',()=>{const {logo,styles}=window.NovaBuildVectorLogos;const list=styles.map((_,i)=>logo('ליאם & <script>','black and gold',i));assert.equal(new Set(list).size,6);assert.ok(list.every(s=>s.includes('direction="rtl"')&&s.includes('ליאם &amp; &lt;script&gt;')&&!s.includes('<script>')));assert.notEqual(logo('ליאם','black and gold',0,true),logo('ליאם','black and gold',0,false));});

test('more like this changes actual SVG geometry rather than just nudging the design',()=>{
 const source=fs.readFileSync(new URL('../vector-logos.js',import.meta.url),'utf8');
 const context={};vm.runInNewContext(source,context);
 const api=context.NovaBuildVectorLogos;
 const a=api.logo('סטודיו','black and gold',0,false,0),b=api.logo('סטודיו','black and gold',0,false,1);
 assert.notEqual(a,b);assert.match(b,/M290 230/);assert.match(b,/סטודיו/);
});
