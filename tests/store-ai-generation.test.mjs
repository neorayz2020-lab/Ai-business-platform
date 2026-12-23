import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../store-ai.js', import.meta.url), 'utf8');
for (const mode of ['new', 'existing', 'server-error', 'published', 'store-unavailable']) {
  const fields = new Map(), events = {}, calls = { products: [] };
  function node() {
    return { value: '', dataset: {}, append() {}, replaceChildren() {}, querySelector() { return null; }, prepend() {}, addEventListener(type, cb) { events[type] = cb; } };
  }
  for (const id of ['view-store','storeAiForm','storeAiSteps','storeAiStatus','storeAiBrief','storeAiName','storeAiCategory','storeAiImages','storeAiCount','storeAiType','storeAiGo','storeAiReview']) fields.set(id, node());
  for (const [id, value] of Object.entries({ storeAiBrief: 'חנות תכשיטים לטבעות וצמידים', storeAiName: 'Demo', storeAiCategory: 'תכשיטים', storeAiCount: mode === 'new' ? '8' : '1', storeAiType: 'jewelry' })) fields.get(id).value = value;
  fields.get('storeAiImages').checked = true;
  const existing = mode === 'published' ? { status: 'published' } : mode === 'existing'
    ? { theme: { mode: 'dark', accent: '#123456', announcement: 'משלוח לפי ההזמנה' }, content: { story_text: 'תוכן קיים' } }
    : { theme: {}, content: {} };
  const site = { headline: 'הטבעת שמתאימה לסגנון שלך', subheadline: 'תכשיטים בעיצוב נקי', aboutTitle: 'על הקולקציה', aboutText: 'קולקציית תכשיטים',
    products: [{ name: 'צמיד', description: 'צמיד דק', price: 0, variants: ['כסף'], imagePrompt: 'A chain bracelet' }] };
  const auth = {
    getCurrentUser: () => ({ id: 'tester' }), getOrCreateEcommerceStore: async () => { if (mode === 'store-unavailable') throw Error('network'); return existing; },
    generateWebsiteWithAI: async () => { throw Error('website bot must never be called'); },
    updateEcommerceStore: async p => { calls.store = p; }, saveEcommerceProduct: async p => calls.products.push(p),
    imageViaWorker: async p => { calls.image = p; return { imageBase64: 'demo', mimeType: 'image/png' }; },
    saveImageToMedia: async () => 'https://example.test/demo.png',
    getClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) } })
  };
  vm.runInNewContext(code, {
    document: { getElementById: id => fields.get(id), createElement: node, querySelector: () => null },
    window: { NovaBuildAuth: auth }, setTimeout() {},
    fetch: async (url, init) => { assert.equal(url, '/api/store-catalog'); const data=JSON.parse(init.body); calls.worker=data; calls.generate ||= data; if(mode==='server-error')return {ok:false,json:async()=>({error:'503'})}; return {ok:true,json:async()=>({store:{...site,products:data.existing.length?[]:site.products}})}; }
  });
  await events.submit({ preventDefault() {} });
  if (mode === 'server-error') {assert.equal(calls.products.length,0); assert.equal(fields.get('storeAiReview').hidden,true); continue;}
  if (mode === 'store-unavailable') {
    assert.equal(calls.products.length, 0);
    assert.equal(calls.store, undefined);
    assert.equal(fields.get('storeAiReview').hidden, true);
    assert.match(fields.get('storeAiStatus').textContent, /לא הצלחנו לאמת את מצב החנות/);
    continue;
  }
  assert.equal(fields.get('storeAiReview').hidden, false);
  assert.equal(calls.generate.type, 'jewelry');
  assert.equal(calls.products.length, 1, fields.get('storeAiStatus').textContent);
  assert.equal(calls.products[0].is_active, false);
  assert.equal(calls.products[0].stock, 0);
  assert.equal(calls.products[0].description, 'צמיד דק');
  assert.match(fields.get('storeAiStatus').textContent, /השלב הבא: בקטלוג, בדקו את התיאור/);
  assert.equal(calls.products[0].variants[0], 'כסף');
  assert.match(calls.image, /warm ivory stone/);
  if (mode === 'published') {
    assert.equal(calls.store, undefined);
  } else if (mode === 'existing') {
    assert.equal(calls.store.theme.mode, 'dark');
    assert.equal(calls.store.theme.accent, '#123456');
    assert.equal(calls.store.theme.announcement, 'משלוח לפי ההזמנה');
    assert.equal(calls.store.content.story_text, 'תוכן קיים');
  } else {
    assert.equal(calls.store.theme.mode, 'light');
    assert.equal(calls.store.theme.announcement, undefined);
    assert.equal(calls.store.content.why_us, undefined);
  }
  if (mode === 'new') assert.equal(calls.generate.wanted, 8);

  console.log('PASS store form submit:', mode);
}
