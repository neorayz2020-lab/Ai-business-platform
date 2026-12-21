import assert from 'node:assert/strict';
const { default: worker } = await import('../worker.js');
const url = 'https://app.getnovabuild.workers.dev/shop/demo-store';
const env = { ASSETS: { fetch: async () => new Response('<head><title>Store</title></head>') } };
const row = { id: 'id', slug: 'demo-store', name: 'Demo Store' };
for (const { reply, status } of [{reply:[row],status:200},{reply:[],status:404},{reply:null,status:503}]) {
  globalThis.fetch = async (address, options) => {
    assert.match(String(address), /status=eq\.published.*slug=eq\.demo-store/);
    assert.notEqual(options.headers.Authorization, 'Bearer owner-session');
    if (reply === null) throw new Error('unavailable');
    return Response.json(reply);
  };
  const head = await worker.fetch(new Request(url, {method:'HEAD', headers:{Authorization:'Bearer owner-session'}}), env);
  assert.equal(head.status, status);
  assert.equal(head.headers.get('X-Nova-Public-Store'), status === 200 ? 'ready' : null);
  assert.equal(head.headers.get('Cache-Control'), 'no-store');
  assert.equal(await head.text(), '');
}
globalThis.fetch = async () => Response.json([row]);
assert.match(await (await worker.fetch(new Request(url), env)).text(), /<title>Demo Store<\/title>/);
console.log('PASS public store readiness: published, missing, unavailable; existing public GET preserved');
