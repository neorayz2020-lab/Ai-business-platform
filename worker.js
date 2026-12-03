// NovaBuild AI Worker: serves published customer sites at /s/<slug>; every other path goes to the static app.
// Customer HTML is untrusted: it is served with a CSP that forbids scripts and puts it in an opaque origin (sandbox),
// so it can never read the app's session or call the API as the visitor. Contact forms may POST only to the dedicated lead endpoint.
const SUPABASE_URL = 'https://cpluijlgsuaamaycwojm.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_dBk-aeHuSykZdSqB8XKwSQ_gU2uJQCO'; // public by design (same as config.js)
const SITE_CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https: data:; base-uri 'none'; form-action https://cpluijlgsuaamaycwojm.supabase.co/functions/v1/submit-site-lead; frame-ancestors 'self'; sandbox allow-forms allow-popups allow-popups-to-escape-sandbox";
const page = (status, body) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f2ec;color:#14264a;text-align:center" dir="rtl"><div><h1>' + body + '</h1></div>', { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
    return new Response(request.method === 'HEAD' ? null : rows[0].html, { status: 200, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': SITE_CSP, 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer', 'Cache-Control': 'public, max-age=60' } });
  }
};
