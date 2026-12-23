import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import worker from '../worker.js';

const origin = 'https://app.getnovabuild.workers.dev';
const url = origin + '/shop/demo-store';
const html = fs.readFileSync(new URL('../storefront.html', import.meta.url), 'utf8');
const dashboard = fs.readFileSync(new URL('../ecommerce.js', import.meta.url), 'utf8');
const env = { ASSETS: { fetch: async () => new Response(html) } };
const row = { id:'store-id', slug:'demo-store', name:'Demo Store', status:'draft', currency:'ILS' };

test('anonymous public probe checks the storefront and catalog and distinguishes missing, empty and unavailable', async () => {
  for (const { stores, products, status, marker } of [
    {stores:[row],products:[{id:'one'}],status:200,marker:'ready'},
    {stores:[row],products:[],status:409,marker:'catalog-empty'},
    {stores:[row],products:null,status:503},
    {stores:[],status:404},
    {stores:null,status:503}
  ]) {
    let catalogReads = 0;
    globalThis.fetch = async (address, options) => {
      const u = new URL(address);
      assert.notEqual(options.headers.Authorization, 'Bearer owner-session');
      if (u.pathname.endsWith('/ecommerce_products')) {
        catalogReads++;
        assert.equal(u.searchParams.get('store_id'),'eq.store-id');
        assert.equal(u.searchParams.get('is_active'),'eq.true');
        assert.equal(u.searchParams.get('limit'),'1');
        if (products === null) throw new Error('unavailable');
        return Response.json(products);
      }
      assert.equal(u.searchParams.get('status'),'eq.published');
      assert.equal(u.searchParams.get('slug'),'eq.demo-store');
      if (stores === null) return new Response(null,{status:502});
      return Response.json(stores);
    };
    const head = await worker.fetch(new Request(url,{method:'HEAD',headers:{Authorization:'Bearer owner-session'}}),env);
    assert.equal(head.status,status);
    assert.equal(head.headers.get('X-Nova-Public-Store'),marker || null);
    assert.equal(head.headers.get('Cache-Control'),'no-store');
    assert.equal(await head.text(),'');
    assert.equal(catalogReads,stores?.length ? 1 : 0);
    const page = await worker.fetch(new Request(url),env);
    assert.equal(page.status,stores?.length ? 200 : stores ? 404 : 503);
    assert.match(await page.text(),stores?.length ? /<title>Demo Store<\/title>/ : /החנות/);
  }
});

function element(tag) {
  let value = '';
  return {
    tag,children:[],dataset:{},handlers:{},
    classList:{add(){},remove(){}},
    addEventListener(event,fn){ this.handlers[event]=fn; },
    setAttribute(){},
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;value='';},
    contains(child){return this.children.includes(child) || this.children.some(el=>el.contains(child));},
    set textContent(text){value=text;this.children=[];},
    get textContent(){return value+this.children.map(el=>el.textContent).join('');}
  };
}

test('draft → activate a product → publish → retry after failed public catalog → open as a visitor → revert to draft', async () => {
  const nodes = new Map(), writes = [];
  const get = id => { if (!nodes.has(id)) nodes.set(id,element('fixture')); return nodes.get(id); };
  const doc = {getElementById:get,createElement:element,addEventListener(){}};
  let store = {...row}, products = [{id:'one',name:'Fixture ring',price:150,stock:4,is_active:false}];
  let catalogAccessible=false;
  const auth = {isConfigured:()=>true,getCurrentUser:()=>({id:'owner-id'}),
    listEcommerceProducts:async()=>({store,products}),listEcommerceOrders:async()=>({orders:[]}),listEcommerceCoupons:async()=>[],
    updateEcommerceStore:async({status})=>{writes.push(status);store={...store,status};return store;}};
  globalThis.fetch = async address => {
    const u = new URL(address);
    if (u.pathname.endsWith('/ecommerce_products')) return Response.json(catalogAccessible ? products.filter(p=>p.is_active) : []);
    return Response.json(store.status === 'published' ? [store] : []);
  };
  const window={NovaBuildAuth:auth,addEventListener(){}};
  vm.runInNewContext(dashboard,{window,document:doc,location:new URL(origin),AbortSignal,setTimeout,confirm:()=>true,
    fetch:(address,options)=>{assert.equal(options.credentials,'omit');return worker.fetch(new Request(address,{method:options.method}),env);}});
  const flush=()=>new Promise(setImmediate);
  await flush();
  assert.match(get('storePublicLink').textContent,/תצוגה מקדימה פרטית/);
  assert.doesNotMatch(get('storePublicLink').textContent,/העתק קישור/);
  assert.equal((await worker.fetch(new Request(url),env)).status,404);
  await get('toggleStorePublish').handlers.click();
  assert.match(get('storePublishStatus').textContent,/לפני פרסום/);
  assert.deepEqual(writes,[]);
  products[0].is_active=true;
  await get('toggleStorePublish').handlers.click();
  assert.deepEqual(writes,[]);assert.match(get('storePublishStatus').textContent,/מסמכי הפרטיות/);
  store.return_policy='Fixture only';store.content={pages:Object.fromEntries(['privacy','terms','accessibility','contact','shipping','warranty'].map(k=>[k,'Fixture only']))};
  await get('toggleStorePublish').handlers.click();
  await flush();
  assert.deepEqual(writes,['published']);
  assert.match(get('storePublicLink').textContent,/אין כרגע מוצרים פעילים/);
  assert.doesNotMatch(get('storePublicLink').textContent,/העתק קישור/);
  catalogAccessible=true;
  const host=get('storePublicLink');
  const retry=host.children.flatMap(el=>el.children).find(el=>el.textContent==='בדקו שוב');
  assert.ok(retry);
  await retry.handlers.click();
  const publicLink=host.children.flatMap(el=>el.children).find(el=>el.href===url);
  assert.ok(publicLink);
  assert.match(host.textContent,/העתק קישור/);
  const forVisitor=await worker.fetch(new Request(publicLink.href),env);
  assert.equal(forVisitor.status,200);
  assert.match(await forVisitor.text(),/<title>Demo Store<\/title>/);
  await get('toggleStorePublish').handlers.click();
  assert.deepEqual(writes,['published','draft']);
  assert.doesNotMatch(host.textContent,/העתק קישור/);
  assert.equal((await worker.fetch(new Request(url),env)).status,404);
});

test('stage switches leave a separate sharing section and keep the original tools reachable', () => {
  const nodes = new Map(), events = {};
  const get = id => { if (!nodes.has(id)) nodes.set(id, {...element(id),focus(){},scrollIntoView(){}}); return nodes.get(id); };
  const doc = {getElementById:get,createElement:element,addEventListener(key,fn) { events[key]=fn; }};
  vm.runInNewContext(dashboard,{window:{addEventListener(){}},document:doc,setTimeout});
  for (const [stage,shown] of Object.entries({
    build:['storeAiPanel'], products:['storeCatalogPanel'],
    publish:['storeSharePanel','storeSettingsPanel','storeDesign','storeAiEditor'],
    manage:['storeOrdersPanel','storeCouponsPanel','storeStatsPanel']
  })) {
    events['novabuild:store-stage']({detail:{stage}});
    const panels=['storeAiPanel','storeCatalogPanel','storeSharePanel','storeSettingsPanel','storeDesign','storeAiEditor','storeOrdersPanel','storeCouponsPanel','storeStatsPanel'];
    for (const panel of panels) assert.equal(get(panel).hidden,!shown.includes(panel),stage+': '+panel);
  }
});
