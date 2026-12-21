import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../ecommerce.js', import.meta.url), 'utf8');
for (const mode of ['missing', 'orders-fail', 'coupons-fail', 'ready', 'published']) {
  const fields = new Map(), callbacks = new Map(), changes = [];
  const el = id => {
    if (!fields.has(id)) fields.set(id, { dataset: {}, append() {}, replaceChildren() {}, addEventListener: (type, cb) => callbacks.set(id + ':' + type, cb) });
    return fields.get(id);
  };
  const store = { name:'Jewelry', slug:'demo', status:mode === 'published' ? 'published' : 'draft' };
  const product = { id:'item', name:'צמיד', description:'צמיד לדוגמה', price:mode === 'missing' ? 0 : 159, stock:mode === 'missing' ? 0 : 2, is_active:mode !== 'missing', images:[] };
  const auth = {
    isConfigured:()=>true, getCurrentUser:()=>({id:'owner'}),
    listEcommerceProducts:async()=>({store,products:[product]}),
    listEcommerceOrders:async()=>{if (mode === 'orders-fail') throw Error('orders'); return {orders:[]};},
    listEcommerceCoupons:async()=>{if (mode === 'coupons-fail') throw Error('coupons'); return [];},
    updateEcommerceStore:async ({status})=>{changes.push(status); return {...store,status};}
  };
  vm.runInNewContext(js, {
    document:{getElementById:el, createElement:()=>el(Symbol().toString()), addEventListener(){}},
    window:{NovaBuildAuth:auth,addEventListener(){}}, location:{origin:'https://example.test'}, setTimeout(){}
  });
  await new Promise(setImmediate);
  assert.match(el('productRows').innerHTML, /צמיד/);
  assert.match(el('storeCatalogReadiness').textContent, /זמינים להזמנה/);
  if (mode === 'orders-fail') assert.match(el('orderListStatus').textContent, /לא הצלחנו/);
  if (mode === 'coupons-fail') assert.match(el('couponStatus').textContent, /לא הצלחנו/);
  await callbacks.get('toggleStorePublish:click')();
  if (mode === 'missing') {
    assert.deepEqual(changes, []);
    assert.match(el('storeSettingsStatus').textContent, /לפני פרסום/);
    assert.match(el('productRows').innerHTML, /להשלים: מחיר, מלאי, תמונה/);
  } else {
    assert.deepEqual(changes, [mode === 'published' ? 'draft' : 'published']);
    assert.match(el('productRows').innerHTML, /זמין להזמנה/);
  }
  console.log('PASS catalog readiness:', mode);
}
