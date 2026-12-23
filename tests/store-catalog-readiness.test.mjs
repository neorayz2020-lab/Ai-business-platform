import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../ecommerce.js', import.meta.url), 'utf8');
for (const mode of ['missing', 'orders-fail', 'coupons-fail', 'ready', 'published']) {
  const fields = new Map(), callbacks = new Map(), changes = [];
  const el = id => {
    if (!fields.has(id)) fields.set(id, { dataset: {}, setAttribute() {}, append(...nodes) { this.children = [...(this.children || []), ...nodes]; }, replaceChildren(...nodes) { this.children = nodes; }, contains(node) { return this.children?.includes(node); }, addEventListener: (type, cb) => callbacks.set(id + ':' + type, cb) });
    return fields.get(id);
  };
  const store = { name:'Jewelry', slug:'demo', return_policy:'Fixture only',content:{pages:Object.fromEntries(['privacy','terms','accessibility','contact','shipping','warranty'].map(k=>[k,'Fixture only']))}, status:mode === 'published' ? 'published' : 'draft' };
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
    AbortSignal, confirm:()=>true, fetch:async()=>({ok:true,headers:{get:()=> 'ready'}}), window:{NovaBuildAuth:auth,addEventListener(){}}, location:{origin:'https://example.test'}, setTimeout(){}
  });
  await new Promise(setImmediate);
  assert.match(el('productRows').innerHTML, /צמיד/);
  assert.match(el('storeCatalogReadiness').textContent, /זמינים להזמנה/);
  if (mode === 'orders-fail') assert.match(el('orderListStatus').textContent, /לא הצלחנו/);
  if (mode === 'coupons-fail') assert.match(el('couponStatus').textContent, /לא הצלחנו/);
  if (mode !== 'published') {
    assert.match(el('storePublicLink').children[1].textContent, /עדיין טיוטה/);
    assert.ok(!el('storePublicLink').children.some(node => node.href?.startsWith('https://example.test/shop/')));
  }
  await callbacks.get('toggleStorePublish:click')();
  await new Promise(setImmediate);
  if (mode === 'missing') {
    assert.deepEqual(changes, []);
    assert.match(el('storePublishStatus').textContent, /לפני פרסום/);
    assert.match(el('productRows').innerHTML, /להשלים: מחיר, מלאי, תמונה/);
  } else {
    assert.deepEqual(changes, [mode === 'published' ? 'draft' : 'published']);
    assert.match(el('productRows').innerHTML, /זמין להזמנה/);
    if (mode !== 'published') assert.equal(el('storePublicLink').children[1].children[0].href, 'https://example.test/shop/demo');
  }
  console.log('PASS catalog readiness:', mode);
}
