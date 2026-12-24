// Budget lock for the catalogue builder (/api/store-catalog):
// by default it must use only the free AI engines (like the store chat) and never the
// paid Claude API, so a store build cannot run up unexpected charges before launch.
// The paid engine is used only when the owner explicitly sets NOVABUILD_PREMIUM_CATALOG='on'.
// Run: node tests/store-catalog-budget.test.mjs
import assert from 'node:assert/strict';
const mod = await import(new URL('../worker.js', import.meta.url));
const worker = mod.default;
let calls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push({ url, body: init.body ? JSON.parse(init.body) : null });
  if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u1' }), { status: 200 });
  if (url.endsWith('/rpc/consume_ai_quota')) return new Response(JSON.stringify({ allowed: true, quota: 150, used: 1 }), { status: 200 });
  if (url.includes('api.anthropic.com')) return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"products":[]}' }] }), { status: 200 });
  if (url.includes('/functions/v1/text-backup')) return new Response(JSON.stringify({ text: '{"products":[]}', model: 'gemini' }), { status: 200 });
  throw new Error('unexpected ' + url);
};
const AI = { run: async () => ({ response: '{"name":"x","products":[]}' }) };
const body = { brief: 'תכשיטי כסף, בעיקר טבעות ושרשראות', name: 'חנות', wanted: 3 };
const req = (env) => worker.fetch(new Request('https://app.getnovabuild.workers.dev/api/store-catalog', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify(body) }), env);
const anthropicHit = () => calls.some(c => c.url.includes('api.anthropic.com'));

// 1. Default: no paid Claude call — the catalogue builder stays on the free engines.
calls = []; await req({ AI, ANTHROPIC_API_KEY: 'k' });
assert.equal(anthropicHit(), false, 'catalogue builder must NOT call the paid Claude API by default');
console.log('✓ default store build uses free engines only — no unexpected charges');

// 2. Owner opt-in: NOVABUILD_PREMIUM_CATALOG=on re-enables the premium (paid) engine.
calls = []; await req({ AI, ANTHROPIC_API_KEY: 'k', NOVABUILD_PREMIUM_CATALOG: 'on' });
assert.equal(anthropicHit(), true, 'with NOVABUILD_PREMIUM_CATALOG=on the premium engine is used');
assert.equal(calls.find(c => c.url.includes('api.anthropic.com')).body.model, 'claude-sonnet-5-5', 'premium catalogue uses the high-quality model');
console.log('✓ owner can opt back in to premium quality with one Worker variable');

console.log('ALL CATALOGUE BUDGET-LOCK TESTS PASSED');
