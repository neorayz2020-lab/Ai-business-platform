/* NovaBuild AI: pop-up inside the app when a new lead arrives from one of the owner's published websites.
   Checks the owner's own `leads` rows (RLS: owner only) every minute while the app is open, and right away
   when the app comes back to the screen. Only leads newer than the last one already shown pop up.
   Lead text comes from anonymous visitors, so it is only ever set with textContent. */
(() => {
  const auth = () => window.NovaBuildAuth;
  const en = () => (document.documentElement.lang || '').startsWith('en');
  const t = (he, e) => en() ? e : he;
  const POLL_MS = 60000; // once a minute per open app: light enough for thousands of users on the database
  let timer = null, busy = false, queue = [], open = false;

  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };

  const style = document.createElement('style');
  style.textContent = `
.nb-lead-pop{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:20px;background:rgba(4,6,14,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:nbFade .25s ease both}
.nb-lead-card{width:min(420px,100%);background:linear-gradient(160deg,#151b2e,#0d1120);color:#eef1fa;border:1px solid rgba(201,164,92,.35);border-radius:22px;padding:26px 24px 22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.7);animation:nbPop .35s cubic-bezier(.2,.8,.2,1.2) both;font-family:inherit}
.nb-lead-badge{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:rgba(201,164,92,.16);color:#e3c58a;font-size:13px;font-weight:700}
.nb-lead-badge i{width:8px;height:8px;border-radius:50%;background:#3fd68b;box-shadow:0 0 0 0 rgba(63,214,139,.6);animation:nbPulse 1.6s infinite}
.nb-lead-card h3{margin:14px 0 4px;font-size:22px}.nb-lead-card .nb-src{margin:0 0 14px;color:#9aa3bd;font-size:13px}
.nb-lead-row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid rgba(255,255,255,.08);font-size:15px}.nb-lead-row span{color:#9aa3bd}.nb-lead-row b{unicode-bidi:plaintext;word-break:break-word;text-align:end}
.nb-lead-msg{margin:6px 0 0;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.05);color:#d7dcea;font-size:14px;line-height:1.6;white-space:pre-wrap;max-height:140px;overflow:auto}
.nb-lead-actions{display:grid;gap:10px;margin-top:18px}.nb-lead-actions a,.nb-lead-actions button{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:14px;font:inherit;font-weight:700;font-size:15px;text-decoration:none;cursor:pointer;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#eef1fa}
.nb-lead-actions .nb-wa{background:#1faa59;border-color:#1faa59;color:#fff}.nb-lead-actions .nb-main{background:linear-gradient(120deg,#c9a45c,#e3c58a);border-color:transparent;color:#151b2e}
@keyframes nbFade{from{opacity:0}}@keyframes nbPop{from{opacity:0;transform:translateY(24px) scale(.96)}}@keyframes nbPulse{70%{box-shadow:0 0 0 8px rgba(63,214,139,0)}100%{box-shadow:0 0 0 0 rgba(63,214,139,0)}}
@media (prefers-reduced-motion:reduce){.nb-lead-pop,.nb-lead-card,.nb-lead-badge i{animation:none}}`;
  document.head.append(style);

  // Settings (settings.js): popup on/off and sound on/off, both on by default.
  const pref = k => { try { return localStorage.getItem('nb-set-' + k) !== 'off'; } catch (_) { return true; } };
  // Notification sound: a short two-note chime made in the browser (no audio file to load).
  // Phones only allow sound after the user has touched the app once, so the audio is unlocked on the first tap.
  let ctx = null;
  const audio = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (_) {} return ctx; };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, audio, { once: true, passive: true }));
  function chime() {
    const a = audio(); if (!a) return;
    const now = a.currentTime;
    [[880, 0], [1318.5, 0.16], [1760, 0.32]].forEach(([freq, at]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(0.35, now + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.45);
      o.connect(g).connect(a.destination); o.start(now + at); o.stop(now + at + 0.5);
    });
  }
  window.NovaBuildLeadAlerts = { chime, test: () => { queue.push({ name: t('לקוח לדוגמה', 'Sample customer'), contact: '050-0000000', notes: t('זו בדיקה של ההתראה. ככה ייראה ליד אמיתי מהאתר.', 'This is a test. A real website lead will look like this.'), created_at: new Date().toISOString() }); show(); } };

  const seenKey = uid => 'nb-lead-seen-' + uid;
  const phoneDigits = contact => {
    const d = String(contact || '').replace(/[\s().-]/g, '').replace(/^\+/, '');
    if (!/^\d{9,15}$/.test(d)) return '';
    return d.replace(/^0(?=5\d{8}$)/, '972');
  };

  function show() {
    if (open || !queue.length) return;
    const lead = queue.shift();
    open = true;
    const close = () => { pop.remove(); open = false; document.removeEventListener('keydown', onKey); show(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    const message = String(lead.notes || '').replace(/\n*(מהאתר|מוואטסאפ Nova)[^\n]*$/, '').trim();
    const site = (/מהאתר (\/s\/[a-z0-9-]+)/.exec(lead.notes || '') || [])[1] || '';
    const wa = phoneDigits(lead.contact);
    const mail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(lead.contact || '') ? lead.contact : '';
    const name = String(lead.name || '').slice(0, 80);
    const reply = t('היי ' + name + ', קיבלנו את הפנייה שלך מהאתר. ', 'Hi ' + name + ', we got your message from our website. ');
    const pop = el('div', { class: 'nb-lead-pop', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ליד חדש', 'New lead'), onclick: e => { if (e.target === pop) close(); } },
      el('div', { class: 'nb-lead-card', dir: en() ? 'ltr' : 'rtl' },
        el('span', { class: 'nb-lead-badge' }, el('i'), lead.source === 'whatsapp' ? t('ליד חדש מוואטסאפ', 'New WhatsApp lead') : t('ליד חדש מהאתר', 'New lead from your website')),
        el('h3', { text: name }),
        el('p', { class: 'nb-src', text: (site ? site.replace(/^\/s\//, '') + ' · ' : '') + new Date(lead.created_at).toLocaleString(en() ? 'en-GB' : 'he-IL', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' }) }),
        el('div', { class: 'nb-lead-row' }, el('span', { text: t('פרטי קשר', 'Contact') }), el('b', { text: lead.contact || '—' })),
        message ? el('p', { class: 'nb-lead-msg', text: message }) : null,
        el('div', { class: 'nb-lead-actions' },
          wa ? el('a', { class: 'nb-wa', href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(reply), target: '_blank', rel: 'noopener', text: t('לענות בוואטסאפ', 'Reply on WhatsApp') }) : null,
          !wa && mail ? el('a', { class: 'nb-wa', href: 'mailto:' + mail, text: t('לענות במייל', 'Reply by email') }) : null,
          el('button', { class: 'nb-main', type: 'button', text: t('לכל הלידים', 'Open my leads'), onclick: () => { close(); document.querySelector('.nav-item[data-view="crm"]')?.click(); } }),
          el('button', { type: 'button', text: t('סגור', 'Close'), onclick: close }))));
    document.body.append(pop);
    document.addEventListener('keydown', onKey);
    pop.querySelector('.nb-main')?.focus();
    if (pref('sound')) chime();
    try { navigator.vibrate?.([120, 60, 120]); } catch (_) {}
    // Phone/desktop notification too, only if the owner already allowed notifications for the app.
    try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(t('ליד חדש מהאתר', 'New website lead'), { body: name + ' · ' + (lead.contact || ''), icon: 'icons/icon-192.png' }); } catch (_) {}
  }

  async function check() {
    if (busy || document.hidden) return;
    const a = auth(), c = a?.getClient?.(), user = a?.getCurrentUser?.();
    if (!c || !user) return;
    busy = true;
    try {
      const key = seenKey(user.id);
      let since = null; try { since = localStorage.getItem(key); } catch (_) {}
      if (!since) { // first time on this device: start from now, don't pop up old leads
        since = new Date().toISOString();
        try { localStorage.setItem(key, since); } catch (_) {}
        return;
      }
      const { data, error } = await c.from('leads').select('id,name,contact,notes,source,created_at')
        .in('source', ['website', 'whatsapp']).gt('created_at', since).order('created_at', { ascending: true }).limit(5);
      if (error || !data?.length) return;
      try { localStorage.setItem(key, data[data.length - 1].created_at); } catch (_) {}
      if (pref('popup')) { queue.push(...data); show(); }
      window.dispatchEvent(new CustomEvent('novabuild:new-leads', { detail: { count: data.length } }));
    } catch (_) { /* offline or signed out: try again next round */ }
    finally { busy = false; }
  }

  function start() { if (!timer) timer = setInterval(check, POLL_MS); setTimeout(check, 1500); }
  window.addEventListener('novabuild:auth-state', e => { if (e.detail?.signedIn) start(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  start();
})();
