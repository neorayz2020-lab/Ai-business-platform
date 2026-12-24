import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.js';
const origin = 'https://app.getnovabuild.workers.dev';
const env = { ASSETS: { fetch: async () => new Response('') } };

test('public-catalog returns active products of a published store and is cacheable', async () => {
  const calls = [];
  globalThis.fetch = async (address) => {
    const u = new URL(address); calls.push(u.pathname + u.search);
    if (u.pathname.endsWith('/ecommerce_stores')) {
      assert.equal(u.searchParams.get('status'), 'eq.published');
      assert.equal(u.searchParams.get('slug'), 'eq.demo-store');
      return new Response(JSON.stringify([{ id: 'store-1' }]), { status: 200 });
    }
    if (u.pathname.endsWith('/ecommerce_products')) {
      assert.equal(u.searchParams.get('store_id'), 'eq.store-1');
      assert.equal(u.searchParams.get('is_active'), 'eq.true');
      assert.equal(u.searchParams.get('order'), 'is_featured.desc,created_at.desc');
      return new Response(JSON.stringify([{ id: 'p1', name: 'A', is_active: true }]), { status: 200 });
    }
    throw new Error('unexpected ' + u.pathname);
  };
  const r = await worker.fetch(new Request(origin + '/api/public-catalog?slug=demo-store'), env);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('Cache-Control') || '', /max-age=45/);
  const j = await r.json();
  assert.equal(j.products.length, 1);
  assert.equal(j.products[0].id, 'p1');
});

test('public-catalog rejects a bad slug (400) and an unknown store (404), without a product read', async () => {
  let productReads = 0;
  globalThis.fetch = async (address) => {
    const u = new URL(address);
    if (u.pathname.endsWith('/ecommerce_products')) productReads++;
    if (u.pathname.endsWith('/ecommerce_stores')) return new Response('[]', { status: 200 });
    return new Response('[]', { status: 200 });
  };
  const bad = await worker.fetch(new Request(origin + '/api/public-catalog?slug=A_B!'), env);
  assert.equal(bad.status, 400);
  const missing = await worker.fetch(new Request(origin + '/api/public-catalog?slug=no-such-store'), env);
  assert.equal(missing.status, 404);
  assert.equal(productReads, 0);
});

test('public-catalog does not expose a draft store (store query is published-only)', async () => {
  // The store lookup filters status=eq.published, so a draft slug returns [] -> 404.
  globalThis.fetch = async (address) => {
    const u = new URL(address);
    if (u.pathname.endsWith('/ecommerce_stores')) { assert.equal(u.searchParams.get('status'), 'eq.published'); return new Response('[]', { status: 200 }); }
    return new Response('[]', { status: 200 });
  };
  const r = await worker.fetch(new Request(origin + '/api/public-catalog?slug=draft-store'), env);
  assert.equal(r.status, 404);
});
