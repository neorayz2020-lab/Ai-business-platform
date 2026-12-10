// Run: node --experimental-strip-types --no-warnings tests/social-meta.test.mjs
// Security tests for the Meta (Facebook / Instagram) connection. Meta and the database are mocked; no real network.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { createHmac, createHash } from 'node:crypto';

let passed = 0; const ok = (name) => { passed++; console.log('✓ ' + name); };
const SUPA = 'https://proj.supabase.co';
const envVars = { META_APP_ID: '111', META_APP_SECRET: 'app-secret-xyz', SOCIAL_TOKEN_KEY: 'k'.repeat(40), SUPABASE_URL: SUPA, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' };
let handler;
globalThis.Deno = { env: { get: k => envVars[k] }, serve: h => { handler = h; } };
const src = readFileSync(new URL('../supabase/functions/social-meta/index.ts', import.meta.url), 'utf8');
const file = join(mkdtempSync(join(tmpdir(), 'sm-')), 'f.ts');
writeFileSync(file, src.split('\n').slice(1).join('\n'));
const m = await import(file);

// ---- in-memory database + Meta mock ----
const USER_A = '11111111-1111-4111-8111-111111111111', USER_B = '22222222-2222-4222-8222-222222222222';
const tokens = { 'Bearer a': USER_A, 'Bearer b': USER_B };
let igPolls = 0, tables, metaPages, metaBusinessPages, graphCalls, dbFail;
const reset = () => { tables = { social_oauth_flows: [], social_connections: [], social_tokens: [], social_publish_log: [] }; metaPages = [{ id: '1001', name: 'Glass Works', access_token: 'PAGE_TOKEN_1' }]; metaBusinessPages = []; graphCalls = []; dbFail = false; };
const uuid = () => crypto.randomUUID();
function matches(row, params) {
  for (const [k, v] of params) {
    if (['select', 'on_conflict', 'order', 'limit'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    const cell = row[k];
    if (op === 'eq' && String(cell) !== val) return false;
    if (op === 'gt' && !(new Date(cell) > new Date(val))) return false;
    if (op === 'lt' && !(new Date(cell) < new Date(val))) return false;
    if (op === 'gte' && !(new Date(cell) >= new Date(val))) return false;
  }
  return true;
}
const resp = (body, status = 200, headers = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input)); const method = (init.method || 'GET').toUpperCase();
  if (url.origin === SUPA && url.pathname === '/auth/v1/user') { const id = tokens[init.headers.Authorization]; return id ? resp({ id }) : resp({}, 401); }
  if (url.origin === SUPA && url.pathname.startsWith('/rest/v1/')) {
    assert.equal(init.headers.Authorization, 'Bearer service');
    if (dbFail && method === 'POST' && url.pathname.endsWith('social_tokens')) return resp({ message: 'boom' }, 500);
    const t = url.pathname.slice('/rest/v1/'.length); const rows = tables[t]; const params = [...url.searchParams];
    const hit = rows.filter(r => matches(r, params));
    if (method === 'GET') return resp(hit);
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': '0-0/' + hit.length } });
    if (method === 'DELETE') { tables[t] = rows.filter(r => !hit.includes(r)); return resp(hit); }
    if (method === 'PATCH') { const patch = JSON.parse(init.body); hit.forEach(r => Object.assign(r, patch)); return resp(hit); }
    if (method === 'POST') {
      const body = JSON.parse(init.body); const conflict = url.searchParams.get('on_conflict');
      let row = conflict ? rows.find(r => conflict.split(',').every(c => String(r[c]) === String(body[c]))) : null;
      if (row) Object.assign(row, body); else { row = { id: uuid(), created_at: new Date().toISOString(), status: 'started', expires_at: new Date(Date.now() + 600000).toISOString(), ...body }; if (t === 'social_tokens') delete row.id; rows.push(row); }
      return resp([row], 201);
    }
  }
  if (url.hostname === 'graph.facebook.com') {
    const p = method === 'GET' ? url.searchParams : new URLSearchParams(String(init.body));
    graphCalls.push({ path: url.pathname, params: Object.fromEntries(p) });
    if (p.get('access_token')) assert.equal(p.get('appsecret_proof'), createHmac('sha256', 'app-secret-xyz').update(p.get('access_token')).digest('hex'), 'every token call carries appsecret_proof');
    if (url.pathname.endsWith('/oauth/access_token')) return p.get('code') === 'GOOD' || p.get('fb_exchange_token') ? resp({ access_token: p.get('code') ? 'SHORT' : 'LONG' }) : resp({ error: { message: 'bad code' } }, 400);
    if (url.pathname.endsWith('/me/accounts')) return resp({ data: metaPages });
    if (url.pathname.endsWith('/me/businesses')) return resp({ data: metaBusinessPages.length ? [{ id: '77' }] : [] });
    if (url.pathname.endsWith('/77/owned_pages')) return resp({ data: metaBusinessPages });
    if (url.pathname.endsWith('/feed')) return resp({ id: 'post_1' });
    if (url.pathname.endsWith('/media')) { assert.ok(p.get('image_url') && p.get('caption')); return resp({ id: 'cont_' + (globalThis.igMode || 'ok') }); }
    if (url.pathname.endsWith('/cont_ok')) { igPolls++; return resp({ status_code: igPolls < 2 ? 'IN_PROGRESS' : 'FINISHED' }); }
    if (url.pathname.endsWith('/cont_err')) return resp({ status_code: 'ERROR' });
    if (url.pathname.endsWith('/media_publish')) { assert.equal(p.get('creation_id'), 'cont_ok'); return resp({ id: 'ig_post_1' }); }
    if (url.pathname.endsWith('/photos')) { assert.ok(p.get('url') && p.get('caption')); return resp({ id: 'photo_1', post_id: 'page_post_photo' }); }
  }
  throw new Error('unexpected fetch ' + method + ' ' + url);
};
const post = (auth, body) => handler(new Request(SUPA + '/functions/v1/social-meta', { method: 'POST', headers: { authorization: auth, origin: 'https://app.getnovabuild.workers.dev', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const callback = (qs) => handler(new Request(SUPA + '/functions/v1/social-meta?' + qs, { method: 'GET' }));
const startFlow = async (auth) => { const r = await post(auth, { action: 'start' }); assert.equal(r.status, 200); return new URL((await r.json()).url).searchParams.get('state'); };
const claimFrom = (res) => { const loc = res.headers.get('location'); const mm = /claim=([A-Za-z0-9_-]+)/.exec(loc); return { loc, claim: mm?.[1] }; };

// 1. state signing
reset();
const fid = uuid();
const st = await m.signState(fid);
assert.equal(await m.readState(st), fid); ok('valid state is accepted');
assert.equal(await m.readState(st.slice(0, -2) + (st.endsWith('A') ? 'B' : 'A') + st.slice(-1)), null); ok('tampered signature is rejected');
assert.equal(await m.readState(await m.signState(fid, Date.now() - 11 * 60 * 1000)), null); ok('expired state is rejected');
assert.equal(await m.readState('garbage'), null); ok('garbage state is rejected');

// 2. pagesToTargets
const tg = m.pagesToTargets([{ id: '5', name: 'P', access_token: 'T', instagram_business_account: { id: '9', username: 'shop' } }, { id: '5', name: 'dup', access_token: 'T' }, { id: 'bad id', access_token: 'x' }, { id: '6', name: 'no token' }]);
assert.deepEqual(tg.map(t => t.platform + ':' + t.id), ['facebook:5', 'instagram:9']); ok('pages are deduplicated and invalid entries dropped');

// 3. happy path: same user starts and finishes
reset();
let state = await startFlow('Bearer a');
assert.match(state, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
let res = await callback('code=GOOD&state=' + encodeURIComponent(state));
let { loc, claim } = claimFrom(res);
assert.equal(res.status, 302); assert.ok(loc.includes('?social=review#connections&claim='), loc);
assert.equal(tables.social_connections.length, 0, 'nothing is attached before the owner finalizes'); ok('callback stores the result but attaches nothing by itself');
assert.ok(!JSON.stringify(tables.social_oauth_flows).includes('PAGE_TOKEN_1'), 'page token encrypted at rest'); ok('pending page token is encrypted at rest');
res = await post('Bearer a', { action: 'finalize', claim });
let body = await res.json();
assert.equal(res.status, 200, JSON.stringify(body)); assert.deepEqual(body.accounts, ['Facebook Glass Works']);
assert.equal(tables.social_connections.length, 1); assert.equal(tables.social_connections[0].user_id, USER_A);
assert.ok(!tables.social_tokens[0].token_encrypted.includes('PAGE_TOKEN_1')); assert.equal(await m.decrypt(tables.social_tokens[0].token_encrypted), 'PAGE_TOKEN_1');
assert.equal(tables.social_oauth_flows.length, 0); ok('owner finalizes: page saved to the right user with an encrypted token');
assert.ok(graphCalls.some(c => c.path.endsWith('/me/accounts') && c.params.appsecret_proof)); ok('Graph calls carry appsecret_proof');

// 4. replaying the same Meta callback does nothing
res = await callback('code=GOOD&state=' + encodeURIComponent(state));
assert.ok(res.headers.get('location').includes('social=expired')); ok('replayed callback is refused');
// 5. replaying the claim does nothing
res = await post('Bearer a', { action: 'finalize', claim });
assert.equal(res.status, 410); ok('claim can be used only once');

// 6. ATTACK: B starts a flow and tricks A into approving it. A's page must not end up on B's account.
reset();
state = await startFlow('Bearer b');
({ claim } = claimFrom(await callback('code=GOOD&state=' + encodeURIComponent(state))));
res = await post('Bearer a', { action: 'finalize', claim }); // victim's browser lands on the app logged in as A
assert.equal(res.status, 403); assert.equal(tables.social_connections.length, 0);
assert.equal(tables.social_oauth_flows.length, 0, 'flow destroyed after the blocked attempt');
res = await post('Bearer b', { action: 'finalize', claim }); // attacker cannot finish it later either
assert.equal(res.status, 410); assert.equal(tables.social_connections.length, 0);
ok('a Facebook login link started by another account can never attach your page to it');

// 7. attacker guesses claims
reset();
state = await startFlow('Bearer a'); await callback('code=GOOD&state=' + encodeURIComponent(state));
res = await post('Bearer b', { action: 'finalize', claim: 'A'.repeat(43) });
assert.equal(res.status, 410); assert.equal(tables.social_connections.length, 0); ok('guessed claim finds nothing');
res = await post('Bearer b', { action: 'finalize', claim: "x' or 1=1" });
assert.equal(res.status, 400); ok('malformed claim is rejected');

// 8. not logged in
res = await post('', { action: 'start' }); assert.equal(res.status, 401); ok('start needs a NovaBuild login');
res = await post('', { action: 'finalize', claim: 'A'.repeat(43) }); assert.equal(res.status, 401); ok('finalize needs a NovaBuild login');

// 9. denied / bad code / no pages
reset();
state = await startFlow('Bearer a');
res = await callback('error=access_denied&state=' + encodeURIComponent(state));
assert.ok(res.headers.get('location').includes('social=denied')); assert.equal(tables.social_oauth_flows.length, 0); ok('cancel at Meta cleans up');
state = await startFlow('Bearer a');
res = await callback('code=BAD&state=' + encodeURIComponent(state));
assert.ok(res.headers.get('location').includes('social=failed')); assert.equal(tables.social_oauth_flows.length, 0); ok('bad code fails and cleans up');
metaPages = [];
state = await startFlow('Bearer a');
res = await callback('code=GOOD&state=' + encodeURIComponent(state));
assert.ok(res.headers.get('location').includes('social=no_pages')); ok('no pages: honest "no_pages" instead of "connected"');

// 10. pages that live in a Business Portfolio are found
reset(); metaPages = []; metaBusinessPages = [{ id: '2002', name: 'Clean Home', access_token: 'PT2' }];
state = await startFlow('Bearer a');
({ claim } = claimFrom(await callback('code=GOOD&state=' + encodeURIComponent(state))));
body = await (await post('Bearer a', { action: 'finalize', claim })).json();
assert.deepEqual(body.accounts, ['Facebook Clean Home']); ok('Business Portfolio pages are found');

// 11. a failed save is reported as a failure
reset(); state = await startFlow('Bearer a');
({ claim } = claimFrom(await callback('code=GOOD&state=' + encodeURIComponent(state))));
dbFail = true;
res = await post('Bearer a', { action: 'finalize', claim });
assert.equal(res.status, 500); ok('database failure is not reported as success');

// 12. rate limits
reset();
for (let i = 0; i < 5; i++) assert.equal((await post('Bearer a', { action: 'start' })).status, 200);
assert.equal((await post('Bearer a', { action: 'start' })).status, 429); ok('connect attempts are rate limited');
reset();
tables.social_connections.push({ id: '33333333-3333-4333-8333-333333333333', user_id: USER_A, platform: 'facebook', account_id: '1001', status: 'active' });
tables.social_tokens.push({ connection_id: '33333333-3333-4333-8333-333333333333', token_encrypted: await m.encrypt('PAGE_TOKEN_1') });
res = await post('Bearer a', { action: 'publish', connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi' });
assert.equal(res.status, 400); ok('publish without explicit approval is refused');
res = await post('Bearer b', { action: 'publish', approved: true, connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi' });
assert.equal(res.status, 404); ok("another user cannot publish to your page");
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi', imageUrl: 'https://proj.supabase.co/storage/v1/object/public/media/x/a.jpg' });
assert.equal((await res.json()).externalId, 'page_post_photo'); ok('Facebook post with a picture is published as a photo post');
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi' });
assert.equal((await res.json()).externalId, 'post_1'); ok('Facebook post without a picture stays a text post');
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi', imageUrl: 'http://evil/x.jpg' });
assert.equal(res.status, 400); ok('non-https picture link is refused');
tables.social_connections.push({ id: '44444444-4444-4444-8444-444444444444', user_id: USER_A, platform: 'instagram', account_id: '9001', status: 'active' });
tables.social_tokens.push({ connection_id: '44444444-4444-4444-8444-444444444444', token_encrypted: await m.encrypt('PAGE_TOKEN_1') });
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '44444444-4444-4444-8444-444444444444', text: 'hi' });
assert.equal(res.status, 400); ok('Instagram without a picture is refused');
const realTimeout = globalThis.setTimeout; globalThis.setTimeout = (f) => realTimeout(f, 0);
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '44444444-4444-4444-8444-444444444444', text: 'hi', imageUrl: 'https://x/a.jpg' });
assert.equal((await res.json()).externalId, 'ig_post_1'); assert.ok(igPolls >= 2); ok('Instagram waits until the picture is processed, then publishes');
globalThis.igMode = 'err';
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '44444444-4444-4444-8444-444444444444', text: 'hi', imageUrl: 'https://x/a.jpg' });
assert.equal(res.status, 422); ok('Instagram processing error gives a clear message'); globalThis.igMode = 'ok'; globalThis.setTimeout = realTimeout;
for (let i = 0; i < 20; i++) tables.social_publish_log.push({ id: uuid(), user_id: USER_A, created_at: new Date().toISOString() });
res = await post('Bearer a', { action: 'publish', approved: true, connectionId: '33333333-3333-4333-8333-333333333333', text: 'hi' });
assert.equal(res.status, 429); ok('publishing is rate limited');

// 13. scope asks for business_management
reset();
const link = new URL((await (await post('Bearer a', { action: 'start' })).json()).url);
assert.ok(link.searchParams.get('scope').split(',').includes('business_management')); ok('login asks for business_management');

console.log(`\n${passed} passed`);
