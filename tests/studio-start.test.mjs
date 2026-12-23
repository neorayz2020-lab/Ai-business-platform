import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

const source = fs.readFileSync(new URL('../simple-start.js', import.meta.url), 'utf8');

function harness(language = 'he') {
  const events = {}, routes = [], calls = [];
  const field = { value: '', focus() {} };const storeName={value:'',dispatchEvent(){}};
  const storeBrief = { value:'', maxLength:1500, dispatchEvent() {}, focus() { this.focused = true; } };
  const status = { textContent: '', dataset: {} };
  const button = { dataset: { buildPreset: 'atelier' }, addEventListener(key, fn) { events[key] = fn; } };
  const form = { querySelectorAll() { return [button]; } };
  const doc = {
    getElementById(name) { return {quickPrompt:form,quickPromptText:field,ssMsg:status,storeAiBrief:storeBrief,storeAiName:storeName}[name] || null; },
    addEventListener(key, fn) { events[key] = fn; }, querySelectorAll() { return []; },
    querySelector(sel) { return { click() { routes.push(sel.match(/data-view="([^"]+)"/)?.[1]); } }; }
  };
  const window = {
    addEventListener() {},
    NovaBuildI18n:{ getLanguage: () => language },
    NovaBuildEasyBuild(...args) { calls.push(args); return true; }
  };
  vm.runInNewContext(source,{ document: doc, window, setInterval() {}, Event, requestAnimationFrame(cb) { cb(); } });
  return { window,field, status, routes, calls, storeBrief,storeName, click: () => events.click(), submit: () => events.submit({ target:form, preventDefault(){}, stopPropagation(){} }) };
}

test('a logo or ad request mentioning an existing store opens the correct tool', () => {
  const h = harness();
  h.field.value = 'תעשה לי לוגו לחנות תכשיטים';
  h.submit();
  h.field.value = 'איפה כדאי לי לפרסם את האתר שלי?';
  h.submit();
  assert.deepEqual(h.routes,['creative','adstrategy']);
  assert.equal(h.calls.length,0);
});

test('a build request with product photography remains a build request', () => {
  const h = harness('en');
  h.field.value = 'Create an online store for jewelry with product images';
  h.submit();
  assert.deepEqual(h.routes,['store']);
  assert.equal(h.calls.length,0);
  assert.equal(h.storeBrief.value, 'Create an online store for jewelry with product images');
  assert.equal(h.storeBrief.focused,true);
});

test('premium example opens the shop form with appended details, without generating', () => {
  const h = harness('en');
  h.click();
  assert.match(h.field.value,/Luxury boutique online store/);
  assert.equal(h.calls.length,0);
  h.field.value += ' Brand: Example Studio.';
  h.submit();
  assert.deepEqual(h.routes,['store']);
  assert.equal(h.calls.length,0);
  assert.match(h.storeBrief.value,/Luxury boutique online store.*Example Studio/);
});

test('opening a preset does not destroy a manually written brief', () => {
  const h=harness();
  h.field.value='חנות תכשיטים עם תמונות שלי';
  h.click();
  assert.equal(h.field.value,'חנות תכשיטים עם תמונות שלי');
  assert.match(h.status.textContent,/שמרתי/);
});

test('opening the shop form keeps an existing store draft', () => {
  const h = harness('en');
  h.storeBrief.value = 'Unsaved jewelry catalog draft';
  h.field.value = 'Build an online store for candles';
  h.submit();
  assert.deepEqual(h.routes,['store']);
  assert.equal(h.storeBrief.value,'Unsaved jewelry catalog draft');
  assert.equal(h.calls.length,0);
});

test('home offers four goal actions, secondary marketing content collapsed',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const block=html.slice(html.indexOf('id="nbGoalChoices"'),html.indexOf('id="nbGuided"'));
 assert.equal((block.match(/data-nb-goal=/g)||[]).length,4);
 assert.match(html,/<details class="sx-sec" id="nbMoreTools">/);
});

test('a generic store request uses a saved business profile without overwriting a draft',()=>{
 const h=harness('he');h.window.NovaBuildAuth={getGenerationProfileCached:()=>({business_name:'ליאם אוורה',industry:'תכשיטים',services:'טבעות ושרשראות'})};
 h.field.value='תבנה לי חנות';h.submit();
 assert.equal(h.storeName.value,'ליאם אוורה');assert.match(h.storeBrief.value,/טבעות ושרשראות/);
 assert.deepEqual(h.routes,['store']);
});
test('campaign and SEO requests that mention a shop route to the main agent rather than starting a store',()=>{
 const h=harness('he'),ran=[];h.window.NovaBuildTeam={classify:value=>value.includes('SEO')?'seo':'ads',handle:(value,kind)=>ran.push(kind)};
 h.field.value='קמפיין לחנות שלי';h.submit();
 h.field.value='SEO לאתר שלי';h.submit();
 assert.deepEqual(ran,['ads','seo']);assert.equal(h.routes.length,0);
});
