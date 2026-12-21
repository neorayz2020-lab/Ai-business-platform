import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js = fs.readFileSync(new URL('../storefront.js', import.meta.url), 'utf8');
const store = { id:'store-id', slug:'demo-store', name:'ORO fixture', status:'draft', currency:'ILS' };
const draft = { id:'draft-id', name:'Draft ring fixture', stock:0, price:0 };
for (const mode of ['owner','signed-out','wrong-owner','public']) {
  const nodes = new Map(), read = [], rpc = [], handlers = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, {dataset:{},replaceChildren(){this.innerHTML='';},style:{setProperty(){}},classList:{add(){},toggle(){}},addEventListener:(key,fn)=>handlers.set(id+':'+key,fn)});
    return nodes.get(id);
  };
  let options;
  const client = {
    auth:{getUser:async()=>({data:{user:mode==='signed-out' ? null : {id:mode==='wrong-owner' ? 'other' : 'owner'}}})},
    from(table) {
      const filters={};
      const query = {select(){return this;},eq(key,value){filters[key]=value;return this;},order(){return this;},
        maybeSingle:async()=>{read.push({table,filters});return {data:filters.owner_id==='owner' ? store : null};},
        then(resolve){read.push({table,filters});resolve({data:[draft]});}};
      return query;
    },
    async rpc(name){rpc.push(name);return {data:[]};},
  };
  const document = {getElementById:get,body:get('body'),head:{querySelector:()=>null},addEventListener:(key,fn)=>handlers.set(key,fn)};
  const loc = new URL(mode==='public' ? 'https://example.test/shop/demo-store?preview=owner' : 'https://example.test/storefront?preview=owner&slug=demo-store');
  vm.runInNewContext(js,{URLSearchParams,location:loc,document,window:{NOVABUILD_CONFIG:{supabaseUrl:'https://example.test',supabaseAnonKey:'public-key'},supabase:{createClient:(_u,_k,o)=>(options=o,client)}}});
  await new Promise(setImmediate);
  assert.equal(options.auth.persistSession,mode!=='public');
  if (mode==='owner') {
    assert.equal(get('storeName').textContent,'ORO fixture');
    assert.match(get('productGrid').innerHTML,/Draft ring fixture/);
    assert.match(get('productGrid').innerHTML,/preview=owner/);
    assert.equal(read[1].filters.owner_id,'owner');
    assert.ok(!('is_active' in read[1].filters));
    assert.equal(get('checkoutForm').hidden,true);
    assert.equal(get('submitOrder').disabled,true);
    await handlers.get('checkoutForm:submit')({preventDefault(){}});
    await handlers.get('submit')({target:{id:'sfNewsForm'},preventDefault(){}});
  } else if (mode==='signed-out') {
    assert.match(get('storeName').textContent,/פרטית/);
    assert.equal(read.length,0);
  } else if (mode==='wrong-owner') {
    assert.match(get('storeDescription').textContent,/חשבון הבעלים/);
    assert.equal(read[0].filters.owner_id,'other');
    assert.equal(read.length,1);
  } else {
    assert.equal(read[0].filters.status,'published');
    assert.equal(get('storeName').textContent,'החנות עדיין לא זמינה');
  }
  assert.deepEqual(rpc,[]);
  console.log('PASS storefront mode:',mode);
}
