/* NovaBuild AI: the Settings screen (הגדרות), laid out like the settings of a phone app.
   Opens from the gear in the top bar, the "הגדרות" row in the side menu, or the search.
   Groups: account card · general (language) · lead alerts · defaults for your websites ·
   account & security · business & connections · help & privacy · about.
   Alerts and website defaults are saved on this device (localStorage); the website defaults use the
   same keys as the builder fields in app.js, so changing one updates the other. */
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
  const langSwitch = host.querySelector('.lang-switch'); // kept as is: i18n.js handles its clicks
  const version = (document.querySelector('script[src*="settings.js"]')?.getAttribute('src') || '').split('v=')[1] || '—';

  const style = document.createElement('style');
  style.textContent = `
html body #appSettings,html body #appSettings.panel{padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;backdrop-filter:none!important}
html body #appSettings::before,html body #appSettings::after{display:none!important}
.st{display:grid;gap:22px;max-width:720px}
.st-card{display:flex;align-items:center;gap:14px;padding:18px;border-radius:18px;border:1px solid rgba(212,175,106,.28);background:linear-gradient(140deg,rgba(212,175,106,.12),rgba(255,255,255,.02))}
.st-avatar{display:grid;place-items:center;flex:none;width:54px;height:54px;border-radius:50%;background:linear-gradient(140deg,#c9a45c,#e3c58a);color:#14110a;font-size:22px;font-weight:800}
.st-card div{flex:1;min-width:0}.st-card b{display:block;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.st-card small{color:var(--pro-muted,#9aa3bd);font-size:13px}
.st-badge{display:inline-block;margin-inline-start:6px;padding:2px 8px;border-radius:999px;background:rgba(212,175,106,.18);color:#e3c58a;font-size:11px;font-weight:700}
html body .st-g h4{margin:0 6px 8px!important;font-size:12px!important;font-weight:800;letter-spacing:.1em;color:#d4af6a!important}
.st-g>p{margin:-2px 6px 10px;font-size:13px;color:var(--pro-muted,#9aa3bd)}
.st-list{border:1px solid rgba(255,255,255,.08);border-radius:16px;background:rgba(255,255,255,.025);overflow:hidden}
.st-row{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:10px 14px;border:0;border-top:1px solid rgba(255,255,255,.06);background:transparent;color:inherit;font:inherit;text-align:start}
.st-list>.st-row:first-child{border-top:0}
button.st-row{cursor:pointer}button.st-row:hover{background:rgba(212,175,106,.07)}
.st-ic{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.06);font-size:17px}
.st-tx{flex:1;min-width:0}.st-tx b{display:block;font-size:15px;font-weight:650}.st-tx small{display:block;margin-top:2px;color:var(--pro-muted,#9aa3bd);font-size:12.5px;line-height:1.4}
.st-val{color:var(--pro-muted,#9aa3bd);font-size:13px;white-space:nowrap}
.st-chev{flex:none;color:#6f7890;font-size:18px;line-height:1}html[dir=rtl] .st-chev{transform:scaleX(-1)}
.st-row.danger b{color:#ff8a8a}
.st-sw{direction:ltr;flex:none;display:flex;align-items:center;justify-content:flex-start;width:50px;height:30px;padding:3px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:#1a2030;cursor:pointer;transition:background .2s}
.st-sw:after{content:"";width:22px;height:22px;border-radius:50%;background:#8a93a8}
.st-sw[aria-checked=true]{justify-content:flex-end;background:linear-gradient(120deg,#c9a45c,#e3c58a);border-color:transparent}.st-sw[aria-checked=true]:after{background:#fff}
.st-row .lang-switch{margin:0!important;flex:none;width:auto!important;min-width:0!important;max-width:max-content!important;grid-template-columns:none!important;display:inline-flex!important;gap:4px}.st-row .lang-option{min-width:0!important;width:auto!important;padding:8px 12px!important;min-height:38px}
.st-btns{display:flex;flex-wrap:wrap;gap:8px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.06)}.st-btns button{min-height:40px}
.st-field{display:grid;gap:6px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.06);margin:0!important}.st-list>.st-field:first-child{border-top:0}
.st-field span{font-size:13px;font-weight:600;color:#c4cce0}.st-field input{width:100%}
.st-msg{display:block;min-height:16px;padding:0 6px;margin-top:6px;font-size:12.5px;color:#3fd68b}
.st-pass-form{display:grid;gap:8px;padding:10px 14px 14px;border-top:1px solid rgba(255,255,255,.06)}.st-pass-form[hidden]{display:none}.st-pass-form input{width:100%;min-height:44px}
@media (max-width:700px){.st{gap:18px}.st-row{min-height:56px}}`;
  document.head.append(style);

  const go = view => () => window.showView?.(view);
  const chev = () => el('span', { class: 'st-chev', 'aria-hidden': 'true', text: '›' });
  // One row: icon, title, optional subtitle, and a control (switch / value / chevron) on the side.
  function row(icon, title, sub, side, onclick, extraClass) {
    const kids = [el('span', { class: 'st-ic', 'aria-hidden': 'true', text: icon }), el('span', { class: 'st-tx' }, el('b', { text: title }), sub ? el('small', { text: sub }) : null), side];
    return onclick ? el('button', { type: 'button', class: 'st-row' + (extraClass ? ' ' + extraClass : ''), onclick }, ...kids)
      : el('div', { class: 'st-row' + (extraClass ? ' ' + extraClass : '') }, ...kids);
  }
  const groupBox = (title, note, ...rows) => el('section', { class: 'st-g' }, el('h4', { text: title }), note ? el('p', { text: note }) : null, el('div', { class: 'st-list' }, ...rows));

  function sw(key, icon, label, hint) {
    const on = get('nb-set-' + key, 'on') !== 'off';
    const b = el('button', { type: 'button', class: 'st-sw', role: 'switch', 'aria-checked': String(on), 'aria-label': label,
      onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); put('nb-set-' + key, v ? 'on' : 'off'); } });
    return row(icon, label, hint, b);
  }

  function field(id, label, placeholder, type) {
    const input = el('input', { type: type || 'text', maxlength: id === 'siteWaMessage' ? '160' : '120', dir: id === 'siteWaMessage' ? 'auto' : 'ltr', placeholder, value: get('nb-' + id, '') });
    const saved = el('span', { class: 'st-msg', 'aria-live': 'polite' });
    input.addEventListener('change', () => {
      const v = input.value.trim(); put('nb-' + id, v);
      const builder = document.getElementById(id); if (builder) builder.value = v; // keep the website builder in sync
      saved.textContent = t('נשמר ✓', 'Saved ✓'); setTimeout(() => { saved.textContent = ''; }, 1800);
    });
    return el('label', { class: 'st-field' }, el('span', { text: label }), input, saved);
  }

  function notifyRow() {
    const supported = 'Notification' in window;
    const state = supported ? Notification.permission : 'unsupported';
    const status = state === 'granted' ? t('פעיל ✓', 'On ✓') : state === 'denied' ? t('חסום בהגדרות הדפדפן', 'Blocked in browser settings') : !supported ? t('באייפון: קודם "הוסף למסך הבית" מתפריט השיתוף', 'On iPhone: first "Add to Home Screen" from the Share menu') : t('קבל התראה גם כשהאפליקציה סגורה', 'Get alerts even when the app is closed');
    return row('📲', t('התראות לטלפון / למחשב', 'Phone / desktop notifications'), status,
      state === 'default' ? el('button', { type: 'button', class: 'secondary', text: t('הפעל', 'Turn on'), onclick: async () => { try { await Notification.requestPermission(); } catch (_) {} render(); } }) : null);
  }

  function openDelete() {
    window.showView?.('account');
    setTimeout(() => { const box = document.getElementById('deleteAccountBox'); if (box) { box.classList.remove('hidden'); box.open = true; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 400);
  }

  function accountCard(user, plan) {
    const name = user?.email || '';
    return el('div', { class: 'st-card' },
      el('span', { class: 'st-avatar', 'aria-hidden': 'true', text: user ? (name[0] || '•').toUpperCase() : '?' }),
      el('div', {}, el('b', { dir: user ? 'ltr' : null, text: user ? name : t('לא מחובר', 'Not signed in') }),
        el('small', {}, user ? t('החבילה שלך:', 'Your plan:') : t('התחבר כדי לשמור את העבודה שלך', 'Sign in to save your work'),
          user ? el('span', { class: 'st-badge', text: plan === 'free' ? t('חינם', 'Free') : plan }) : null)),
      el('button', { type: 'button', class: user ? 'secondary' : 'primary', text: user ? t('העסק שלי', 'My business') : t('התחברות', 'Sign in'), onclick: go('account') }));
  }

  function securityGroup(a, user, plan) {
    if (!user) return null;
    const msg = el('span', { class: 'st-msg', 'aria-live': 'polite' });
    // Change the password right here (signed in = no email needed): new password twice, then save.
    const p1 = el('input', { type: 'password', autocomplete: 'new-password', minlength: '8', placeholder: t('סיסמה חדשה (לפחות 8 תווים)', 'New password (8+ characters)') });
    const p2 = el('input', { type: 'password', autocomplete: 'new-password', minlength: '8', placeholder: t('שוב את הסיסמה החדשה', 'New password again') });
    const save = el('button', { type: 'button', class: 'primary', text: t('שמירת הסיסמה', 'Save password'), onclick: async () => {
      msg.style.color = '#ff8a8a';
      if (p1.value.length < 8) { msg.textContent = t('הסיסמה צריכה לפחות 8 תווים.', 'At least 8 characters.'); return; }
      if (p1.value !== p2.value) { msg.textContent = t('שתי הסיסמאות לא זהות.', 'The passwords do not match.'); return; }
      save.disabled = true; msg.style.color = ''; msg.textContent = t('שומר…', 'Saving…');
      try {
        const { error } = await a.getClient().auth.updateUser({ password: p1.value });
        if (error) throw error;
        p1.value = ''; p2.value = ''; form.hidden = true;
        msg.textContent = t('הסיסמה הוחלפה ✓', 'Password changed ✓');
      } catch (e) { msg.style.color = '#ff8a8a'; msg.textContent = (e && e.message) || t('לא הצלחתי להחליף. נסה שוב.', 'Could not change it. Try again.'); }
      finally { save.disabled = false; }
    } });
    const form = el('div', { class: 'st-pass-form' }, p1, p2, save);
    form.hidden = true;
    const reset = () => { form.hidden = !form.hidden; msg.textContent = ''; if (!form.hidden) setTimeout(() => p1.focus(), 50); };
    const box = groupBox(t('חשבון ואבטחה', 'ACCOUNT & SECURITY'), null,
      row('💳', t('חבילות ומנוי', 'Plans & billing'), null, el('span', { class: 'st-val' }, plan === 'free' ? t('חינם', 'Free') : plan, ' ', chev()), go('pricing')),
      row('🔑', t('החלפת סיסמה', 'Change password'), t('כאן באפליקציה, בלי מייל', 'Right here, no email'), chev(), reset), form,
      row('🚪', t('התנתקות', 'Sign out'), null, chev(), () => document.getElementById('signOutButton')?.click()),
      row('🗑️', t('מחיקת חשבון', 'Delete account'), t('סופי, מוחק את כל המידע', 'Permanent, deletes all your data'), chev(), openDelete, 'danger'));
    box.append(msg);
    return box;
  }

  const link = (icon, title, href) => row(icon, title, null, el('span', { class: 'st-chev', 'aria-hidden': 'true', text: '↗' }), () => window.open(href, '_blank', 'noopener'));

  let box = null;
  function render() {
    const a = window.NovaBuildAuth, user = a?.getCurrentUser?.() || null, plan = a?.getPlan?.() || 'free';
    const langRow = row('🌐', t('שפה', 'Language'), t('נשמר במכשיר הזה', 'Saved on this device'), langSwitch);
    const next = el('div', { class: 'st' },
      accountCard(user, plan),
      groupBox(t('כללי', 'GENERAL'), null, langRow),
      el('section', { class: 'st-g' },
        el('h4', { text: t('התראות על לידים', 'LEAD ALERTS') }),
        el('p', { text: t('כשמישהו משאיר פרטים באחד האתרים שלך.', 'When someone leaves their details on one of your websites.') }),
        el('div', { class: 'st-list' },
          sw('popup', '💬', t('חלון קופץ באפליקציה', 'Pop-up inside the app')),
          sw('sound', '🔔', t('צליל הודעה', 'Notification sound')),
          notifyRow(),
          el('div', { class: 'st-btns' },
            el('button', { type: 'button', class: 'secondary', text: t('▶ השמע צליל', '▶ Play sound'), onclick: () => window.NovaBuildLeadAlerts?.chime() }),
            el('button', { type: 'button', class: 'secondary', text: t('הצג ליד לדוגמה', 'Show a sample lead'), onclick: () => window.NovaBuildLeadAlerts?.test() })))),
      groupBox(t('ברירת מחדל לאתרים שלך', 'DEFAULTS FOR YOUR WEBSITES'), t('ייכנסו אוטומטית לכל אתר חדש שתבנה. אפשר לשנות גם בבונה האתרים.', 'Added automatically to every new website. You can also change them in the website builder.'),
        field('siteWhatsapp', t('מספר וואטסאפ', 'WhatsApp number'), '050-1234567', 'tel'),
        field('siteInstagram', t('אינסטגרם', 'Instagram'), '@my_business'),
        field('siteWaMessage', t('הודעה שתיפתח בוואטסאפ', 'WhatsApp opening message'), t('היי, אני מתעניין ב…', "Hi, I'm interested in…"))),
      securityGroup(a, user, plan),
      groupBox(t('העסק והחיבורים', 'BUSINESS & CONNECTIONS'), null,
        row('🏷️', t('פרטי העסק', 'Business details'), t('כל הבוטים משתמשים בהם', 'Every bot uses them'), chev(), go('profile')),
        row('🔗', t('חיבור רשתות חברתיות', 'Social connections'), null, chev(), go('connections')),
        row('🌐', t('האתרים שלי', 'My websites'), null, chev(), go('builder')),
        row('👥', t('הלידים שלי', 'My leads'), null, chev(), go('crm'))),
      groupBox(t('עזרה ופרטיות', 'HELP & PRIVACY'), null,
        row('🤖', t('צוות הבוטים', 'Bots team'), t('חיפוש בוט או פעולה', 'Search a bot or an action'), chev(), () => window.NovaBuildBotsSearch?.open()),
        row('❓', t('עזרה — בוט מדריך', 'Help — guide bot'), null, chev(), () => document.getElementById('nb-help-launcher')?.click()),
        link('🔒', t('מדיניות פרטיות', 'Privacy policy'), '/privacy.html'),
        link('📄', t('תנאי שימוש', 'Terms of use'), '/terms.html'),
        link('♿', t('הצהרת נגישות', 'Accessibility statement'), '/accessibility.html'),
        link('🧹', t('מחיקת נתונים', 'Data deletion'), '/data-deletion.html')),
      groupBox(t('אודות', 'ABOUT'), null,
        row('✨', 'NovaBuild AI', t('גרסה ', 'Version ') + version, null),
        row('🔄', t('רענן לגרסה האחרונה', 'Reload the latest version'), t('אם משהו לא מתעדכן בטלפון', "If something doesn't update on your phone"), chev(), () => location.reload())));
    if (box) box.replaceWith(next); else host.append(next);
    box = next;
  }
  render();
  ['novabuild:language', 'novabuild:auth-state', 'novabuild:subscription'].forEach(e => window.addEventListener(e, render));
})();
