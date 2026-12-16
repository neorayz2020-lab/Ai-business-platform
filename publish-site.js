/* NovaBuild AI: publish the generated website to a live link (/s/<slug>), list and remove published sites.
   Sites are stored in Supabase table `published_sites` (RLS: owner only; public read of published rows via the Worker). */
(() => {
  const btn = document.getElementById('publishLiveBtn'), panel = document.getElementById('publishPanel');
  if (!btn || !panel) return;
  const auth = () => window.NovaBuildAuth;
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const link = slug => location.origin + '/s/' + slug;
  const slugOf = (name) => { const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24); return (base.length >= 3 ? base : 'site') + '-' + Math.random().toString(36).slice(2, 6); };
  const state = { sites: [], msg: '', kind: 'info', busy: false, loading: false, listReady: false, slug: '' };
  const say = (m, k) => { state.msg = m; state.kind = k || 'info'; render(); };

  async function loadSites() {
    const c = auth()?.getClient?.(); if (!c || !auth()?.getCurrentUser?.()) { state.sites = []; return; }
    const { data, error } = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(20);
    if (error) throw new Error('לא הצלחנו לטעון את האתרים שלך.');
    state.sites = data || [];
  }
  async function publish() {
    if (state.loading || state.busy) return;
    const html = window.NovaBuildSite?.getHtml?.();
    if (!html) { panel.classList.add('hidden'); return; }
    if (!auth()?.getCurrentUser?.()) { panel.classList.remove('hidden'); say('כדי לפרסם צריך להתחבר לחשבון (חינם).', 'error'); document.querySelector('.nav-item[data-view="account"]')?.click(); return; }
    panel.classList.remove('hidden');
    // A site that was published before keeps its address, so publishing again updates the live site.
    if (!state.slug) state.slug = window.NovaBuildSite.getPublishedSlug?.() || slugOf(window.NovaBuildSite.getName());
    state.listReady = false; state.loading = true; say('טוען את האתרים שלך…', 'info');
    try {
      await loadSites();
      state.listReady = true; state.loading = false;
      say('בחר כתובת לאתר ולחץ "פרסם עכשיו".', 'info');
    } catch (_) {
      state.sites = [];
      state.loading = false;
      say('לא הצלחנו לטעון את האתרים שלך. אפשר לנסות שוב.', 'error');
    }
  }
  const LEAD_ENDPOINT = 'https://cpluijlgsuaamaycwojm.supabase.co/functions/v1/submit-site-lead';
  function attachLeadForm(html, slug) {
    const safeSlug = String(slug || '').replace(/[^a-z0-9-]/g, '').slice(0, 40);
    if (!html || !safeSlug) return html;
    // Sites from the Luxe renderer already carry the form (in the site's own colours): connect it to this site.
    if (html.includes('data-nb-lead')) {
      return html.replace(/<form data-nb-lead action="[^"]*"/g, '<form data-nb-lead action="' + LEAD_ENDPOINT + '"')
        .replace(/(<form data-nb-lead[^>]*>\s*<input type="hidden" name="site_slug" value=")[^"]*"/g, '$1' + safeSlug + '"');
    }
    if (html.includes('data-novabuild-lead-form')) {
      return html.replace(/(<input type="hidden" name="site_slug" value=")[^"]*"/g, '$1' + safeSlug + '"');
    }
    const form = `
<div data-novabuild-lead-form style="position:relative;max-width:680px;margin:30px auto 0;padding:clamp(20px,4vw,32px);background:var(--surface,#fff);color:var(--ink,#202326);border:1px solid rgba(114,87,232,.16);border-radius:24px;text-align:start;box-shadow:0 18px 48px rgba(35,26,74,.08)">
  <div style="display:inline-block;margin-bottom:10px;padding:6px 10px;border-radius:999px;background:var(--soft,#eeeaff);color:var(--accent,#7257e8);font-size:12px;font-weight:800">יצירת קשר</div>
  <h3 style="margin:0 0 8px;font-size:clamp(22px,3vw,30px);line-height:1.25;color:var(--ink,#202326)">השאירו פרטים ונחזור אליכם</h3>
  <p style="margin:0 0 22px;color:var(--muted,#706b86);line-height:1.7">ספרו לנו בקצרה במה נוכל לעזור ונחזור אליכם בהקדם.</p>
  <form method="post" action="https://cpluijlgsuaamaycwojm.supabase.co/functions/v1/submit-site-lead" accept-charset="UTF-8" style="display:grid;gap:8px">
    <input type="hidden" name="site_slug" value="${safeSlug}">
    <label style="display:block;margin-top:6px;font-weight:700;font-size:14px" for="nb-lead-name">שם מלא</label>
    <input id="nb-lead-name" name="name" required minlength="2" maxlength="100" autocomplete="name" placeholder="איך קוראים לכם?" style="width:100%;padding:14px 15px;background:var(--paper,#f8f7ff);color:var(--ink,#202326);border:1px solid rgba(114,87,232,.18);border-radius:12px;font:inherit;box-sizing:border-box">
    <label style="display:block;margin-top:6px;font-weight:700;font-size:14px" for="nb-lead-contact">טלפון או דוא״ל</label>
    <input id="nb-lead-contact" name="contact" required minlength="5" maxlength="180" autocomplete="email" placeholder="איך אפשר לחזור אליכם?" style="width:100%;padding:14px 15px;background:var(--paper,#f8f7ff);color:var(--ink,#202326);border:1px solid rgba(114,87,232,.18);border-radius:12px;font:inherit;box-sizing:border-box">
    <label style="display:block;margin-top:6px;font-weight:700;font-size:14px" for="nb-lead-message">במה נוכל לעזור? (לא חובה)</label>
    <textarea id="nb-lead-message" name="message" maxlength="2000" rows="4" placeholder="כתבו כמה מילים על מה שאתם צריכים…" style="width:100%;padding:14px 15px;background:var(--paper,#f8f7ff);color:var(--ink,#202326);border:1px solid rgba(114,87,232,.18);border-radius:12px;font:inherit;box-sizing:border-box;resize:vertical"></textarea>
    <div style="position:absolute;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0;pointer-events:none" aria-hidden="true"><label>השאירו ריק<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
    <button type="submit" style="display:inline-flex;justify-content:center;align-items:center;min-height:48px;margin-top:12px;padding:13px 24px;border:0;border-radius:14px;background:linear-gradient(120deg,#7257e8,#9a82ff);color:#fff;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 10px 26px rgba(114,87,232,.2)">שליחת פנייה ←</button>
    <small style="color:var(--muted,#706b86);line-height:1.6">הפרטים ישמשו כדי לחזור אליכם בנוגע לפנייה.</small>
  </form>
</div>`;
    const contactSection = /(<section\b[^>]*\bid=["']contact["'][^>]*>[\s\S]*?)(<\/section>)/i;
    if (contactSection.test(html)) return html.replace(contactSection, '$1' + form + '$2');
    const fallback = '<section id="contact" class="contact-section" style="padding:clamp(40px,8vw,90px) 20px;background:var(--dark,#211d35);color:#fff;text-align:center"><div style="max-width:920px;margin:auto"><h2 style="font-size:clamp(28px,5vw,44px)">בואו נדבר</h2><p style="opacity:.85;line-height:1.7">השאירו פרטים ונחזור אליכם.</p>' + form + '</div></section>';
    if (/<\/main>/i.test(html)) return html.replace(/<\/main>/i, fallback + '</main>');
    return html.replace(/<\/body>/i, fallback + '</body>');
  }

  // Quick accessibility check (Israeli standard 5568 / WCAG basics) on the page about to go live.
  function a11yCheck(html) {
    const issues = [];
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      if (!doc.documentElement.getAttribute('lang')) issues.push('חסרה הגדרת שפה לעמוד');
      if (doc.querySelectorAll('h1').length !== 1) issues.push('צריכה להיות כותרת ראשית אחת בדיוק');
      const noAlt = [...doc.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).length;
      if (noAlt) issues.push(noAlt + ' תמונות בלי תיאור (alt)');
      const emptyLinks = [...doc.querySelectorAll('a')].filter(a => !a.textContent.trim() && !a.getAttribute('aria-label')).length;
      if (emptyLinks) issues.push(emptyLinks + ' קישורים בלי טקסט');
      const unlabeled = [...doc.querySelectorAll('input:not([type=hidden]),textarea,select')].filter(f => !(f.id && doc.querySelector('label[for="' + f.id + '"]')) && !f.closest('label') && !f.getAttribute('aria-label')).length;
      if (unlabeled) issues.push(unlabeled + ' שדות בטופס בלי תווית');
      if (!/href="#main"|skip/i.test(html)) issues.push('אין קישור "דילוג לתוכן"');
      if (!/הצהרת נגישות|Accessibility statement/i.test(html)) issues.push('אין הצהרת נגישות');
    } catch (_) {}
    return issues;
  }
  async function confirmPublish() {
    if (state.busy || state.loading || !state.listReady) return;
    const c = auth()?.getClient?.(), user = auth()?.getCurrentUser?.();
    if (!c || !user) { say('כדי לפרסם צריך להתחבר שוב לחשבון.', 'error'); return; }
    const slug = state.slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) { say('הכתובת: 3 עד 40 תווים באנגלית קטנה, מספרים ומקף.', 'error'); return; }
    let html = window.NovaBuildSite.getHtml(); if (!html || html.length > 400000) { say('האתר גדול מדי או ריק.', 'error'); return; }
    html = attachLeadForm(html, slug);
    if (html.length > 400000) { say('האתר גדול מדי לאחר הוספת טופס הפניות.', 'error'); return; } // DB limit is 400000
    const title = (/<title>([^<]{1,160})<\/title>/i.exec(html)?.[1] || window.NovaBuildSite.getName() || slug).replace(/&amp;/g, '&').slice(0, 160);
    state.busy = true; say('מפרסם…', 'info');
    try {
      const mine = state.sites.find(s => s.slug === slug);
      const res = mine ? await c.from('published_sites').update({ html, title, published: true }).eq('slug', slug) : await c.from('published_sites').insert({ user_id: user.id, slug, html, title, published: true });
      if (res.error) {
        const m = res.error.message || '';
        state.busy = false;
        say(/duplicate|unique/i.test(m) ? 'הכתובת הזו תפוסה. נסה כתובת אחרת.' : /limit/i.test(m) ? 'אפשר לפרסם עד 10 אתרים. הסר אחד קודם.' : 'הפרסום נכשל. נסה שוב.', 'error');
        return;
      }
      window.NovaBuildSite.setPublishedSlug?.(slug);
      const issues = a11yCheck(html);
      // A saved site is already published even if refreshing the list fails.
      const saved = { slug, title, updated_at: new Date().toISOString() };
      state.sites = [saved, ...state.sites.filter(s => s.slug !== slug)].slice(0, 20);
      state.busy = false; state.done = slug;
      say((mine ? 'האתר עודכן באוויר! ' : 'האתר באוויר! אפשר לשלוח את הקישור לכל אחד. ') + (issues.length ? 'בדיקת נגישות: ' + issues.join(' · ') + '.' : 'בדיקת נגישות בסיסית עברה ✓'), issues.length ? 'info' : 'ok');
    } catch (_) {
      state.busy = false; state.listReady = false;
      say('לא הצלחנו לאשר שהפרסום הושלם. טען את רשימת האתרים לפני ניסיון נוסף.', 'error');
    }
  }
  async function remove(slug) {
    if (state.busy || state.loading || !state.listReady || !confirm('להסיר את האתר מהאינטרנט? הקישור יפסיק לעבוד.')) return;
    state.busy = true; say('מסיר את האתר…', 'info');
    try {
      const { error } = await auth().getClient().from('published_sites').delete().eq('slug', slug);
      if (error) throw error;
      state.sites = state.sites.filter(s => s.slug !== slug);
      if (state.done === slug) state.done = '';
      state.busy = false; say('האתר הוסר.', 'info');
    } catch (_) {
      state.busy = false; state.listReady = false;
      say('לא הצלחנו לאשר שהאתר הוסר. טען את הרשימה כדי לבדוק.', 'error');
    }
  }
  async function copy(text) { try { await navigator.clipboard.writeText(text); say('הקישור הועתק.', 'ok'); } catch (_) { say(text, 'info'); } }

  function render() {
    panel.replaceChildren();
    const input = el('input', { value: state.slug, maxlength: '40', dir: 'ltr', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'כתובת האתר', oninput: e => { state.slug = e.target.value; } });
    panel.append(...[el('h3', { text: 'פרסום האתר באינטרנט' }),
      el('p', { class: 'muted', text: 'האתר יקבל קישור אמיתי שאפשר לשלוח ללקוחות, לשים בפרופיל באינסטגרם ובוואטסאפ.' }),
      el('div', { class: 'pub-row' }, el('span', { class: 'pub-prefix', dir: 'ltr', text: location.host + '/s/' }), input,
        el('button', { class: 'primary', type: 'button', disabled: state.busy || state.loading || !state.listReady, onclick: confirmPublish, text: 'פרסם עכשיו' })),
      !state.loading && !state.listReady && auth()?.getCurrentUser?.() ? el('button', { class: 'secondary', type: 'button', onclick: publish, text: 'טען שוב את האתרים' }) : null,
      state.msg ? el('p', { class: 'pub-msg ' + state.kind, role: 'status', text: state.msg }) : null,
      state.done ? el('div', { class: 'pub-done' }, el('a', { href: link(state.done), target: '_blank', rel: 'noopener', dir: 'ltr', text: link(state.done) }), el('button', { class: 'secondary', type: 'button', onclick: () => copy(link(state.done)), text: 'העתק קישור' })) : null,
      state.sites.length ? el('div', { class: 'pub-list' }, el('h4', { text: 'האתרים שלי' }), state.sites.map(s => el('div', { class: 'pub-item' },
        el('a', { href: link(s.slug), target: '_blank', rel: 'noopener', dir: 'ltr', text: '/s/' + s.slug }), el('span', { class: 'muted', text: s.title }),
        el('button', { class: 'secondary', type: 'button', onclick: () => copy(link(s.slug)), text: 'העתק' }),
        el('button', { class: 'secondary', type: 'button', disabled: state.busy || state.loading || !state.listReady, title: 'מחליף את האתר החי בגרסה שבעורך עכשיו', onclick: () => { if (confirm('לעדכן את /s/' + s.slug + ' לגרסה שבעורך עכשיו?')) { state.slug = s.slug; confirmPublish(); } }, text: 'עדכן מהעורך' }),
        el('button', { class: 'secondary', type: 'button', disabled: state.busy || state.loading || !state.listReady, onclick: () => remove(s.slug), text: 'הסר' })))) : null].filter(Boolean));
  }
  btn.addEventListener('click', publish);
})();
