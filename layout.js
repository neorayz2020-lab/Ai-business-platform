/* NovaBuild AI: the 6-screen layout. Folds the old separate screens into the main ones, so the menu stays short:
   - Leads & WhatsApp bot   → inside "לקוחות ולידים" (crm)
   - Google & SEO checklist → inside "בונה אתרים" (builder)
   - Business profile       → inside "העסק שלי" (account), plus a link to plans
   - Social connections     → inside "קידום ומימון" (promote)
   The old screens still exist (hidden) so older links and the assistant keep working. Elements are moved, not copied,
   so their event handlers keep working. */
(() => {
  const $ = s => document.querySelector(s);
  const lang = () => window.NovaBuildI18n?.getLanguage?.() || 'he';
  const t = (he, en) => (lang() === 'en' ? en : he);

  function section(titleHe, titleEn, id, open) {
    const d = document.createElement('details');
    d.className = 'panel merged-section'; d.id = id; if (open) d.open = true;
    const s = document.createElement('summary'); s.textContent = t(titleHe, titleEn); s.dataset.he = titleHe; s.dataset.en = titleEn;
    d.append(s);
    return d;
  }
  // Moves everything except the page heading from one view into a target container.
  function moveBody(fromId, into) {
    const from = document.getElementById(fromId);
    if (!from || !into) return;
    [...from.children].filter(c => !c.classList.contains('page-heading')).forEach(c => into.append(c));
  }

  // Leads bot → CRM
  const crm = $('#view-crm');
  if (crm && $('#view-leadbot')) { const s = section('🤖 בוט לידים ו-WhatsApp — ניתוח פנייה ותשובה מוכנה', '🤖 Leads & WhatsApp bot — analyse an inquiry, get a ready reply', 'mergedLeadbot', false); moveBody('view-leadbot', s); crm.append(s); }

  // SEO → builder
  const builder = $('#view-builder');
  if (builder && $('#view-seo')) { const s = section('🔎 להופיע בגוגל — רשימת בדיקה לפני השקה', '🔎 Show up on Google — pre-launch checklist', 'mergedSeo', false); moveBody('view-seo', s); builder.append(s); }

  // Business profile + plans → account ("העסק שלי")
  const account = $('#view-account');
  if (account && $('#view-profile')) {
    const s = section('🏷️ פרופיל העסק — כל הבוטים משתמשים בו', '🏷️ Business profile — every bot uses it', 'mergedProfile', true);
    moveBody('view-profile', s);
    const heading = account.querySelector('.page-heading'); // settings now have their own screen (settings.js)
    (heading ? heading.after(s) : account.append(s));
    const plans = document.createElement('button');
    plans.type = 'button'; plans.className = 'secondary merged-plans'; plans.dataset.view = 'pricing';
    plans.textContent = t('₪ חבילות ומנוי', '₪ Plans & billing');
    plans.addEventListener('click', () => document.querySelector('.nav-item[data-view="pricing"]')?.click());
    s.after(plans);
  }

  // Connections → promote
  const conn = document.getElementById('view-connections');
  if (conn) {
    const body = section('🔗 חיבור חשבונות הרשתות', '🔗 Connect your network accounts', 'promoteConnectionsBody', false);
    moveBody('view-connections', body);
    const holder = document.getElementById('promoteConnections');
    (holder || document.body).append(body);
    if (!holder) body.hidden = true; // promote.js picks it up on its first render
    window.NovaBuildPromote?.render?.();
  }

  // Old screen names now open the screen they were folded into.
  const REDIRECT = { adstrategy: 'promote', marketing: 'promote', growth: 'promote', connections: 'promote', ads: 'promote', leadbot: 'crm', seo: 'builder', profile: 'account' };
  const SCROLL_TO = { leadbot: 'mergedLeadbot', seo: 'mergedSeo', profile: 'mergedProfile', connections: 'promoteConnectionsBody' };
  if (typeof window.showView === 'function') {
    const original = window.showView;
    window.showView = name => {
      const target = REDIRECT[name] || name;
      original(target);
      const anchor = SCROLL_TO[name] && document.getElementById(SCROLL_TO[name]);
      if (anchor) { anchor.open = true; setTimeout(() => anchor.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); }
    };
    // A folded screen that was opened before this file loaded is now empty: move on to the screen that holds its content.
    const early = document.querySelector('.view.active')?.id.replace('view-', '');
    if (REDIRECT[early]) window.showView(early);
  }

  window.addEventListener('novabuild:language', () => {
    document.querySelectorAll('.merged-section > summary').forEach(s => { s.textContent = t(s.dataset.he, s.dataset.en); });
    const p = document.querySelector('.merged-plans'); if (p) p.textContent = t('₪ חבילות ומנוי', '₪ Plans & billing');
  });
})();
