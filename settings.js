/* NovaBuild AI: app settings (Account screen, under the language switch).
   - New-lead alerts: popup on/off, sound on/off, test sound, test popup, phone/desktop notifications.
   - Defaults for the websites the builder makes: WhatsApp number, Instagram, WhatsApp opening message
     (same storage keys as the builder fields in app.js, so changing one updates the other).
   - Shortcuts to business details and social connections.
   Everything here is saved on this device (localStorage). */
(() => {
  const host = document.getElementById('appSettings');
  if (!host) return;
  const en = () => (document.documentElement.lang || '').startsWith('en');
  const t = (he, e) => en() ? e : he;
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (_) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };

  const style = document.createElement('style');
  style.textContent = `
.nb-set{display:grid;gap:14px;margin-top:22px}
.nb-set-group{border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:18px;background:rgba(255,255,255,.02)}
.nb-set-group h4{margin:0 0 4px;font-size:16px}.nb-set-group>p{margin:0 0 12px;font-size:13px;color:var(--pro-muted,#9aa3bd)}
.nb-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid rgba(255,255,255,.06)}
.nb-row:first-of-type{border-top:0}.nb-row b{display:block;font-size:15px;font-weight:650}.nb-row small{color:var(--pro-muted,#9aa3bd);font-size:12px}
.nb-sw{direction:ltr;flex:none;display:flex;align-items:center;justify-content:flex-start;width:50px;height:30px;padding:3px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:#1a2030;cursor:pointer;transition:background .2s}
.nb-sw:after{content:"";width:22px;height:22px;border-radius:50%;background:#8a93a8}
.nb-sw[aria-checked=true]{justify-content:flex-end;background:linear-gradient(120deg,#c9a45c,#e3c58a);border-color:transparent}.nb-sw[aria-checked=true]:after{background:#fff}
.nb-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.nb-btns button{min-height:42px}
.nb-field{display:grid;gap:6px;margin-top:10px}.nb-field input{width:100%}
.nb-saved{font-size:12px;color:#3fd68b;min-height:16px}`;
  document.head.append(style);

  function sw(key, label, hint) {
    const on = get('nb-set-' + key, 'on') !== 'off';
    const b = el('button', { type: 'button', class: 'nb-sw', role: 'switch', 'aria-checked': String(on), 'aria-label': label,
      onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); put('nb-set-' + key, v ? 'on' : 'off'); } });
    return el('div', { class: 'nb-row' }, el('div', {}, el('b', { text: label }), hint ? el('small', { text: hint }) : null), b);
  }

  function field(id, label, placeholder, type) {
    const input = el('input', { type: type || 'text', maxlength: id === 'siteWaMessage' ? '160' : '120', dir: id === 'siteWaMessage' ? 'auto' : 'ltr', placeholder, value: get('nb-' + id, '') });
    const saved = el('span', { class: 'nb-saved', 'aria-live': 'polite' });
    input.addEventListener('change', () => {
      const v = input.value.trim(); put('nb-' + id, v);
      const builder = document.getElementById(id); if (builder) builder.value = v; // keep the website builder in sync
      saved.textContent = t('נשמר ✓', 'Saved ✓'); setTimeout(() => { saved.textContent = ''; }, 1800);
    });
    return el('label', { class: 'nb-field' }, el('span', { text: label }), input, saved);
  }

  function notifyRow() {
    const supported = 'Notification' in window;
    const state = supported ? Notification.permission : 'unsupported';
    const status = state === 'granted' ? t('פעיל ✓', 'On ✓') : state === 'denied' ? t('חסום בהגדרות הדפדפן', 'Blocked in browser settings') : !supported ? t('לא נתמך כאן', 'Not supported here') : '';
    const hint = t('באייפון: קודם "הוסף למסך הבית" מתפריט השיתוף, ואז להפעיל מכאן.', 'On iPhone: first "Add to Home Screen" from the Share menu, then turn it on here.');
    return el('div', { class: 'nb-row' }, el('div', {}, el('b', { text: t('התראות גם כשהאפליקציה ברקע', 'Notifications when the app is in the background') }), el('small', { text: status || hint })),
      state === 'default' ? el('button', { type: 'button', class: 'secondary', text: t('הפעל', 'Turn on'), onclick: async () => { try { await Notification.requestPermission(); } catch (_) {} render(); } }) : null);
  }

  const go = view => () => document.querySelector('.nav-item[data-view="' + view + '"]')?.click();

  // Account & security: who is signed in, plan, password reset email, sign out, delete account.
  function accountGroup() {
    const a = window.NovaBuildAuth, user = a?.getCurrentUser?.();
    if (!user) return el('section', { class: 'nb-set-group' }, el('h4', { text: t('🔒 חשבון ואבטחה', '🔒 Account & security') }),
      el('p', { text: t('התחבר כדי לנהל את החשבון.', 'Sign in to manage your account.') }));
    const plan = a.getPlan?.() || 'free';
    const msg = el('span', { class: 'nb-saved', 'aria-live': 'polite' });
    const reset = async () => {
      try { const { error } = await a.getClient().auth.resetPasswordForEmail(user.email, { redirectTo: location.origin }); if (error) throw error; msg.textContent = t('שלחנו לך מייל להחלפת סיסמה ✓', 'We sent you a password reset email ✓'); }
      catch (_) { msg.style.color = '#ff8a8a'; msg.textContent = t('לא הצלחתי לשלוח. נסה שוב בעוד דקה.', 'Could not send. Try again in a minute.'); }
    };
    return el('section', { class: 'nb-set-group' },
      el('h4', { text: t('🔒 חשבון ואבטחה', '🔒 Account & security') }),
      el('div', { class: 'nb-row' }, el('div', {}, el('b', { text: t('מחובר כ־', 'Signed in as') }), el('small', { dir: 'ltr', text: user.email || '' }))),
      el('div', { class: 'nb-row' }, el('div', {}, el('b', { text: t('החבילה שלך', 'Your plan') }), el('small', { text: plan === 'free' ? t('חינם', 'Free') : plan })),
        el('button', { type: 'button', class: 'secondary', text: t('חבילות', 'Plans'), onclick: go('pricing') })),
      el('div', { class: 'nb-btns' },
        el('button', { type: 'button', class: 'secondary', text: t('החלפת סיסמה', 'Change password'), onclick: reset }),
        el('button', { type: 'button', class: 'secondary', text: t('התנתקות', 'Sign out'), onclick: () => document.getElementById('signOutButton')?.click() }),
        el('button', { type: 'button', class: 'secondary', style: 'color:#ff8a8a', text: t('מחיקת חשבון', 'Delete account'), onclick: () => { const box = document.getElementById('deleteAccountBox'); if (box) { box.classList.remove('hidden'); box.open = true; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } })),
      msg);
  }

  let box = null;
  function render() {
    const next = el('div', { class: 'nb-set' },
      el('section', { class: 'nb-set-group' },
        el('h4', { text: t('🔔 התראות על לידים', '🔔 Lead alerts') }),
        el('p', { text: t('כשמישהו משאיר פרטים באחד האתרים שלך.', 'When someone leaves their details on one of your websites.') }),
        sw('popup', t('חלון קופץ באפליקציה', 'Pop-up inside the app')),
        sw('sound', t('צליל הודעה', 'Notification sound')),
        notifyRow(),
        el('div', { class: 'nb-btns' },
          el('button', { type: 'button', class: 'secondary', text: t('▶ השמע צליל', '▶ Play sound'), onclick: () => window.NovaBuildLeadAlerts?.chime() }),
          el('button', { type: 'button', class: 'secondary', text: t('הצג ליד לדוגמה', 'Show a sample lead'), onclick: () => window.NovaBuildLeadAlerts?.test() }))),
      el('section', { class: 'nb-set-group' },
        el('h4', { text: t('🌐 ברירת מחדל לאתרים שלך', '🌐 Defaults for your websites') }),
        el('p', { text: t('ייכנסו אוטומטית לכל אתר חדש שתבנה. אפשר לשנות גם בבונה האתרים.', 'Added automatically to every new website. You can also change them in the website builder.') }),
        field('siteWhatsapp', t('מספר וואטסאפ', 'WhatsApp number'), '050-1234567', 'tel'),
        field('siteInstagram', t('אינסטגרם', 'Instagram'), '@my_business'),
        field('siteWaMessage', t('הודעה שתיפתח בוואטסאפ', 'WhatsApp opening message'), t('היי, אני מתעניין ב…', "Hi, I'm interested in…"))),
      accountGroup(),
      el('section', { class: 'nb-set-group' },
        el('h4', { text: t('⚙️ קיצורי דרך', '⚙️ Shortcuts') }),
        el('div', { class: 'nb-btns' },
          el('button', { type: 'button', class: 'secondary', text: t('פרטי העסק', 'Business details'), onclick: go('profile') }),
          el('button', { type: 'button', class: 'secondary', text: t('חיבור רשתות חברתיות', 'Social connections'), onclick: go('connections') }),
          el('button', { type: 'button', class: 'secondary', text: t('האתרים שלי', 'My websites'), onclick: go('builder') }),
          el('button', { type: 'button', class: 'secondary', text: t('הלידים שלי', 'My leads'), onclick: go('crm') }))));
    if (box) box.replaceWith(next); else host.append(next);
    box = next;
  }
  render();
  ['novabuild:language', 'novabuild:auth-state', 'novabuild:subscription'].forEach(e => window.addEventListener(e, render));
})();
