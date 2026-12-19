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
