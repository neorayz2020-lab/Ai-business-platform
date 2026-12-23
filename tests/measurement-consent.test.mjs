import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';
const window={};vm.runInNewContext(fs.readFileSync(new URL('../measurement-consent.js',import.meta.url),'utf8'),{window});
const C=window.NovaMeasurementConsent;
test('measurement off until affirmative choice, refusal and withdrawal persist per store',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)},events=[];
 let c=C.create('one',storage,v=>events.push(v));assert.equal(c.allowed(),false);
 c.choose(false);assert.equal(C.create('one',storage).allowed(),false);c.choose(true);assert.equal(C.create('one',storage).allowed(),true);
 assert.equal(C.create('two',storage).allowed(),false);c.choose(false);assert.equal(C.create('one',storage).allowed(),false);assert.deepEqual(events,[false,true,false]);
});
test('outdated consent and unavailable storage never allow measurement',()=>{
 const old={getItem:()=>JSON.stringify({version:0,allowed:true}),setItem:()=>{throw Error('blocked')}};
 const c=C.create('one',old);assert.equal(c.allowed(),false);assert.equal(c.choose(true),false);
});
test('native keyboard controls and measurement gating in actual storefront code',()=>{
 const s=fs.readFileSync(new URL('../storefront.js',import.meta.url),'utf8');
 assert.match(s,/if\(!measurementConsent\?\.allowed\(\)/);assert.match(s,/if \(!measurementConsent\?\.allowed\(\)/);
 const html=fs.readFileSync(new URL('../storefront.html',import.meta.url),'utf8');assert.match(html,/href="#sf-main"/);assert.match(html,/id="sf-main" tabindex="-1"/);
});
test('mounted controls expose native buttons, refusal is focusable, and settings can reopen',()=>{
 const mem=new Map();window.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 const doc={createElement(tag){return {tag,children:[],attr:{},events:{},append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attr[k]=v},addEventListener(k,fn){this.events[k]=fn},focus(){this.focused=true}}}};
 const parent=doc.createElement('div');parent.ownerDocument=doc;
 const footer=doc.createElement('footer');const calls=[];
 const c=C.mount(parent,'mock',v=>calls.push(v),footer);
 const panel=parent.children[0],change=footer.children[0],accept=panel.children[1],reject=panel.children[2];
 assert.equal(panel.hidden,false);assert.equal(accept.tag,'button');assert.equal(reject.tag,'button');
 reject.events.click();assert.equal(c.allowed(),false);assert.equal(panel.hidden,true);assert.equal(change.focused,true);
 change.events.click();assert.equal(panel.hidden,false);assert.equal(reject.focused,true);
 accept.events.click();assert.equal(c.allowed(),true);assert.equal(panel.hidden,true);assert.deepEqual(calls,[false,true]);
});
