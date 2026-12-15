/* NovaBuild AI: mandatory sign-in entry screen for visitors without an existing session.
   Uses the shared Supabase auth flow; no guest bypass. */
(() => {
  // A stored token is not proof that the session is valid: it can be expired or revoked.
  // Always let Supabase confirm the session and keep the sign-in gate available after sign-out.
  if (!document.getElementById('accountEmail')) return;

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const accountEmail = () => document.getElementById('accountEmail');
  const accountPassword = () => document.getElementById('accountPassword');
  const accountMessage = () => document.getElementById('accountMessage');

  const email = el('input', { id: 'gateEmail', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', inputmode: 'email', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  const pass = el('input', { id: 'gatePassword', type: 'password', autocomplete: 'current-password', placeholder: 'סיסמה (לפחות 8 תווים)', minlength: '8' });
  const biz = el('input', { id: 'gateBiz', type: 'text', autocomplete: 'organization', placeholder: 'שם העסק (לא חובה, לפתיחת חשבון)', maxlength: '80' });
  const msg = el('p', { class: 'gate-msg', role: 'status', 'aria-live': 'polite' });
  const say = (text, kind) => { msg.textContent = text; msg.dataset.kind = kind || 'info'; };

  const translate = text => {
    const s = String(text || '');
    if (/invalid login credentials/i.test(s)) return ['המייל או הסיסמה שגויים. אם עוד אין לך חשבון, לחץ "יצירת חשבון".', 'error'];
    if (/email not confirmed/i.test(s)) return ['צריך לאשר את המייל. חפש את המייל מאיתנו (גם בספאם) ולחץ על הקישור.', 'error'];
    if (/rate limit|too many/i.test(s)) return ['נשלחו יותר מדי בקשות. נסה שוב בעוד כשעה.', 'error'];
    if (/already registered|already been registered/i.test(s)) return ['כבר קיים חשבון עם המייל הזה. לחץ "התחברות".', 'error'];
    if (/Account request received/i.test(s)) return ['שלחנו לך מייל אישור. אשר אותו (בדוק גם בספאם) ואז התחבר.', 'info'];
    if (/invalid/i.test(s) && /email/i.test(s)) return ['כתובת המייל לא תקינה. בדוק שכתבת אותה נכון.', 'error'];
    if (/at least 8/i.test(s) || /password.*(short|least)/i.test(s)) return ['נא להזין מייל וסיסמה של 8 תווים לפחות.', 'error'];
    if (/reset|recover|password/i.test(s) && /sent|check/i.test(s)) return ['שלחנו קישור לאיפוס סיסמה למייל.', 'info'];
    return [s, /fail|error|invalid|denied/i.test(s) ? 'error' : 'info'];
  };

  const gate = el('div', { class: 'welcome-gate', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gateTitle' });
  let closeTimer = null;
  function openGate() {
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    if (!gate.hidden && !gate.classList.contains('closing')) return;
    gate.hidden = false;
    gate.classList.remove('closing');
    document.body.classList.add('gate-open');
  }
  function close(goTo) {
    if (gate.hidden || gate.classList.contains('closing')) return;
    gate.classList.add('closing');
    closeTimer = setTimeout(() => {
      closeTimer = null;
      gate.classList.remove('closing');
      // Re-check auth after the animation so a fast sign-out cannot leave the gate hidden.
      if (window.NovaBuildAuth?.getCurrentUser?.()) {
        gate.hidden = true;
        document.body.classList.remove('gate-open');
      } else {
        gate.hidden = false;
        document.body.classList.add('gate-open');
      }
    }, 280);
    document.body.classList.remove('gate-open');
    if (goTo) document.querySelector('.nav-item[data-view="' + goTo + '"]')?.click();
  }
  function submit(mode) {
    const e = email.value.trim(), p = pass.value;
    if (!e || p.length < 8) { say('נא להזין מייל וסיסמה של 8 תווים לפחות.', 'error'); return; }
    accountEmail().value = e; accountPassword().value = p;
    try { if (biz.value.trim()) localStorage.setItem('nb-biz-name', biz.value.trim().slice(0, 80)); } catch (_) {}
    say(mode === 'signup' ? 'יוצר חשבון…' : 'מתחבר…');
    document.getElementById(mode === 'signup' ? 'signUpButton' : 'signInButton').click();
  }
  // Forgot password: the email can carry a code ({{ .Token }} in the Supabase "Reset password" template) that the
  // owner types right here with a new password, or the usual link (redirectTo) that opens the app in recovery mode.
  // Both work, so the flow keeps working before and after the email template is changed.
  const code = el('input', { id: 'gateCode', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: 'הקוד מהמייל', maxlength: '10', dir: 'ltr' });
  const newPass = el('input', { id: 'gateNewPassword', type: 'password', autocomplete: 'new-password', placeholder: 'סיסמה חדשה (לפחות 8 תווים)', minlength: '8' });
  const resetBox = el('div', { class: 'gate-reset', hidden: true },
    el('label', { for: 'gateCode', text: 'קוד אימות' }), code,
    el('label', { for: 'gateNewPassword', text: 'סיסמה חדשה' }), newPass,
    el('button', { class: 'primary', type: 'button', onclick: () => resetWithCode(), text: 'שמירת הסיסמה החדשה' }));
  const forgotButton = el('button', { class: 'gate-link', type: 'button', onclick: forgot, text: 'שכחתי סיסמה' });
  async function forgot() {
    if (forgotButton.disabled) return;
    const e = email.value.trim();
    if (!e || email.validity.typeMismatch) { say('הזן כתובת מייל תקינה כדי לאפס את הסיסמה.', 'error'); email.focus(); return; }
    const c = window.NovaBuildAuth?.getClient?.();
    if (!c) { say('שירות החשבונות עוד נטען. נסה שוב בעוד רגע.', 'error'); return; }
    forgotButton.disabled = true;
    say('שולח קוד למייל…');
    try {
      const { error } = await c.auth.resetPasswordForEmail(e, { redirectTo: window.location.origin });
      if (error) {
        say(/rate limit|too many/i.test(error.message || '')
          ? 'נשלחו יותר מדי בקשות. נסה שוב מאוחר יותר.'
          : 'לא הצלחנו לשלוח קוד. נסה שוב בעוד דקה.', 'error');
        return;
      }
      resetBox.hidden = false; code.focus();
      say('שלחנו מייל ל-' + e + '. אם יש בו קוד, הקלד אותו כאן ובחר סיסמה חדשה; אם יש בו קישור, לחץ עליו ותבחר סיסמה חדשה באפליקציה (בדוק גם בספאם).');
    } catch (_) {
      say('לא הצלחנו לשלוח קוד. בדוק את החיבור לאינטרנט ונסה שוב.', 'error');
    } finally {
      forgotButton.disabled = false;
    }
  }
  async function resetWithCode() {
    const e = email.value.trim(), token = code.value.replace(/\s/g, ''), p = newPass.value;
    if (!e || !/^\d{6,10}$/.test(token)) { say('הקלד את הקוד מהמייל (ספרות בלבד).', 'error'); return; }
    if (p.length < 8) { say('הסיסמה החדשה צריכה לפחות 8 תווים.', 'error'); return; }
    const c = window.NovaBuildAuth?.getClient?.();
    say('בודק את הקוד…');
    const v = await c.auth.verifyOtp({ email: e, token, type: 'recovery' });
    if (v.error) { say('הקוד שגוי או שפג תוקפו. לחץ שוב "שכחתי סיסמה" לקבלת קוד חדש.', 'error'); return; }
    const u = await c.auth.updateUser({ password: p });
    if (u.error) { say(u.error.message || 'לא הצלחנו לשמור את הסיסמה.', 'error'); return; }
    code.value = ''; newPass.value = ''; resetBox.hidden = true;
    say('הסיסמה עודכנה ואתה מחובר.');
  }

  // Sample output only: the switch is local and never calls AI, auth, or publishing.
  const examples = [
    { key: 'site', label: 'אתר', name: 'FORMA', line: 'חללים עם אופי.', type: 'אתר לסטודיו לעיצוב' },
    { key: 'shop', label: 'חנות', name: 'STILL', line: 'יפה גם ביום רגיל.', type: 'חנות למוצרי בית' },
    { key: 'creative', label: 'קמפיין', name: 'MOTION', line: 'זזים קדימה.', type: 'קמפיין לסטודיו כושר' }
  ];
  const panels = new Map(), toggles = new Map();
  function showExample(key) {
    for (const [id, button] of toggles) button.setAttribute('aria-pressed', String(id === key));
    for (const [id, panel] of panels) panel.hidden = id !== key;
  }
  const stage = el('section', { class: 'nb-orbit-stage', 'aria-label': 'דוגמאות לתוצרים' },
    el('div', { class: 'nb-orbit-caption' }, el('span', { text: 'מילה אחת, הרבה אפשרויות' }), el('small', { text: 'להמחשה בלבד' })),
    el('div', { class: 'nb-orbit-toggle', role: 'group', 'aria-label': 'בחירת דוגמה' },
      examples.map(({ key, label }) => {
        const button = el('button', { type: 'button', 'aria-controls': 'orbit-' + key, 'aria-pressed': key === 'site' ? 'true' : 'false', onclick: () => showExample(key), text: label });
        toggles.set(key, button);
        return button;
      })),
    examples.map(({ key, name, line, type }) => {
      const panel = el('div', { class: 'nb-orbit-sample nb-orbit-' + key, id: 'orbit-' + key, hidden: key !== 'site' },
        el('div', { class: 'nb-orbit-figure', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
        el('div', { class: 'nb-orbit-sample-copy' },
          el('small', { dir: 'ltr', translate: 'no', text: name }),
          el('strong', { text: line }),
          el('span', { text: type })));
      panels.set(key, panel);
      return panel;
    }));

  gate.append(el('div', { class: 'gate-card nb-orbit-gate' },
    el('div', { class: 'nb-orbit-intro' },
      el('div', { class: 'gate-brand' }, el('span', { class: 'gate-mark brand-logo' }, el('img', { src: '/icons/mark.svg', alt: '', width: '28', height: '28' })), el('span', { lang: 'en', dir: 'ltr', translate: 'no', text: 'NovaBuild AI' })),
      el('p', { class: 'gate-eyebrow', text: 'סטודיו AI לעסקים' }),
      el('h1', { id: 'gateTitle' }, el('span', { text: 'תתחיל ברעיון.' }), el('em', { text: 'תצא עם עסק.' })),
      el('p', { class: 'gate-sub', text: 'אתר, חנות ותוכן שיווקי. מתארים מה צריך, רואים מה נבנה, ומחליטים מה לפרסם.' })),
    el('form', { id: 'gateAuthForm', class: 'gate-form', onsubmit: ev => { ev.preventDefault(); submit('signin'); } },
      el('label', { for: 'gateEmail', text: 'כתובת מייל' }), email,
      el('label', { for: 'gatePassword', text: 'סיסמה' }), pass,
      el('label', { for: 'gateBiz', text: 'שם העסק' }), biz,
      el('div', { class: 'gate-actions' },
        el('button', { class: 'primary', type: 'submit', text: 'התחברות' }),
        el('button', { class: 'secondary', type: 'button', onclick: () => submit('signup'), text: 'יצירת חשבון' })),
      forgotButton, resetBox, msg,
      el('p', { class: 'gate-legal' }, 'ביצירת חשבון אתה מסכים ל', el('a', { href: '/terms.html', target: '_blank', rel: 'noopener', text: 'תנאי השימוש' }), ' ול', el('a', { href: '/privacy.html', target: '_blank', rel: 'noopener', text: 'מדיניות הפרטיות' }), '. ', el('a', { href: '/data-deletion.html', target: '_blank', rel: 'noopener', text: 'מחיקת נתונים' }), ' · ', el('a', { href: '/accessibility.html', target: '_blank', rel: 'noopener', text: 'הצהרת נגישות' })),
      // Small language switch so a visitor can sign in in English; the full setting lives in Account → App settings.
      el('div', { class: 'gate-lang' },
        el('button', { type: 'button', class: 'gate-lang-btn', 'data-set-lang': 'he', lang: 'he', translate: 'no', text: 'עברית' }),
        el('span', { 'aria-hidden': 'true', text: '·' }),
        el('button', { type: 'button', class: 'gate-lang-btn', 'data-set-lang': 'en', lang: 'en', translate: 'no', text: 'English' }))),
    stage,
  ));
  // A signed-in owner who reopens the app must not see the sign-in screen while the saved session is being checked:
  // if a session is stored on this device, start hidden and show the gate only if Supabase says it is not valid.
  const hasStoredSession = (() => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch (_) { return false; } })();
  document.body.append(gate);
  if (hasStoredSession) gate.hidden = true; else document.body.classList.add('gate-open');
  // Start at the top (logo + headline). Only desktop gets the cursor in the email field; on a phone it would scroll the page down.
  if (!window.matchMedia?.('(pointer: coarse)').matches) setTimeout(() => email.focus({ preventScroll: true }), 100);

  // Mirror results from the shared sign-in code and close once signed in.
  const mo = new MutationObserver(() => { const [t, k] = translate(accountMessage()?.textContent); if (t && !/^Checking backend/i.test(t)) say(t, k); });
  accountMessage() && mo.observe(accountMessage(), { childList: true, characterData: true, subtree: true });
  // Keep monitoring for both directions: valid sign-in hides the gate; sign-out brings it back.
  window.addEventListener('novabuild:auth-state', event => {
    if (event.detail?.signedIn) close('overview');
    else if (!hasStoredSession || window.NovaBuildAuth?.isSessionChecked?.()) openGate();
  });
  const poll = setInterval(() => {
    if (!document.body.contains(gate)) { clearInterval(poll); mo.disconnect(); return; }
    if (window.NovaBuildAuth?.getCurrentUser?.()) close('overview');
    else if (!hasStoredSession || window.NovaBuildAuth?.isSessionChecked?.()) openGate();
  }, 400);
})();
