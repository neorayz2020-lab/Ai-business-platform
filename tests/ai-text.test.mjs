// Run: node tests/ai-text.test.mjs
import assert from 'node:assert/strict';
const mod = await import(new URL('../worker.js', import.meta.url));
const worker = mod.default;
let calls = [];
let quotaReply = { allowed: true, quota: 150, used: 1 };
let claudeOk = true;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push({ url, body: init.body ? JSON.parse(init.body) : null, signal: !!init.signal });
  if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u1' }), { status: 200 });
  if (url.endsWith('/rpc/consume_ai_quota')) return quotaReply === 'down' ? new Response('x', { status: 500 }) : new Response(JSON.stringify(quotaReply), { status: 200 });
  if (url.includes('api.anthropic.com')) return claudeOk ? new Response(JSON.stringify({ content: [{ type: 'text', text: 'hi from claude' }] }), { status: 200 }) : new Response(JSON.stringify({ error: { message: 'overloaded' } }), { status: 529 });
  throw new Error('unexpected ' + url);
};
const AI = { run: async (model) => ({ response: 'hi from ' + model }) };
const req = (body, auth = 'Bearer tok') => new Request('https://app.getnovabuild.workers.dev/api/ai-text', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const run = async (body, env) => { calls = []; const r = await worker.fetch(req(body), env); return { status: r.status, body: await r.json() }; };
const msg = { messages: [{ role: 'user', content: 'hello' }] };
const env = { AI, ANTHROPIC_API_KEY: 'k' };

// 1. default -> Haiku, quota consumed, timeout signal set
let r = await run(msg, env);
assert.equal(r.status, 200); assert.equal(r.body.model, 'claude-haiku-5-5');
assert.ok(calls.some(c => c.url.endsWith('consume_ai_quota') && c.body.p_kind === 'text'));
assert.ok(calls.find(c => c.url.includes('anthropic')).signal, 'Claude call has a timeout');
assert.ok(!JSON.stringify(calls).includes('fable'), 'no Fable');
console.log('✓ default request uses Haiku, charges text quota, has timeout');
// 2. quality high -> Sonnet
r = await run({ ...msg, quality: 'high' }, env); assert.equal(r.body.model, 'claude-sonnet-5-5'); console.log('✓ quality high uses Sonnet');
// 3. env override
r = await run(msg, { ...env, CLAUDE_TEXT_MODEL: 'claude-x' }); assert.equal(r.body.model, 'claude-x'); console.log('✓ model can be changed by Worker variable');
// 4. quota exhausted -> 429, no Claude call
quotaReply = { allowed: false, quota: 150 }; r = await run(msg, env);
assert.equal(r.status, 429); assert.ok(!calls.some(c => c.url.includes('anthropic'))); console.log('✓ quota exhausted -> 429, Claude not called');
// 5. quota service down -> free Workers AI only
quotaReply = 'down'; r = await run(msg, env);
assert.equal(r.status, 200); assert.equal(r.body.provider, 'cloudflare'); assert.ok(!calls.some(c => c.url.includes('anthropic'))); console.log('✓ quota service down -> free model, no paid call');
// 6. Claude fails -> Workers AI backup
quotaReply = { allowed: true, quota: 150 }; claudeOk = false; r = await run(msg, env);
assert.equal(r.status, 200); assert.equal(r.body.provider, 'cloudflare'); console.log('✓ Claude failure -> Workers AI backup');
// 7. no auth -> 401
calls = []; const r7 = await worker.fetch(req(msg, ''), env); assert.equal(r7.status, 401); console.log('✓ signed-out -> 401');
// 8. temperature 0 kept
claudeOk = true; await run({ ...msg, temperature: 0 }, env); assert.equal(calls.find(c => c.url.includes('anthropic')).body.temperature, 0); console.log('✓ temperature 0 respected');
console.log('ALL WORKER TESTS PASSED');
r = await run({...msg,quality:'high',providerPolicy:'cloudflare-only'},env); assert.equal(r.body.provider,'cloudflare'); assert.ok(!calls.some(c=>c.url.includes('anthropic')));console.log('✓ explicit Cloudflare-only route does not invoke Anthropic');
r = await run({...msg,quality:'high'},{...env,NOVABUILD_AI_PROVIDER:'cloudflare-only'}); assert.equal(r.body.provider,'cloudflare'); assert.ok(!calls.some(c=>c.url.includes('anthropic')));console.log('✓ server provider setting constrains all calls to Cloudflare');

// Free allowance used up -> Gemini through text-backup, never Anthropic; a strict Cloudflare-only call has no backup.
{const before=globalThis.fetch;let backup=[];globalThis.fetch=async(url,init={})=>{if(String(url).endsWith('/functions/v1/text-backup')){backup.push(JSON.parse(init.body));return new Response(JSON.stringify({text:'{"products":[{"name":"טבעת","description":"טבעת כסף"}]}',model:'gemini-x'}),{status:200});}return before(url,init);};
const spent={AI:{run:async()=>{throw new Error('4006: you have used up your daily free allocation of 10,000 neurons')}}};
r=await run({...msg,providerPolicy:'free-only'},{...spent,ANTHROPIC_API_KEY:'k'});assert.equal(r.status,200);assert.equal(r.body.provider,'gemini');assert.ok(!calls.some(c=>c.url.includes('anthropic')));
r=await run({...msg,providerPolicy:'cloudflare-only'},spent);assert.equal(r.status,503);assert.equal(r.body.code,'AI_DAILY_LIMIT');assert.match(r.body.error,/המכסה היומית/);assert.equal(backup.length,1);
const s=await worker.fetch(new Request('https://app.getnovabuild.workers.dev/api/store-catalog',{method:'POST',headers:{authorization:'Bearer tok'},body:JSON.stringify({brief:'חנות למכירת תכשיטים',wanted:1})}),spent);assert.equal(s.status,200);assert.equal((await s.json()).store.products[0].name,'טבעת');assert.equal(backup.at(-1).json,true);
let args;await run({...msg,providerPolicy:'free-only'},{AI:{run:async(m,a)=>{args=a;return{response:'ok'}}}});assert.equal(args.chat_template_kwargs.enable_thinking,false);globalThis.fetch=before;console.log('✓ used-up free allowance -> Gemini backup');}
