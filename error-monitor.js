/* NovaBuild AI: error monitoring. Sends uncaught JavaScript errors and failed promises from the app to
   Supabase (public.log_client_error, migration 20261205_admin_and_error_log.sql) so the owner sees them in the
   admin screen. Sends no form contents, no passwords and no page text — only the error message, file and line.
   Limits: at most 5 reports per page load, the same message only once. Loaded first, so it also catches start-up errors. */
(() => {
  const cfg = window.NOVABUILD_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
  const seen = new Set();
  let sent = 0;
  const scrub = s => String(s || '')
    .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '[email]')            // no email addresses
    .replace(/\+?\d[\d\s-]{7,}\d/g, '[number]')                     // no phone numbers
    .replace(/(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_\w+)/g, '[token]');      // no tokens/keys
  function token() {
    try {
      const key = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k));
      return key ? JSON.parse(localStorage.getItem(key))?.access_token || '' : '';
    } catch (_) { return ''; }
  }
  function report(kind, message, source) {
    const msg = scrub(message).slice(0, 600);
    if (!msg || sent >= 5 || seen.has(msg)) return;
    // Noise that is not ours: browser extensions, cross-origin "Script error." without details, aborted fetches.
    if (/^Script error\.?$|ResizeObserver loop|extension:\/\/|AbortError/i.test(msg)) return;
    seen.add(msg); sent++;
    const t = token();
    fetch(cfg.supabaseUrl + '/rest/v1/rpc/log_client_error', {
      method: 'POST', keepalive: true,
      headers: { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + (t || cfg.supabaseAnonKey), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kind: kind, p_message: msg, p_source: scrub(source).slice(0, 300), p_page: (location.pathname + location.hash).slice(0, 300), p_user_agent: navigator.userAgent.slice(0, 200) })
    }).catch(() => {});
  }
  window.addEventListener('error', e => {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) { report('resource', 'Failed to load ' + (e.target.src || e.target.href), ''); return; }
    report('error', e.message || String(e.error || 'Unknown error'), (e.filename || '') + ':' + (e.lineno || 0) + ':' + (e.colno || 0));
  }, true);
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    report('promise', (r && (r.message || r.error_description)) || String(r || 'Unhandled rejection'), (r && r.stack ? String(r.stack).split('\n')[1] || '' : '').trim());
  });
  window.NovaBuildErrors = { report: (message, source) => report('manual', message, source) };
})();
