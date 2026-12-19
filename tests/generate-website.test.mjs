// Run: node --experimental-strip-types --no-warnings tests/generate-website.test.mjs
import assert from 'node:assert/strict';
let handler; let envVars = {};
globalThis.Deno = { env: { get: (k) => envVars[k] }, serve: (h) => { handler = h; } };
const site = (withProducts = true) => ({ designStyle: 'luxury', palette: 'midnight', layout: 'split', eyebrow: 'e', headline: 'Headline', subheadline: 's', buttonText: 'b', servicesTitle: 't',
  sections: [1,2,3].map(i => ({ title: 't'+i, text: 'x' })), benefitsTitle: 'b', benefits: [1,2,3].map(i => ({ title: 'b'+i, text: 'x' })), processTitle: 'p', processSteps: [1,2,3].map(i => ({ title: 'p'+i, text: 'x' })),
  faqTitle: 'f', faqs: [1,2,3,4].map(i => ({ question: 'q'+i, answer: 'a' })), aboutTitle: 'a', aboutText: 'a', contactHeading: 'c', contactText: 'c', visualLabel: 'v', visualNote: 'v',
  ...(withProducts ? { products: [{ name: 'טבעת זהב', description: 'd', category: 'c', price: 450, currency: 'ILS', imagePrompt: 'ring', sku: 'R1', featured: true }] } : {}) });
let plan = {}; let calls = [];
const delay = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'AbortError')); }); });
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const kind = url.includes('anthropic') ? 'claude' : url.includes('generativelanguage') ? 'gemini:' + url.split('/models/')[1].split(':')[0] : url.includes('/api/ai-text') ? 'worker' : url.includes('/auth/v1/user') ? 'auth' : url.includes('rpc/') ? 'rpc:' + url.split('rpc/')[1] : 'other';
  const entry = { kind, t: Date.now(), body: init.body, aborted: false }; calls.push(entry);
  init.signal?.addEventListener('abort', () => { entry.aborted = true; });
  if (kind === 'auth') return new Response(JSON.stringify({ id: 'u1' }));
  if (kind === 'rpc:consume_ai_quota') return new Response(JSON.stringify({ allowed: true }));
  if (kind.startsWith('rpc:')) return new Response('{}');
  const p = kind.startsWith('gemini') ? plan.gemini : plan[kind];
  if (!p) return new Response('{"error":{"message":"down"}}', { status: 503 });
  await delay(p.ms || 50, init.signal);
  if (p.status) return new Response('{"error":{"message":"x"}}', { status: p.status });
  const w = JSON.stringify(p.site);
  if (kind === 'claude') return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Here:\n' + w }] }));
  if (kind === 'worker') return new Response(JSON.stringify({ text: w }));
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: w }] } }] }));
};
// Load the Edge Function with its time budget scaled x0.1 so the test runs in seconds.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
let code = readFileSync(new URL('../supabase/functions/generate-website/index.ts', import.meta.url), 'utf8').split('\n').slice(1).join('\n');
for (const [a, b] of [['TOTAL_BUDGET_MS = 46000','TOTAL_BUDGET_MS = 4600'],['HEDGE_AFTER_MS = 15000','HEDGE_AFTER_MS = 1500'],['remaining() > 5000','remaining() > 500'],['budget < 3000','budget < 300'],['remaining() < 4000','remaining() < 400'],['TOTAL_BUDGET_MS - 2000','TOTAL_BUDGET_MS - 200'],[']: 20000',']: 2000'],[']: 25000',']: 2500']]) code = code.split(a).join(b);
code = code.split('32000').join('3200');
const tmp = join(mkdtempSync(join(tmpdir(), 'gw-')), 'gw.ts'); writeFileSync(tmp, code);
await import(tmp);
const call = async (siteType = 'Online store') => { calls = []; const t0 = Date.now();
  const r = await handler(new Request('https://x.supabase.co/functions/v1/generate-website', { method: 'POST', headers: { authorization: 'Bearer tok', origin: 'https://app.getnovabuild.workers.dev' }, body: JSON.stringify({ businessName: 'AVERA', brief: 'חנות תכשיטים יוקרתית', siteType }) }));
  return { status: r.status, body: await r.json(), ms: Date.now() - t0 }; };
const base = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', gemini_api_key: 'g', ANTHROPIC_API_KEY: 'a' };
envVars = base;

const original = site();
original.products[0].variants = ['מידה 52', 'מידה   52', 'זהב צהוב', null, ''];
original.products.push({ ...original.products[0], name: ' טבעת  זהב ' }, { name: '' }, { name: 'צמיד', price: true });
plan = { claude: { ms: 100, site: original }, gemini: { ms: 100, site: site() } };
let r = await call(); assert.equal(r.status, 200); assert.equal(r.body.model, 'claude-sonnet-5-5'); assert.ok(!calls.some(c => c.kind.startsWith('gemini')));
assert.ok(JSON.parse(calls.find(c => c.kind === 'claude').body).system.includes('"products"'), 'schema sent to Claude');
const claudeRequest = JSON.parse(calls.find(c => c.kind === 'claude').body);
assert.match(claudeRequest.messages[0].content, /JEWELRY ART DIRECTION:/);
assert.match(claudeRequest.messages[0].content, /A price must map explicitly to that item/);
assert.match(claudeRequest.messages[0].content, /center-safe crop/);
assert.match(claudeRequest.messages[0].content, /do not pad that catalog/);
assert.match(claudeRequest.system, /\"products\":\{\"type\":\"ARRAY\",\"minItems\":1/);
assert.deepEqual(r.body.website.products.map(p => p.name), ['טבעת זהב', 'צמיד']);
assert.deepEqual(r.body.website.products[0].variants, ['מידה 52', 'זהב צהוב']);
assert.equal(r.body.website.products[1].price, 0);
console.log('✓ A: Claude answers fast -> Claude used, Gemini not called, schema sent to Claude');

plan = { claude: { ms: 3000, site: site() }, gemini: { ms: 200, site: site() } };
r = await call(); assert.equal(r.status, 200); assert.ok(r.body.model.startsWith("gemini")); assert.ok(r.ms < 2500, 'took ' + r.ms); assert.ok(calls.find(c => c.kind === 'claude').aborted, 'claude cancelled');
console.log('✓ B: Claude slow -> Gemini joins after hedge and wins (' + r.ms + 'ms of 4600 budget), Claude cancelled');

plan = { claude: { ms: 100, site: site(false) }, gemini: { ms: 100, site: site() } };
r = await call(); assert.equal(r.status, 200); assert.ok(r.body.model.startsWith('gemini')); assert.ok(r.body.website.products.length);
console.log('✓ C: Claude store without products is rejected -> Gemini store with products');

plan = { claude: { status: 500 }, gemini: { ms: 100, site: site() } };
r = await call(); assert.equal(r.status, 200); assert.ok(r.body.model.startsWith('gemini')); assert.ok(r.ms < 1000, 'no waiting for hedge: ' + r.ms);
console.log('✓ D: Claude error -> Gemini immediately (' + r.ms + 'ms)');

envVars = { ...base, ANTHROPIC_API_KEY: undefined };
plan = { gemini: { ms: 100, site: site() } };
r = await call(); assert.equal(r.status, 200); assert.ok(!calls.some(c => c.kind === 'claude'));
console.log('✓ E: no Claude key -> Gemini only');

envVars = { ...base, gemini_api_key: undefined };
plan = { claude: { status: 529 }, worker: { ms: 100, site: site(false) } };
r = await call(); assert.equal(r.status, 200); assert.equal(r.body.model, 'nb-worker');
console.log('✓ F: Claude down, no Gemini -> Worker backup still reachable (was blocked before)');

envVars = base; plan = { claude: { ms: 9000, site: site() }, gemini: { ms: 9000, site: site() }, worker: { ms: 9000, site: site() } };
r = await call(); assert.ok(r.status >= 500); assert.ok(r.ms <= 4800, 'over budget ' + r.ms);
console.log('✓ G: everything hangs -> clear error inside the budget (' + r.ms + 'ms of 4600)');

envVars = base; plan = { claude: { ms: 100, site: { ...site(), sections: [] } }, gemini: { ms: 100, site: site() } };
r = await call('Business website'); assert.equal(r.status, 200); assert.ok(r.body.model.startsWith('gemini'));
assert.doesNotMatch(JSON.parse(calls.find(c => c.kind === 'claude').body).messages[0].content, /JEWELRY ART DIRECTION:/);
console.log('✓ H: invalid Claude website -> Gemini; ordinary websites do not inherit jewelry art direction');
console.log('ALL GENERATE-WEBSITE TESTS PASSED');
process.exit(0);
