// NovaBuild AI Worker: serves published customer sites at /s/<slug>; every other path goes to the static app.
// Customer HTML is untrusted: it is served with a CSP that forbids scripts and puts it in an opaque origin (sandbox),
// so it can never read the app's session or call the API as the visitor. Contact forms may POST only to the dedicated lead endpoint.
const SUPABASE_URL = 'https://cpluijlgsuaamaycwojm.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_dBk-aeHuSykZdSqB8XKwSQ_gU2uJQCO'; // public by design (same as config.js)
const SITE_CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https: data:; base-uri 'none'; form-action https://cpluijlgsuaamaycwojm.supabase.co/functions/v1/submit-site-lead 'self' https://app.getnovabuild.workers.dev https://wa.me https://api.whatsapp.com; frame-ancestors 'self'; sandbox allow-forms allow-popups allow-popups-to-escape-sandbox";
const page = (status, body) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f2ec;color:#14264a;text-align:center" dir="rtl"><div><h1>' + body + '</h1></div>', { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// ---- AI images on Cloudflare Workers AI (binding "AI" in wrangler.toml; no API key needed) -------------------
// Used by the app when the Supabase image functions cannot make a picture (Gemini quota). Signed-in users only;
// each image uses one unit of the user's durable daily image quota (public.consume_ai_quota).
// Best photorealistic model first (Leonardo Lucid Origin), then the fast FLUX.1 schnell as a backup
// (e.g. when the daily free Workers AI allowance is used up).
const IMAGE_MODEL = '@cf/leonardo/lucid-origin';
const IMAGE_BACKUP_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
async function aiImage(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  if (!env.AI) return json({ error: 'Workers AI is not connected to this Worker.', code: 'WORKERS_AI_NOT_BOUND' }, 503);
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'צריך להתחבר לחשבון.', code: 'AUTH_REQUIRED' }, 401);
  const who = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: PUBLISHABLE_KEY, Authorization: auth } }).catch(() => null);
  if (!who || !who.ok) return json({ error: 'צריך להתחבר לחשבון.', code: 'AUTH_REQUIRED' }, 401);
  let input; try { input = await request.json(); } catch (_) { return json({ error: 'Invalid JSON', code: 'INVALID_JSON' }, 400); }
  const prompt = String(input?.prompt || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 1500);
  if (prompt.length < 10) return json({ error: 'Missing prompt', code: 'MISSING_PROMPT' }, 400);
  const quota = await fetch(SUPABASE_URL + '/rest/v1/rpc/consume_ai_quota', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_kind: 'image', p_cost: 1 }) }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (quota && quota.allowed === false) return json({ error: 'הגעת למכסה היומית של יצירת תמונות (' + quota.quota + ' ביום). המכסה מתחדשת מחר.', code: 'DAILY_QUOTA' }, 429);
  try {
    const full = prompt + '\nPhotorealistic, editorial, magazine-quality photograph: natural light, sharp focus, rich detail, true-to-life colours, shot on a professional full-frame camera. No text, letters, logos of other brands or watermarks. Nothing hateful, sexual, violent or deceptive; no real people\'s faces.';
    let out = null, model = IMAGE_MODEL;
    try { out = await env.AI.run(IMAGE_MODEL, { prompt: full, guidance: 4.5, num_steps: 24, width: 1344, height: 896 }); }
    catch (_) { out = null; }
    if (typeof out?.image !== 'string' || !out.image) { model = IMAGE_BACKUP_MODEL; out = await env.AI.run(IMAGE_BACKUP_MODEL, { prompt: full, steps: 8 }); }
    const image = typeof out?.image === 'string' ? out.image : '';
    if (!image) return json({ error: 'מנוע התמונות לא החזיר תמונה.', code: 'EMPTY_IMAGE' }, 502);
    return json({ imageBase64: image, mimeType: image.startsWith('iVBOR') ? 'image/png' : 'image/jpeg', provider: 'cloudflare', model });
  } catch (error) {
    return json({ error: 'מנוע התמונות של Cloudflare לא זמין כרגע. נסה שוב בעוד דקה.', code: 'WORKERS_AI_FAILED', detail: String(error?.message || error).slice(0, 160) }, 503);
  }
}

// Text backup for the Supabase AI functions when Gemini is over quota (same user check and daily text quota).
const TEXT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
async function aiText(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!env.AI) return json({ error: 'Workers AI is not connected to this Worker.', code: 'WORKERS_AI_NOT_BOUND' }, 503);
  const auth = request.headers.get('authorization') || '';
  const who = auth.startsWith('Bearer ') ? await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: PUBLISHABLE_KEY, Authorization: auth } }).catch(() => null) : null;
  if (!who || !who.ok) return json({ error: 'AUTH_REQUIRED' }, 401);
  let input; try { input = await request.json(); } catch (_) { return json({ error: 'Invalid JSON' }, 400); }
  const messages = (Array.isArray(input?.messages) ? input.messages : []).slice(-12)
    .map(m => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: String(m?.content || '').slice(0, 12000) })).filter(m => m.content);
  if (!messages.length) return json({ error: 'Missing messages' }, 400);
  const system = String(input?.system || '').slice(0, 12000);
  try {
    const args = { messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages], max_tokens: Math.min(Number(input?.max_tokens) || 2000, 6000), temperature: Math.min(Number(input?.temperature) || .5, 1) };
    let out; let lastError;
    for (const model of [TEXT_MODEL, '@cf/meta/llama-3.3-70b-instruct-fp8-fast']) {
      try { out = await env.AI.run(model, args); break; } catch (error) { lastError = error; }
    }
    if (!out) throw lastError;
    const text = typeof out?.response === 'string' ? out.response : String(out?.choices?.[0]?.message?.content || '');
    if (!text.trim()) return json({ error: 'empty' }, 502);
    return json({ text, model: TEXT_MODEL });
  } catch (error) {
    return json({ error: 'WORKERS_AI_FAILED', detail: String(error?.message || error).slice(0, 160) }, 503);
  }
}

// ---- Visit tracking for published sites --------------------------------------------------------------------
// Runs after the page is sent (ctx.waitUntil), so it never slows the site down or breaks it if Supabase is down.
// No IP or user agent is stored: only a SHA-256 of IP + user agent + day + slug (counts a visitor once a day per site).
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|embedly|quora|pinterest|vkshare|headless|lighthouse|pagespeed|monitor|uptime|curl|wget|python|node-fetch|axios|go-http/i;
async function recordVisit(request, slug) {
  try {
    const ua = request.headers.get('user-agent') || '';
    if (!ua || BOT_UA.test(ua)) return;
    if ((request.headers.get('purpose') || request.headers.get('sec-purpose') || '').includes('prefetch')) return;
    const ip = request.headers.get('cf-connecting-ip') || '';
    const day = new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + ua + '|' + day + '|' + slug));
    const visitor = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    let referrer = '';
    try { const r = new URL(request.headers.get('referer') || ''); if (r.hostname !== new URL(request.url).hostname) referrer = r.hostname.replace(/^www\./, '').slice(0, 120); } catch (_) {}
    const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
    const country = String(request.cf?.country || '').toUpperCase().slice(0, 2);
    await fetch(SUPABASE_URL + '/rest/v1/rpc/record_site_visit', { method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, Authorization: 'Bearer ' + PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug, p_visitor: visitor, p_referrer: referrer, p_device: device, p_country: /^[A-Z]{2}$/.test(country) ? country : '' }) });
  } catch (_) { /* tracking must never affect the site */ }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai-image') return aiImage(request, env);
    if (url.pathname === '/api/ai-text') return aiText(request, env);
    const m = url.pathname.match(/^\/s\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/);
    if (!m) return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return page(405, 'Method not allowed');
    // Thank-you / error page after a visitor sends the site's contact form (see supabase/functions/submit-site-lead).
    const lead = url.searchParams.get('lead');
    if (lead === 'sent' || lead === 'error') {
      const text = lead === 'sent' ? 'תודה! הפנייה נשלחה ונחזור אליכם בהקדם.' : 'הפנייה לא נשלחה. בדקו שמילאתם שם ופרטי קשר ונסו שוב.';
      const res = page(lead === 'sent' ? 200 : 400, text);
      const html = (await res.text()).replace('</h1>', '</h1><p><a href="/s/' + m[1] + '" style="color:#14264a;font-size:18px">חזרה לאתר</a></p>');
      return new Response(html, { status: res.status, headers: res.headers });
    }
    let rows;
    try {
      const r = await fetch(SUPABASE_URL + '/rest/v1/published_sites?select=html&published=eq.true&limit=1&slug=eq.' + m[1], { headers: { apikey: PUBLISHABLE_KEY, Accept: 'application/json' } });
      if (!r.ok) return page(502, 'האתר לא זמין כרגע');
      rows = await r.json();
    } catch (_) { return page(502, 'האתר לא זמין כרגע'); }
    if (!Array.isArray(rows) || !rows.length || typeof rows[0].html !== 'string') return page(404, 'האתר לא נמצא');
    if (request.method === 'GET' && ctx?.waitUntil) ctx.waitUntil(recordVisit(request, m[1]));
    return new Response(request.method === 'HEAD' ? null : rows[0].html, { status: 200, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': SITE_CSP, 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer', 'Cache-Control': 'public, max-age=60' } });
  }
};
