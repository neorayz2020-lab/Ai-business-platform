import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const code=fs.readFileSync(new URL('../business-onboarding.js',import.meta.url),'utf8');
function start(user,profile,store=new Map()){let clicks=0;const on={};
 const window={addEventListener:(n,f)=>{on[n]=f},NovaBuildAuth:{getCurrentUser:()=>user}};
 const document={getElementById:()=>null,querySelector:q=>q==='.view.active'?{id:'view-overview'}:{click:()=>{clicks++}}};
 const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 vm.runInNewContext(code,{window,document,localStorage,Date,crypto});on['novabuild:business-profile']({detail:{profile}});return clicks;}
const at=days=>new Date(Date.now()-days*864e5).toISOString();
test('an existing account without a business name opens on the home screen',()=>assert.equal(start({id:'a',created_at:at(5)},{business_name:''}),0));
test('a new account is offered the profile once, then opens on the home screen',()=>{const s=new Map(),u={id:'b',created_at:at(0)};assert.equal(start(u,null,s),1);assert.equal(start(u,null,s),0);});
test('an account with a business name is never sent to the profile',()=>assert.equal(start({id:'c',created_at:at(0)},{business_name:'X'}),0));
