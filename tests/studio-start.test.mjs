import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

const source = fs.readFileSync(new URL('../simple-start.js', import.meta.url), 'utf8');

function harness(language = 'he') {
  const events = {}, routes = [], calls = [];
  const field = { value: '', focus() {} };
  const status = { textContent: '', dataset: {} };
  const button = { dataset: { buildPreset: 'atelier' }, addEventListener(key, fn) { events[key] = fn; } };
  const form = { querySelectorAll() { return [button]; } };
  const doc = {
    getElementById(name) { return {quickPrompt:form,quickPromptText:field,ssMsg:status}[name] || null; },
    addEventListener(key, fn) { events[key] = fn; }, querySelectorAll() { return []; },
    querySelector(sel) { return { click() { routes.push(sel.match(/data-view="([^"]+)"/)?.[1]); } }; }
  };
  const window = {
    addEventListener() {},
    NovaBuildI18n:{ getLanguage: () => language },
    NovaBuildEasyBuild(...args) { calls.push(args); return true; }
  };
  vm.runInNewContext(source,{ document: doc, window, setInterval() {} });
  return { field, status, routes, calls, click: () => events.click(), submit: () => events.submit({ target:form, preventDefault(){}, stopPropagation(){} }) };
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
  assert.equal(h.routes.length,0);
  assert.equal(h.calls[0][1], 'Create an online store for jewelry with product images');
});

test('premium example stays a draft until submitted and keeps style with appended details', () => {
  const h = harness('en');
  h.click();
  assert.match(h.field.value,/Luxury boutique online store/);
  assert.equal(h.calls.length,0);
  h.field.value += ' Brand: Example Studio.';
  h.submit();
  assert.equal(h.calls[0][2].style,'luxury');
  assert.equal(h.calls[0][2].type,'Online store');
  assert.match(h.calls[0][1],/Example Studio/);
  assert.equal(h.field.value,'');
});

test('opening a preset does not destroy a manually written brief', () => {
  const h=harness();
  h.field.value='חנות תכשיטים עם תמונות שלי';
  h.click();
  assert.equal(h.field.value,'חנות תכשיטים עם תמונות שלי');
  assert.match(h.status.textContent,/שמרתי/);
});

function workHarness(id = 'owner') {
  const subscribed = {}, pending = [];
  let poll, user = id;
  const node = () => ({ hidden: true, textContent: '', children: [], attrs: new Map(),
    replaceChildren() { this.children = []; }, append(...items) { this.children.push(...items); },
    setAttribute(k,v) { this.attrs.set(k,v); }, removeAttribute(k) { this.attrs.delete(k); },
    addEventListener(k, fn) { this[k] = fn; }, querySelector() { return this.children[0]; }, focus() {} });
  const sec = node(), list = node(), status = node(), retry = node();
  const nodes = { quickPrompt: {querySelectorAll: () => []}, quickPromptText: node(),
    myWork: sec, myWorkList: list, myWorkStatus: status, myWorkRetry: retry };
  const query = { select() { return this; }, order() { return this; },
    limit() { return new Promise((resolve, reject) => pending.push({resolve,reject})); } };
  vm.runInNewContext(source, {
    location: { origin: 'https://example.test' },
    document: { getElementById: id => nodes[id], addEventListener() {}, querySelectorAll: () => [], createElement: node },
    window: { addEventListener: (k, fn) => { subscribed[k] = fn; },
      NovaBuildAuth: { getCurrentUser: () => user ? {id:user} : null, getClient: () => ({from: () => query}) } },
    setInterval: fn => { poll = fn; }
  });
  return { sec,list,status,retry,pending, tick: () => poll(), setUser(v) { user = v; poll(); },
    subscription: () => subscribed['novabuild:subscription']() };
}

test('home published sites show request failure and retry without leaving the page', async () => {
  const h = workHarness();
  h.tick();
  h.pending[0].resolve({ error: {message:'temporary'} });
  await new Promise(setImmediate);
  assert.equal(h.sec.hidden,false);
  assert.equal(h.retry.hidden,false);
  assert.match(h.status.textContent,/לא הצלחנו/);
  const retry = h.retry.click();
  h.retry.click();
  h.subscription();
  assert.equal(h.pending.length,2);
  assert.equal(h.retry.attrs.get('aria-disabled'),'true');
  h.pending[1].resolve({data:[{slug:'test-store',title:'Test store'}]});
  await retry;
  assert.equal(h.retry.hidden,true);
  assert.equal(h.status.textContent,'');
  assert.equal(h.list.children[0].href,'https://example.test/s/test-store');
});

test('home published sites distinguish a thrown connection error from an empty catalog', async () => {
  const h = workHarness();
  h.tick();
  h.pending[0].reject(new Error('offline'));
  await new Promise(setImmediate);
  assert.equal(h.retry.hidden,false);
  const retry = h.retry.click();
  h.pending[1].resolve({data:[]});
  await retry;
  assert.equal(h.sec.hidden,true);
  assert.equal(h.status.textContent,'');
});

test('a late response from signed-out account never overwrites the new account', async () => {
  const h = workHarness();
  h.tick();
  h.setUser(null);
  assert.equal(h.sec.hidden,true);
  h.setUser('second');
  h.pending[1].resolve({data:[{slug:'new',title:'New'}]});
  await new Promise(setImmediate);
  h.pending[0].resolve({data:[{slug:'old',title:'Old'}]});
  await new Promise(setImmediate);
  assert.equal(h.list.children[0].href,'https://example.test/s/new');
});
