import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../storefront.js', import.meta.url), 'utf8');
const urls = (slug, product = '') => 'https://example.test/shop/' + slug + product;
const ring = { id:'11111111-1111-4111-8111-111111111111', name:'Ring fixture', stock:4, price:100, variants:['Silver', 'Gold'] };
const key = 'nb-store-cart:public:test-store';
const storage = new Map();
async function visit(url, products = [ring]) {
  const location = new URL(url), nodes = new Map(), handlers = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, {dataset:{},style:{setProperty(){}},classList:{add(){},toggle(){}},addEventListener:(event,fn)=>{const k=id+':'+event;handlers.set(k,[...(handlers.get(k)||[]),fn]);}});
    return nodes.get(id);
  };
  const document = {getElementById:get,body:get('body'),head:{querySelector:()=>null},addEventListener(){}};
  const client = {
    async rpc(){return {data:[]};},
    from() {
      const filters = {};
      return {select(){return this;},eq(k,v){filters[k]=v;return this;},order(){return this;},
        async maybeSingle(){return {data:{id:'store-id',slug:filters.slug,name:'Store fixture',currency:'ILS'}};},
        then(resolve){resolve({data:products});}};
    }
  };
  vm.runInNewContext(js, {URLSearchParams, location, document, navigator:{webdriver:true},
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    window:{NOVABUILD_CONFIG:{supabaseUrl:'https://example.test',supabaseAnonKey:'fixture'},supabase:{createClient:()=>client}}});
  await new Promise(setImmediate);
  return {get, handlers};
}

test('cart preserves the selected variant on product navigation and isolates different stores', async () => {
  const page = await visit(urls('test-store'));
  const add = {dataset:{add:ring.id},closest:()=>({querySelector:()=>({value:'Silver'})})};
  for (let i=0;i<2;i++) page.handlers.get('productGrid:click').forEach(fn=>fn({target:{closest:s=>s==='[data-add]' ? add : null}}));
  assert.deepEqual(JSON.parse(storage.get(key)),[{id:ring.id,variant:'Silver',qty:2}]);
  const detail = await visit(urls('test-store','/p/'+ring.id));
  assert.match(detail.get('cartItems').innerHTML,/Silver/);
  assert.equal(detail.get('sfCartCount').textContent,2);
  assert.equal((await visit(urls('other-store'))).get('sfCartCount').textContent,0);
});

test('restoration bounds quantities and removes missing or invalid variants', async () => {
  storage.set(key,JSON.stringify([{id:ring.id,variant:'Silver',qty:8},{id:ring.id,variant:'Deleted',qty:1},{id:'removed',variant:'',qty:1},{id:ring.id,variant:'Gold',qty:100}]));
  const page = await visit(urls('test-store'),[{...ring,stock:3}]);
  assert.equal(page.get('sfCartCount').textContent,3);
  assert.deepEqual(JSON.parse(storage.get(key)),[{id:ring.id,variant:'Silver',qty:3}]);
});
