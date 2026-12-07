/* NovaBuild AI: built-in health check. Runs from the owner's own browser and tells them, in plain words, what is
   connected and what is not. It sends only invalid/empty requests to the AI functions (no AI quota is used), except
   for the optional "test the AI" button, which sends one short message. No secrets are read or displayed. */
(() => {
  const root = document.getElementById('systemCheck');
  if (!root) return;
  // Owner/admin only: the panel stays hidden unless public.is_app_admin() says this signed-in user is an admin.
  const panel = document.getElementById('systemCheckPanel');
  let adminFor = null;
  async function gate() {
    const a = window.NovaBuildAuth, u = a?.getCurrentUser?.(), c = a?.getClient?.();
    if (!u || !c) { adminFor = null; if (panel) { panel.hidden = true; panel.classList.add('hidden'); } return; }
    if (adminFor === u.id) return;
    let ok = false;
    try { const { data, error } = await c.rpc('is_app_admin'); ok = !error && data === true; } catch (_) { ok = false; }
    adminFor = u.id;
    if (panel) { panel.hidden = !ok; panel.classList.toggle('hidden', !ok); }
  }
  window.addEventListener('novabuild:subscription', gate);
  window.addEventListener('novabuild:business-profile', gate);
  setTimeout(gate, 1500); setTimeout(gate, 5000);
  const lang = () => window.NovaBuildI18n?.getLanguage?.() || 'he';
  const t = (he, en) => (lang() === 'en' ? en : he);
  const cfg = () => window.NOVABUILD_CONFIG || {};
  const auth = () => window.NovaBuildAuth;

  const TABLES = ['profiles', 'business_profiles', 'website_projects', 'agent_runs', 'agent_tasks', 'billing_subscriptions', 'leads', 'ad_metrics'];
  // [function name, request body that must be rejected with a validation error, needs sign-in, expected validation codes]
  const FUNCTIONS = [
    ['ai-assistant', { language: 'he', messages: [] }, false, ['EMPTY_MESSAGE']],
    ['business-agent', { mode: 'check' }, false, ['UNKNOWN_AGENT']],
    ['generate-website', {}, true, ['MISSING_BRIEF']],
    ['generate-creative', {}, true, ['MISSING_FIELDS']],
    ['business-trends', {}, true, ['MISSING_TOPIC']]
  ];

  let rows = [];
  let running = false;
  let testReply = '';

  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v; else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(kid => { if (kid) node.append(kid.nodeType ? kid : document.createTextNode(String(kid))); });
    return node;
  }

  const add = (status, title, detail) => { rows.push({ status, title, detail }); render(); };

  async function callFunction(name, body, token) {
    const url = (cfg().supabaseUrl || '').replace(/\/$/, '') + '/functions/v1/' + name;
    const headers = { 'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey };
    if (token) headers.Authorization = 'Bearer ' + token;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      return { status: response.status, data };
    } finally { clearTimeout(timer); }
  }

  function explainFunction(name, needsSignIn, okCodes, result, signedIn) {
    const { status, data } = result;
    const code = data?.code || '';
    if (okCodes.includes(code) || (status === 400 && code)) return ['ok', t('פרוסה ומגיבה', 'Deployed and responding')];
    if (code === 'AI_NOT_CONFIGURED') return ['bad', t('חסר מפתח gemini_api_key ב-Supabase (Edge Functions → Secrets).', 'The gemini_api_key secret is missing in Supabase (Edge Functions, Secrets).')];
    if (status === 404) return ['bad', t('הפונקציה לא פרוסה ב-Supabase. צריך לפרוס אותה.', 'The function is not deployed in Supabase. Deploy it.')];
    if (status === 401 || status === 403) {
      if (code === 'AUTH_REQUIRED' && !signedIn) return ['warn', t('דורשת התחברות. התחבר ובדוק שוב.', 'Requires sign-in. Sign in and check again.')];
      if (code === 'PRO_REQUIRED') return ['ok', t('פרוסה (דורשת מנוי Pro).', 'Deployed (requires Pro).')];
      return ['bad', t('נדחתה באימות (401/403). ב-Supabase: Edge Functions → הפונקציה → כבה "Verify JWT", או התחבר מחדש.', 'Rejected by authentication (401/403). In Supabase open the function and turn off "Verify JWT", or sign in again.')];
    }
    if (status === 429) return ['warn', t('מוגבלת זמנית (יותר מדי בקשות). נסה שוב בעוד כמה דקות.', 'Temporarily rate limited. Try again in a few minutes.')];
    if (status >= 500) return ['bad', t('שגיאת שרת ' + status + (code ? ' (' + code + ')' : '') + '. בדוק Logs של הפונקציה ב-Supabase.', 'Server error ' + status + (code ? ' (' + code + ')' : '') + '. Check the function logs in Supabase.')];
    return ['warn', t('תשובה לא צפויה: ' + status + ' ' + code, 'Unexpected answer: ' + status + ' ' + code)];
  }

  async function run() {
    if (running) return;
    running = true; rows = []; testReply = ''; render();
    const a = auth();
    const c = a?.getClient?.();
    const user = a?.getCurrentUser?.();

    add(window.supabase?.createClient ? 'ok' : 'bad', t('ספריית Supabase בדפדפן', 'Supabase library in the browser'),
      window.supabase?.createClient ? t('נטענה', 'Loaded') : t('לא נטענה. ייתכן חוסם פרסומות או חיבור חלש. נסה לרענן בלי חוסם.', 'Not loaded. An ad blocker or weak connection may be the cause. Reload without a blocker.'));
    add(c ? 'ok' : 'bad', t('חיבור לפרויקט Supabase', 'Connection to the Supabase project'),
      c ? t('מוגדר', 'Configured') : t('לא מוגדר. בדוק את config.js (כתובת ומפתח ציבורי).', 'Not configured. Check config.js (URL and public key).'));
    if (!c) { running = false; render(); return; }

    add(user ? 'ok' : 'warn', t('התחברות', 'Sign-in'), user ? t('מחובר כ-' + user.email, 'Signed in as ' + user.email) : t('לא מחובר. חלק מהבדיקות יידלגו. התחבר ובדוק שוב.', 'Not signed in. Some checks are skipped. Sign in and run again.'));

    let token = '';
    try { token = (await c.auth.getSession()).data?.session?.access_token || ''; } catch (_) {}

    if (user) {
      for (const table of TABLES) {
        try {
          // Plain GET with limit(1): HEAD requests can hide a 404 for a missing table and report a false OK.
          const { error } = await c.from(table).select('*').limit(1);
          if (!error) add('ok', t('טבלה: ', 'Table: ') + table, t('קיימת וניתנת לקריאה', 'Exists and readable'));
          else if (/does not exist|schema cache|42P01|PGRST205/i.test((error.code || '') + ' ' + (error.message || ''))) add('bad', t('טבלה: ', 'Table: ') + table, t('חסרה. הרץ את קבצי ה-SQL שבתיקיית supabase/migrations.', 'Missing. Run the SQL files in supabase/migrations.'));
          else add('bad', t('טבלה: ', 'Table: ') + table, (error.code ? error.code + ': ' : '') + (error.message || ''));
        } catch (e) { add('bad', t('טבלה: ', 'Table: ') + table, e.message || String(e)); }
      }
    } else add('warn', t('טבלאות מסד הנתונים', 'Database tables'), t('דלגתי: צריך להתחבר.', 'Skipped: sign in first.'));

    for (const [name, body, needsSignIn, okCodes] of FUNCTIONS) {
      try {
        const tokenFor = needsSignIn || name === 'business-agent' ? token : '';
        // Mobile networks sometimes drop one request; retry once before reporting the function as unreachable.
        const result = await callFunction(name, body, tokenFor).catch(e => e.name === 'AbortError' ? Promise.reject(e) : new Promise(r => setTimeout(r, 1500)).then(() => callFunction(name, body, tokenFor)));
        const [status, detail] = explainFunction(name, needsSignIn, okCodes, result, Boolean(user));
        add(status, t('פונקציית שרת: ', 'Server function: ') + name, detail);
      } catch (e) {
        add('bad', t('פונקציית שרת: ', 'Server function: ') + name, e.name === 'AbortError'
          ? t('לא ענתה תוך 20 שניות.', 'No answer within 20 seconds.')
          : t('לא ניתן להגיע אליה. סיבות אפשריות: לא נפרסה, או שהאתר נפתח מכתובת שאינה https://ai-business-platform.neorayz2020.workers.dev (חסימת CORS).', 'Could not reach it. Possible causes: not deployed, or the site was opened from a different address than https://ai-business-platform.neorayz2020.workers.dev (CORS).'));
      }
    }
    running = false; render();
  }

  async function testAi() {
    testReply = t('בודק…', 'Testing…'); render();
    try {
      const result = await callFunction('ai-assistant', { language: lang(), messages: [{ role: 'user', content: lang() === 'en' ? 'Say hello in one short sentence.' : 'כתוב שלום במשפט קצר אחד.' }], isAuthenticated: false }, '');
      if (result.status === 200 && result.data?.reply) testReply = t('✓ ה-AI ענה (מודל: ' + (result.data.model || '?') + '): ', '✓ The AI answered (model: ' + (result.data.model || '?') + '): ') + result.data.reply;
      else testReply = t('✗ ה-AI לא ענה. קוד: ', '✗ The AI did not answer. Code: ') + (result.data?.code || result.status) + ' — ' + (result.data?.error || '');
    } catch (e) { testReply = t('✗ שגיאה: ', '✗ Error: ') + (e.message || e); }
    render();
  }

  function report() {
    const mark = { ok: 'OK', warn: 'WARN', bad: 'FAIL' };
    return 'NovaBuild health check ' + new Date().toISOString() + '\n' + rows.map(r => '[' + mark[r.status] + '] ' + r.title + ' - ' + r.detail).join('\n') + (testReply ? '\n' + testReply : '');
  }
  async function copy() {
    try { await navigator.clipboard.writeText(report()); } catch (_) { window.prompt(t('העתק את הדוח:', 'Copy the report:'), report()); }
  }

  function render() {
    root.replaceChildren();
    root.append(el('p', { class: 'muted', text: t('בדיקה שרצה מהדפדפן שלך ומראה מה מחובר ומה חסר. היא לא משתמשת במכסת ה-AI ולא מציגה סודות.', 'Runs from your browser and shows what is connected and what is missing. It does not use AI quota and shows no secrets.') }));
    root.append(el('div', { class: 'gh-actions' },
      el('button', { class: 'primary', type: 'button', disabled: running, onclick: run, text: running ? t('בודק…', 'Checking…') : t('הרץ בדיקת מערכת', 'Run system check') }),
      rows.length ? el('button', { class: 'secondary', type: 'button', onclick: copy, text: t('העתק דוח', 'Copy report') }) : null,
      el('button', { class: 'secondary', type: 'button', onclick: testAi, text: t('בדוק שה-AI עונה', 'Test that the AI answers') })));
    if (rows.length) {
      const icon = { ok: '✓', warn: '!', bad: '✕' };
      root.append(el('ul', { class: 'sc-list' }, rows.map(r => el('li', { class: 'sc-row sc-' + r.status },
        el('span', { class: 'sc-icon', 'aria-hidden': 'true', text: icon[r.status] }),
        el('div', {}, el('strong', { text: r.title }), el('p', { text: r.detail }))))));
      const bad = rows.filter(r => r.status === 'bad').length, warn = rows.filter(r => r.status === 'warn').length;
      if (!running) root.append(el('p', { class: 'sc-summary', 'data-kind': bad ? 'error' : 'ok', text: bad ? t(bad + ' דברים דורשים תיקון. שלח לי את הדוח ואתקן.', bad + ' items need fixing. Send me the report.') : warn ? t('הכול מחובר, יש כמה הערות.', 'Everything is connected; a few notes.') : t('הכול מחובר ועובד.', 'Everything is connected and working.') }));
    }
    if (testReply) root.append(el('p', { class: 'gh-msg', text: testReply }));
  }

  window.addEventListener('novabuild:language', render);
  render();
  window.NovaBuildSystemCheck = { run };
})();
