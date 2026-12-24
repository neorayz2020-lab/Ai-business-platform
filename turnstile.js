/* Cloudflare Turnstile for sign-up, sign-in and password reset.
   The browser only collects a token; Supabase Auth verifies it with the secret key (kept only in the Supabase dashboard).
   - No turnstileSiteKey in config.js: getToken() returns undefined and nothing is loaded or shown.
   - The check could not load or run: also undefined. The request still goes out and Supabase decides, so a Cloudflare
     problem cannot lock owners out while protection is off, and cannot bypass it while protection is on.
   A token is single-use and short-lived, so every attempt renders a fresh widget and removes it afterwards. */
(() => {
  const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  const LOAD_MS = 10000, SOLVE_MS = 120000;
  const FAILED = 'בדיקת האבטחה לא הושלמה. רענן את הדף ונסה שוב. אם יש לך חוסם פרסומות או VPN, כבה אותו לרגע.';
  const BUSY = 'בדיקת האבטחה עדיין רצה. חכה רגע.';
  const siteKey = () => String(window.NOVABUILD_CONFIG?.turnstileSiteKey || '').trim();
  let loading = null, pending = false;

  function load() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const timer = setTimeout(() => fail(), LOAD_MS);
      // A failed load is forgotten, so the next attempt tries again.
      const fail = () => { clearTimeout(timer); s.remove(); loading = null; reject(new Error('Turnstile did not load')); };
      s.src = SCRIPT; s.async = true; s.onerror = fail;
      s.onload = () => { if (!window.turnstile) return fail(); clearTimeout(timer); resolve(window.turnstile); };
      document.head.append(s);
    });
    return loading;
  }
  // The sign-in gate covers the account screen, so its slot comes first.
  function slot() {
    const all = [...document.querySelectorAll('.welcome-gate [data-captcha-slot]'), ...document.querySelectorAll('[data-captcha-slot]')];
    return all.find(n => n.parentElement?.getClientRects().length) || null;
  }
  function solve(api, host, action) {
    return new Promise(resolve => {
      const box = document.createElement('div');
      let id = null, errors = 0, done = false;
      const finish = token => {
        if (done) return;
        done = true; clearTimeout(timer);
        // Removed after the callback returns: Turnstile must not be torn down from inside its own callback.
        setTimeout(() => { try { if (id) api.remove(id); } catch (_) {} box.remove(); }, 0);
        resolve(token);
      };
      const timer = setTimeout(() => finish(undefined), SOLVE_MS);
      host.append(box);
      try {
        id = api.render(box, {
          sitekey: siteKey(), action, theme: 'dark',
          size: host.clientWidth < 300 ? 'compact' : 'flexible', // the wide widget needs 300px
          'response-field': false, 'retry-interval': 1500,
          callback: token => finish(token),
          'error-callback': () => { if (++errors > 1) finish(undefined); return true; }, // one automatic retry
          'unsupported-callback': () => finish(undefined)
        });
      } catch (_) { finish(undefined); }
    });
  }
  async function getToken(action) {
    if (!siteKey()) return undefined;
    if (pending) throw new Error(BUSY);
    pending = true;
    try {
      const api = await load(), host = slot();
      return host ? await solve(api, host, action) : undefined;
    } catch (_) { return undefined; }
    finally { pending = false; }
  }
  window.NovaCaptcha = {
    getToken,
    // Supabase answers in English with code "captcha_failed"; owners get a clear sentence instead.
    explain: error => error?.code === 'captcha_failed' || /captcha/i.test(error?.message || '') ? FAILED : error?.message || '',
    isMessage: text => text === FAILED || text === BUSY
  };
  // Start loading as soon as the visitor touches the form, so the check is ready when they press the button.
  document.addEventListener('focusin', e => { if (siteKey() && e.target.closest?.('#gateAuthForm, #authForms')) load().catch(() => {}); });
})();
