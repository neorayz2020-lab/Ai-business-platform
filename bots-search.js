/* NovaBuild AI: the bots team in a search bar (replaces the long list in the side menu).
   - A search bar in the top bar ("חפש בוט או פעולה…"), always visible on phone and desktop.
   - Tapping it opens a search window: the whole bots team is shown right away, and typing filters
     bots, screens and everyday tasks in Hebrew and English (name, role and keywords).
   - Enter opens the best match, arrows move, Esc closes; "/" or Ctrl/⌘+K opens it from anywhere (desktop).
   - The side menu keeps one short "צוות הבוטים" row that opens the same search. */
(() => {
  const topbar = document.querySelector('.topbar');
  if (!topbar) return;
  const en = () => (document.documentElement.lang || '').startsWith('en');
  const t = (he, e) => en() ? e : he;

  const ICON = {
    site: 'M3 5h18v14H3zM3 9h18M7 7h.01',
    ads: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    guide: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
    leads: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0',
    design: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z',
    shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z',
    boss: 'M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.5 6.5 19.5l1-6.3L3 8.9 9 8z',
    chat: 'M4 5h16v11H8l-4 4z',
    promote: 'M4 13h3l8 5V6L7 11H4zM18 9a4 4 0 0 1 0 6',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
    bot: 'M12 3v3M5 9h14v10H5zM9 14h.01M15 14h.01M2 13v3M22 13v3',
    close: 'M6 6l12 12M18 6L6 18'
  };
  // [he name, en name, he role, en role, open, icon, keywords, active]
  const BOTS = [
    ['בוט בניית אתרים', 'Website bot', 'בונה אתר יוקרתי מכמה מילים', 'Builds a premium site from a few words', 'builder', 'site', 'אתר דף נחיתה עיצוב חנות website landing page store', true],
    ['בוט החנות', 'Store bot', 'בונה חנות, מוצרים ותמונות מתיאור', 'Builds your store, products and photos from a description', 'store', 'site', 'חנות אונליין מוצרים קטלוג איקומרס תכשיטים מכירה store shop products ecommerce catalog', true],
    ['בוט קידום ומימון', 'Promotion bot', 'מפרסם ברשתות ומנהל תקציב', 'Runs ads across networks within your budget', 'promote', 'promote', 'פרסום קמפיין מודעות תקציב פייסבוק אינסטגרם טיקטוק ads campaign budget facebook', true],
    ['בוט אסטרטגיית פרסום', 'Ad strategy bot', 'חוקר איפה כדאי לך לפרסם', 'Finds where your ads will work best', 'adstrategy', 'ads', 'מחקר אסטרטגיה רשתות גוגל research strategy google', true],
    ['בוט לידים', 'Leads bot', 'מנתח פנייה ומנסח תשובה', 'Reads an inquiry and drafts the reply', 'leadbot', 'leads', 'לקוח פנייה תשובה וואטסאפ lead reply whatsapp customer', true],
    ['בוט עיצוב ותוכן', 'Design & content bot', 'פוסטים, לוגו ותמונות', 'Posts, logos and images', 'creative', 'design', 'לוגו פוסט תמונה סטודיו תוכן logo post image content', true],
    ['בוט גוגל ו-SEO', 'Google & SEO bot', 'מקדם את האתר בגוגל', 'Helps your site rank on Google', 'seo', 'search', 'גוגל קידום אורגני חיפוש google seo search ranking', true],
    ['בוט מדריך', 'Guide bot', 'מסביר מה לעשות עכשיו, צעד אחרי צעד', 'Tells you what to do next, step by step', 'guide', 'guide', 'עזרה שאלה הסבר מדריך help question guide how', true],
    ['בוט אבטחה', 'Security bot', 'בודק סיכונים ומציע תיקון', 'Checks risks and suggests fixes', 'security', 'shield', 'אבטחה סיסמה פריצה security password risk', true],
    ['מנהל ה-AI', 'AI manager', 'מחלק משימות לכל הצוות', 'Splits a goal into tasks for the team', 'agents', 'boss', 'מנהל יעד משימות צוות manager goal tasks team', true],
    ['בוט WhatsApp ורשתות', 'WhatsApp & social bot', 'עונה ללקוחות ומפרסם — אחרי חיבור', 'Answers customers and posts — after connecting', 'connections', 'chat', 'וואטסאפ פייסבוק אינסטגרם חיבור whatsapp facebook instagram connect', false]
  ];
  // Screens and everyday tasks, so the search also works as "go to…"
  const PLACES = [
    ['דף הבית', 'Home', 'overview', 'סיכום גרף מכירות home dashboard sales chart'],
    ['לקוחות ולידים', 'Customers & leads', 'crm', 'לידים לקוחות ייצוא אקסל leads customers export excel'],
    ['הגדרות', 'Settings', 'settings', 'הגדרות התראות צליל סיסמה התנתקות שפה אנגלית עברית חשבון פרטיות settings notifications sound password sign out language english account privacy'],
    ['העסק שלי', 'My business', 'account', 'חשבון התחברות account sign in'],
    ['פרטי העסק', 'Business details', 'profile', 'פרופיל כתובת טלפון לוגו profile address phone'],
    ['חיבור רשתות', 'Social connections', 'connections', 'פייסבוק אינסטגרם וואטסאפ חיבור facebook instagram whatsapp connect'],
    ['חבילות ומנוי', 'Plans', 'pricing', 'מחיר תשלום מנוי pro price payment plan']
  ];

  const svg = (d, s) => '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const go = view => {
    close();
    if (view === 'guide') document.getElementById('nb-help-launcher')?.click();
    else if (typeof window.showView === 'function') window.showView(view);
    else document.querySelector('.nav-item[data-view="' + view + '"]')?.click();
  };

  const style = document.createElement('style');
  style.textContent = `
.bs-trigger{display:flex;align-items:center;gap:10px;flex:0 1 380px;min-width:0;height:42px;margin-inline:14px auto;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#11151d;color:#7e879d;font:inherit;font-size:14px;cursor:pointer;text-align:start;transition:border-color .2s,background .2s}
.bs-trigger:hover{border-color:rgba(212,175,106,.5);background:#141923}
.bs-trigger>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-trigger svg{flex:none;color:#d4af6a}
.bs-trigger kbd,.bs-head kbd{padding:1px 6px;border-radius:5px;border:1px solid rgba(255,255,255,.12);color:#6f7890;font-size:11px;font-family:inherit}
.topbar .top-actions{margin-inline-start:0!important}
.bs-gear{display:grid;place-items:center;flex:none;width:40px;height:40px;padding:0!important;border-radius:11px!important}
.bs-nav{color:#e3c58a!important}
.bs-overlay{position:fixed;inset:0;z-index:1000;display:flex;justify-content:center;align-items:flex-start;padding:9vh 16px 16px;background:rgba(5,7,12,.7);backdrop-filter:blur(6px);animation:bsFade .15s ease}
.bs-overlay[hidden]{display:none}
@keyframes bsFade{from{opacity:0}to{opacity:1}}
.bs-panel{width:min(640px,100%);max-height:78vh;display:flex;flex-direction:column;border-radius:18px;border:1px solid rgba(212,175,106,.25);background:#0e1218;box-shadow:0 30px 80px rgba(0,0,0,.6);overflow:hidden}
.bs-head{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.07)}
.bs-head>svg{flex:none;color:#d4af6a}
html body .bs-head input{flex:1;min-width:0;height:40px;padding:0 4px!important;border:0!important;box-shadow:none!important;background:transparent!important;color:#eef1fa;font:inherit;font-size:16px;outline:none}
.bs-head input::-webkit-search-cancel-button{display:none}.bs-head input:focus-visible{outline:none!important}.bs-short{display:none}
.bs-x{display:grid;place-items:center;flex:none;width:36px;height:36px;border:0;border-radius:10px;background:rgba(255,255,255,.06);color:#c9cfdd;cursor:pointer}
.bs-body{overflow:auto;padding:8px 10px 14px;scrollbar-width:thin}
.bs-group{display:flex;justify-content:space-between;margin:12px 8px 6px;font-size:11px;font-weight:800;letter-spacing:.12em;color:#d4af6a}
.bs-group span{font-weight:700;letter-spacing:0;color:#6f7890}
.bs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.bs-item{display:grid;grid-template-columns:38px 1fr auto;align-items:center;gap:10px;width:100%;min-height:58px;padding:9px 10px;border:1px solid transparent;border-radius:13px;background:rgba(255,255,255,.025);color:#d9deea;text-align:start;cursor:pointer;font:inherit}
.bs-item:hover,.bs-item.sel{background:rgba(212,175,106,.1);border-color:rgba(212,175,106,.3)}
.bs-ico{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:linear-gradient(150deg,rgba(212,175,106,.24),rgba(212,175,106,.05));color:#e3c58a}
.bs-item.place{min-height:46px;background:transparent}.bs-item.place .bs-ico{width:32px;height:32px;background:rgba(255,255,255,.06);color:#9aa3bd}
.bs-item b{display:block;font-size:14px;font-weight:650;line-height:1.25}
.bs-item small{display:block;margin-top:2px;color:#7e879d;font-size:12px;line-height:1.35}
.bs-dot{width:8px;height:8px;border-radius:50%;background:#3fd68b;box-shadow:0 0 0 3px rgba(63,214,139,.15)}
.bs-dot.soon{background:#6f7890;box-shadow:none}
.bs-empty{padding:18px 10px;color:#7e879d;font-size:14px;text-align:center}
#nbHomeBots,.bt-team{display:none!important}
body.bs-open{overflow:hidden}
@media (hover:none),(max-width:900px){.bs-trigger kbd,.bs-head kbd{display:none}}
@media (max-width:700px){
  .topbar .breadcrumb{display:none}
  .bs-long{display:none}.bs-short{display:block!important}
  .bs-trigger{flex:1 1 auto;height:40px;margin-inline:8px 6px;padding:0 10px;font-size:13.5px}
  .account-quick{max-width:96px;overflow:hidden;text-overflow:ellipsis}
  .bs-overlay{padding:0;align-items:stretch;background:#0e1218}
  .bs-panel{max-height:none;height:100%;border:0;border-radius:0;box-shadow:none;padding-top:env(safe-area-inset-top)}
  .bs-grid{grid-template-columns:1fr}
}`;
  document.head.append(style);

  // Top bar: search bar + settings gear
  const trigger = document.createElement('button');
  trigger.type = 'button'; trigger.className = 'bs-trigger'; trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.innerHTML = svg(ICON.search) + '<span class="bs-long"></span><span class="bs-short"></span><kbd>/</kbd>';
  const crumb = topbar.querySelector('.breadcrumb');
  (crumb || topbar.querySelector('.mobile-menu'))?.after(trigger);
  const actions = topbar.querySelector('.top-actions');
  const gear = document.createElement('button');
  gear.type = 'button'; gear.className = 'secondary bs-gear';
  gear.innerHTML = svg('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z', 19);
  gear.addEventListener('click', () => window.showView?.('settings'));
  actions?.prepend(gear);

  // Side menu: one short row that opens the search
  const navMore = document.querySelector('#sidebar .nav .nav-more');
  const navBtn = document.createElement('button');
  navBtn.type = 'button'; navBtn.className = 'nav-item bs-nav';
  navBtn.innerHTML = '<span>' + svg(ICON.bot, 17) + '</span><i style="font-style:normal"></i>';
  navBtn.addEventListener('click', () => { document.getElementById('sidebar')?.classList.remove('open'); open(); });
  navMore?.before(navBtn);

  // Search window
  const overlay = document.createElement('div');
  overlay.className = 'bs-overlay'; overlay.hidden = true;
  overlay.innerHTML = '<div class="bs-panel" role="dialog" aria-modal="true"><div class="bs-head">' + svg(ICON.search, 20) +
    '<input type="search" autocomplete="off" spellcheck="false" enterkeyhint="go"><kbd>Esc</kbd><button type="button" class="bs-x">' + svg(ICON.close, 18) + '</button></div><div class="bs-body" role="listbox"></div></div>';
  document.body.append(overlay);
  const panel = overlay.querySelector('.bs-panel'), input = overlay.querySelector('input'), body = overlay.querySelector('.bs-body'), xBtn = overlay.querySelector('.bs-x');
  let sel = 0, shown = [], lastFocus = null;

  const norm = s => String(s || '').toLowerCase().replace(/[-־'"״]/g, ' ');
  function score(text, q) {
    if (!q) return 1;
    const hay = norm(text), words = norm(q).split(/\s+/).filter(Boolean);
    let s = 0;
    for (const w of words) { const i = hay.indexOf(w); if (i < 0) return 0; s += i === 0 ? 3 : 1; }
    return s;
  }

  function item(entry, kind) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'bs-item' + (kind === 'place' ? ' place' : ''); b.setAttribute('role', 'option');
    if (kind === 'bot') {
      const [he, enName, roleHe, roleEn, view, icon, , active] = entry;
      b.innerHTML = '<span class="bs-ico">' + svg(ICON[icon], 19) + '</span><span><b></b><small></small></span><i class="bs-dot' + (active ? '' : ' soon') + '"></i>';
      b.querySelector('b').textContent = t(he, enName); b.querySelector('small').textContent = t(roleHe, roleEn);
      b.querySelector('i').title = active ? t('פעיל', 'Active') : t('בקרוב', 'Coming soon');
      b.addEventListener('click', () => go(view));
    } else {
      const [he, enName, view] = entry;
      b.innerHTML = '<span class="bs-ico">' + svg(ICON.link, 16) + '</span><span><b></b></span><span></span>';
      b.querySelector('b').textContent = t(he, enName);
      b.addEventListener('click', () => go(view));
    }
    return b;
  }

  function group(text, extra) {
    const g = document.createElement('div'); g.className = 'bs-group'; g.textContent = text;
    if (extra) { const s = document.createElement('span'); s.textContent = extra; g.append(s); }
    return g;
  }

  function labels() {
    const ph = t('חפש בוט או פעולה…', 'Search a bot or an action…');
    trigger.querySelector('.bs-long').textContent = ph;
    trigger.querySelector('.bs-short').textContent = t('חיפוש בוטים', 'Search bots');
    trigger.setAttribute('aria-label', ph);
    input.placeholder = ph; input.setAttribute('aria-label', ph);
    panel.setAttribute('aria-label', t('צוות הבוטים', 'Bots team'));
    xBtn.setAttribute('aria-label', t('סגור', 'Close'));
    gear.setAttribute('aria-label', t('הגדרות', 'Settings')); gear.title = t('הגדרות', 'Settings');
    navBtn.querySelector('i').textContent = t('צוות הבוטים', 'Bots team');
  }

  function draw() {
    const q = input.value.trim();
    const bots = BOTS.map(b => [score([b[0], b[1], b[2], b[3], b[6]].join(' '), q), b]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const places = PLACES.map(p => [score(p.join(' '), q), p]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    body.replaceChildren(); shown = [];
    if (bots.length) {
      body.append(group(t('צוות הבוטים', 'BOTS TEAM'), BOTS.filter(b => b[7]).length + t(' פעילים', ' active')));
      const grid = document.createElement('div'); grid.className = 'bs-grid';
      bots.forEach(b => { const el = item(b, 'bot'); grid.append(el); shown.push(el); });
      body.append(grid);
    }
    if (places.length) {
      body.append(group(t('מעבר מהיר', 'GO TO')));
      places.forEach(p => { const el = item(p, 'place'); body.append(el); shown.push(el); });
    }
    if (!shown.length) { const e = document.createElement('p'); e.className = 'bs-empty'; e.textContent = t('לא נמצא. נסה מילה אחרת, למשל "פרסום" או "לוגו".', 'Nothing found. Try another word, e.g. "ads" or "logo".'); body.append(e); }
    sel = 0; mark();
  }
  function mark() { shown.forEach((el, i) => el.classList.toggle('sel', !!input.value.trim() && i === sel)); }

  function open() {
    if (!overlay.hidden) return;
    lastFocus = document.activeElement;
    input.value = ''; draw();
    overlay.hidden = false; document.body.classList.add('bs-open');
    setTimeout(() => input.focus(), 30);
  }
  function close() {
    if (overlay.hidden) return;
    overlay.hidden = true; document.body.classList.remove('bs-open');
    if (lastFocus && document.contains(lastFocus) && lastFocus !== trigger) { try { lastFocus.focus({ preventScroll: true }); } catch (_) {} }
  }

  trigger.addEventListener('click', open);
  xBtn.addEventListener('click', close);
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); mark(); shown[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); mark(); shown[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); shown[sel]?.click(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !overlay.hidden) { e.preventDefault(); close(); return; }
    const k = (e.key || '').toLowerCase();
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); open(); return; }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !typing) { e.preventDefault(); open(); }
  });
  window.addEventListener('novabuild:language', () => { labels(); if (!overlay.hidden) draw(); });
  labels();
  window.NovaBuildBotsSearch = { open, close };
})();
