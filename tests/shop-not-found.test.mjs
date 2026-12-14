import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import worker from '../worker.js';

const path = 'https://example.test/shop/sample-shop';
const env = { ASSETS: { fetch: async () => new Response('<html><head><title>Shop</title></head><body>Storefront</body></html>') } };
const visit = (url = path, method = 'GET') => worker.fetch(new Request(url, { method }), env);

test('unpublished or missing store links return a Hebrew 404, including HEAD', async () => {
  const lookup = mock.method(globalThis, 'fetch', async () => Response.json([]));
  try {
    for (const url of [path, path + '/page/about', path + '/p/00000000-0000-0000-0000-000000000000']) {
      const response = await visit(url);
      assert.equal(response.status, 404);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.match(await response.text(), /החנות לא נמצאה/);
    }
    const head = await visit(path, 'HEAD');
    assert.equal(head.status, 404);
    assert.equal(await head.text(), '');
    assert.match(String(lookup.mock.calls[0].arguments[0]), /status=eq\.published/);
  } finally { lookup.mock.restore(); }
});

test('public store still renders and gets its own metadata', async () => {
  const lookup = mock.method(globalThis, 'fetch', async () => Response.json([{ slug: 'sample-shop', name: 'חנות בדיקה', description: 'מוצרים לדוגמה' }]));
  try {
    const response = await visit();
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<title>חנות בדיקה<\/title>/);
    assert.match(html, /canonical.*\/shop\/sample-shop/);
    assert.match(html, /Storefront/);
  } finally { lookup.mock.restore(); }
});

test('lookup outage does not mark a healthy store as missing', async () => {
  const lookup = mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  try {
    const response = await visit();
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Storefront/);
  } finally { lookup.mock.restore(); }
});
