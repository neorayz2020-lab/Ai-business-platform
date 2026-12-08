/* NovaBuild AI: the bots team lives in the side menu, with a smart search.
   - "Search a bot or an action…": matches bots, screens and common tasks in Hebrew and English (by name, role and keywords).
   - Enter opens the best match; arrow keys move; "/" focuses the search from anywhere (desktop).
   - Every bot shows its status (active / coming soon) and opens its screen in one tap.
   The big bots section on the home page is hidden: the team is always one tap away in the menu. */
(() => {
  const nav = document.querySelector('#sidebar .nav');
  if (!nav) return;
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
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    seo: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5'
  };
  // [he name, en name, he role, en role, open, icon, keywords, active]
  const BOTS = [
    ['בוט בניית אתרים', 'Website bot', 'בונה אתר יוקרתי מכמה מילים', 'Builds a premium site from a few words', 'builder', 'site', 'אתר דף נחיתה עיצוב חנות website landing page store', true],
    ['בוט קידום ומימון', 'Promotion bot', 'מפרסם ברשתות ומנהל תקציב', 'Runs ads across networks within your budget', 'promote', 'promote', 'פרסום קמפיין מודעות תקציב פייסבוק אינסטגרם טיקטוק ads campaign budget facebook', true],
    ['בוט אסטרטגיית פרסום', 'Ad strategy bot', 'חוקר איפה כדאי לך לפרסם', 'Finds where your ads will work best', 'adstrategy', 'ads', 'מחקר אסטרטגיה רשתות גוגל research strategy google', true],
    ['בוט לידים', 'Leads bot', 'מנתח פנייה ומנסח תשובה', 'Reads an inquiry and drafts the reply', 'leadbot', 'leads', 'לקוח פנייה תשובה וואטסאפ lead reply whatsapp customer', true],
    ['בוט עיצוב ותוכן', 'Design & content bot', 'פוסטים, לוגו ותמונות', 'Posts, logos and images', 'creative', 'design', 'לוגו פוסט תמונה סטודיו תוכן logo post image content', true],
    ['בוט גוגל ו-SEO', 'Google & SEO bot', 'מקדם את האתר בגוגל', 'Helps your site rank on Google', 'seo', 'seo', 'גוגל קידום אורגני חיפוש google seo search ranking', true],
    ['בוט מדריך', 'Guide bot', 'מסביר מה לעשות עכשיו, צעד אחרי צעד', 'Tells you what to do next, step by step', 'guide', 'guide', 'עזרה שאלה הסבר מדריך help question guide how', true],
    ['בוט אבטחה', 'Security bot', 'בודק סיכונים ומציע תיקון', 'Checks risks and suggests fixes', 'security', 'shield', 'אבטחה סיסמה פריצה security password risk', true],
    ['מנהל ה-AI', 'AI manager', 'מחלק משימות לכל הצוות', 'Splits a goal into tasks for the team', 'agents', 'boss', 'מנהל יעד משימות צוות manager goal tasks team', true],
    ['בוט WhatsApp ורשתות', 'WhatsApp & social bot', 'עונה ללקוחות ומפרסם — אחרי חיבור', 'Answers customers and posts — after connecting', 'connections', 'chat', 'וואטסאפ פייסבוק אינסטגרם חיבור בוט nova whatsapp facebook instagram connect', /^\d{9,15}$/.test(String(window.NOVABUILD_CONFIG?.novaWhatsapp || '').replace(/\D/g, ''))]
  ];
  // Screens and everyday tasks, so the search also works as "go to…"
  const PLACES = [
    ['דף הבית', 'Home', 'overview', 'סיכום גרף מכירות home dashboard sales chart'],
    ['לקוחות ולידים', 'Customers & leads', 'crm', 'לידים לקוחות ייצוא אקסל leads customers export excel'],
    ['העסק שלי והגדרות', 'My business & settings', 'account', 'הגדרות התראות צליל סיסמה התנתקות שפה settings notifications sound password language'],
    ['פרטי העסק', 'Business details', 'profile', 'פרופיל כתובת טלפון לוגו profile address phone'],
    ['חיבור רשתות', 'Social connections', 'connections', 'פייסבוק אינסטגרם וואטסאפ חיבור facebook instagram whatsapp connect'],
    ['חבילות ומנוי', 'Plans', 'pricing', 'מחיר תשלום מנוי pro price payment plan']
  ];

  const svg = d => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const open = view => {
    if (view === 'guide') document.getElementById('nb-help-launcher')?.click();
    else document.querySelector('.nav-item[data-view="' + view + '"]')?.click();
    const sb = document.getElementById('sidebar');
    if (sb?.classList.contains('open')) { sb.classList.remove('open'); document.getElementById('menuToggle')?.setAttribute('aria-expanded', 'false'); }
  };

  const style = document.createElement('style');
  style.textContent = `
.bt-team{margin:16px 6px 8px;padding-top:14px;border-top:1px solid rgba(255,255,255,.07)}
.bt-label{display:flex;align-items:center;justify-content:space-between;margin:0 6px 10px;font-size:11px;font-weight:800;letter-spacing:.14em;color:#d4af6a}
.bt-label span{font-weight:700;letter-spacing:0;color:#6f7890;font-size:11px}
.bt-search{position:relative;margin:0 0 10px}
.bt-search input{width:100%;min-height:42px;padding:0 38px 0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#11151d;color:#eef1fa;font:inherit;font-size:14px}
html[dir=ltr] .bt-search input{padding:0 12px 0 38px}
.bt-search input:focus{outline:none;border-color:rgba(212,175,106,.6);box-shadow:0 0 0 3px rgba(212,175,106,.15)}
.bt-search svg{position:absolute;top:12px;inset-inline-start:12px;color:#6f7890;pointer-events:none}
.bt-search kbd{position:absolute;top:10px;inset-inline-end:10px;padding:1px 6px;border-radius:5px;border:1px solid rgba(255,255,255,.12);color:#6f7890;font-size:11px;font-family:inherit}
.bt-search input:not(:placeholder-shown)~kbd{display:none}@media (hover:none),(max-width:900px){.bt-search kbd{display:none}}
.bt-list{display:grid;gap:2px;max-height:min(46vh,420px);overflow:auto;scrollbar-width:thin}
.bt-item{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:10px;width:100%;padding:8px;border:0;border-radius:11px;background:transparent;color:#d9deea;text-align:start;cursor:pointer;font:inherit}
.bt-item:hover,.bt-item.sel{background:rgba(212,175,106,.1)}
.bt-ico{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:linear-gradient(150deg,rgba(212,175,106,.22),rgba(212,175,106,.05));color:#e3c58a}
.bt-item.place .bt-ico{background:rgba(255,255,255,.06);color:#9aa3bd}
.bt-item b{display:block;font-size:13.5px;font-weight:650;line-height:1.25}.bt-item small{display:block;color:#7e879d;font-size:11.5px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bt-dot{width:8px;height:8px;border-radius:50%;background:#3fd68b;box-shadow:0 0 0 3px rgba(63,214,139,.15)}
.bt-dot.soon{background:#6f7890;box-shadow:none}
.bt-group{margin:8px 8px 4px;font-size:10.5px;font-weight:800;letter-spacing:.12em;color:#6f7890}
.bt-empty{padding:10px 8px;color:#7e879d;font-size:13px}
#nbHomeBots{display:none!important}`;
  document.head.append(style);

  const box = document.createElement('div');
  box.className = 'bt-team';
  box.innerHTML = '<div class="bt-label"></div><div class="bt-search">' + svg(ICON.seo) + '<input type="search" autocomplete="off" spellcheck="false"><kbd>/</kbd></div><div class="bt-list" role="listbox"></div>';
  nav.after(box);
  const label = box.querySelector('.bt-label'), input = box.querySelector('input'), list = box.querySelector('.bt-list');
  let sel = 0, shown = [];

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
    b.type = 'button'; b.className = 'bt-item' + (kind === 'place' ? ' place' : ''); b.setAttribute('role', 'option');
    if (kind === 'bot') {
      const [he, enName, roleHe, roleEn, view, icon, , active] = entry;
      b.innerHTML = '<span class="bt-ico">' + svg(ICON[icon]) + '</span><span><b></b><small></small></span><i class="bt-dot' + (active ? '' : ' soon') + '" title=""></i>';
      b.querySelector('b').textContent = t(he, enName); b.querySelector('small').textContent = t(roleHe, roleEn);
      b.querySelector('i').title = active ? t('פעיל', 'Active') : t('בקרוב', 'Coming soon');
      b.addEventListener('click', () => open(view));
    } else {
      const [he, enName, view] = entry;
      b.innerHTML = '<span class="bt-ico">' + svg(ICON.link) + '</span><span><b></b></span><span></span>';
      b.querySelector('b').textContent = t(he, enName);
      b.addEventListener('click', () => open(view));
    }
    return b;
  }

  function draw() {
    const q = input.value.trim();
    label.textContent = t('צוות הבוטים', 'BOTS TEAM');
    const count = document.createElement('span'); count.textContent = BOTS.filter(b => b[7]).length + t(' פעילים', ' active'); label.append(count);
    input.placeholder = t('חפש בוט או פעולה…', 'Search a bot or an action…');
    input.setAttribute('aria-label', input.placeholder);
    const bots = BOTS.map(b => [score([b[0], b[1], b[2], b[3], b[6]].join(' '), q), b]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const places = q ? PLACES.map(p => [score(p.join(' '), q), p]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]) : [];
    list.replaceChildren();
    shown = [];
    bots.forEach(b => { const el = item(b, 'bot'); list.append(el); shown.push(el); });
    if (places.length) {
      const g = document.createElement('div'); g.className = 'bt-group'; g.textContent = t('מעבר מהיר', 'GO TO'); list.append(g);
      places.forEach(p => { const el = item(p, 'place'); list.append(el); shown.push(el); });
    }
    if (!shown.length) { const e = document.createElement('p'); e.className = 'bt-empty'; e.textContent = t('לא נמצא. נסה מילה אחרת, למשל "פרסום" או "לוגו".', 'Nothing found. Try another word, e.g. "ads" or "logo".'); list.append(e); }
    sel = 0; mark();
  }
  function mark() { shown.forEach((el, i) => el.classList.toggle('sel', !!input.value.trim() && i === sel)); }

  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); mark(); shown[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); mark(); shown[sel]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); shown[sel]?.click(); input.value = ''; draw(); }
    else if (e.key === 'Escape') { input.value = ''; draw(); input.blur(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) return;
    e.preventDefault(); input.focus();
  });
  window.addEventListener('novabuild:language', draw);
  draw();
})();
