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
  const heUI = () => document.documentElement.lang !== 'en';
  const link = slug => location.origin + '/s/' + slug;
  const slugOf = (name) => { const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24); return (base.length >= 3 ? base : 'site') + '-' + Math.random().toString(36).slice(2, 6); };
  const state = { sites: [], msg: '', kind: 'info', busy: false, slug: '', project: '', done: '', legal:{}, reviewed:false,analytics:false,stats:[] };
  const say = (m, k) => { state.msg = m; state.kind = k || 'info'; render(); };

  async function loadSites() {
    const c = auth()?.getClient?.(); if (!c || !auth()?.getCurrentUser?.()) { state.sites = []; return; }
    const { data } = await c.from('published_sites').select('slug,title,updated_at').order('created_at', { ascending: false }).limit(20);
    state.sites = data || [];
    try{const result=await c.rpc('get_my_site_measurement');state.stats=result.error?null:result.data||[];}catch(_){state.stats=null;}
  }
  async function publish() {
    const html = window.NovaBuildSite?.getHtml?.();
    if (!html) { panel.classList.add('hidden'); return; }
    if (!auth()?.getCurrentUser?.()) { panel.classList.remove('hidden'); say('כדי לפרסם צריך להתחבר לחשבון (חינם).', 'error'); document.querySelector('.nav-item[data-view="account"]')?.click(); return; }
    panel.classList.remove('hidden');
    // A site that was published before keeps its address, so publishing again updates the live site.
    const project = window.NovaBuildSite.getProjectId?.() || '';
    const published = window.NovaBuildSite.getPublishedSlug?.() || '';
    if (!state.slug || state.project !== project || state.slug !== published) { state.slug = published || slugOf(window.NovaBuildSite.getName()); state.done = ''; }
    const firstOpen=!Object.values(state.legal).some(Boolean);
    if(state.project!==project||firstOpen){
      const profile=window.NovaBuildAuth?.isIndependentBuild?.()||document.getElementById('siteNoBusiness')?.checked?null:await auth().getBusinessProfile?.().catch(()=>null);
      state.legal=window.NovaSiteLegal?.prefill?.(profile?.legal_details,profile,document.getElementById('siteAddress')?.value,heUI())||{};state.reviewed=false;state.analytics=false;
    }
    state.project = project;
    await loadSites(); say('בחר כתובת לאתר ולחץ "קבל קישור".', 'info');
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
      if (!/id="nb-accessibility"|הצהרת נגישות|Accessibility statement/i.test(html)) issues.push('אין מידע על נגישות');
    } catch (_) {}
    return issues;
  }
  async function confirmPublish() {
    const c = auth().getClient(), user = auth().getCurrentUser();
    const slug = state.slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) { say('הכתובת: 3 עד 40 תווים באנגלית קטנה, מספרים ומקף.', 'error'); return; }
    let html = window.NovaBuildSite.getHtml(); if (!html || html.length > 400000) { say('האתר גדול מדי או ריק.', 'error'); return; }
    if(!window.NovaSiteLegal){say('חסר מנגנון מסמכי העסק. נסו שוב.', 'error');return;}
    const missing=window.NovaSiteLegal.missing(state.legal);
    if(missing.length||!state.reviewed){state.step=missing.some(key=>STEP_FIELDS[0].includes(key))?0:1;say('יש למלא את פרטי העסק והמדיניות בפועל ולאשר אותם לפני יצירת קישור.', 'error');return;}
    html = attachLeadForm(html, slug);
    try{html=window.NovaSiteLegal.attach(html,state.legal,state.analytics);}catch(_){say('לא ניתן לצרף מדיניות לעמוד.', 'error');return;}
    if (html.length > 400000) { say('האתר גדול מדי לאחר הוספת טופס הפניות.', 'error'); return; } // DB limit is 400000
    const title = (/<title>([^<]{1,160})<\/title>/i.exec(html)?.[1] || window.NovaBuildSite.getName() || slug).replace(/&amp;/g, '&').slice(0, 160);
    state.busy = true; state.done = ''; say('שומר ובודק את הקישור ללא התחברות…', 'info');
    try {
      const mine = state.sites.find(s => s.slug === slug);
      const res = mine ? await c.from('published_sites').update({ html, title, published: true, analytics_enabled:state.analytics }).eq('slug', slug) : await c.from('published_sites').insert({ user_id: user.id, slug, html, title, published: true, analytics_enabled:state.analytics });
      if (res.error) {
        const m = res.error.message || '';
        throw new Error(/duplicate|unique/i.test(m) ? 'הכתובת הזו תפוסה. נסה כתובת אחרת.' : /limit/i.test(m) ? 'אפשר לפרסם עד 10 אתרים. הסר אחד קודם.' : 'הפרסום נכשל. נסה שוב.');
      }
      // Reused for the next site. Failing to remember the text must not block a valid publication.
      if(!document.getElementById('siteNoBusiness')?.checked&&!auth().isIndependentBuild?.())await auth().saveLegalDetails?.(window.NovaSiteLegal.normalize(state.legal)).catch(error=>console.warn('Legal details were not saved for reuse',error?.message));
      // A database success is not sufficient: use a public Worker response, with no signed-in cookies or auth.
      window.NovaBuildSite.setPublishedSlug?.(slug); // retain draft linkage for a retry, never expose URL until verified
      const probe = await fetch(link(slug), { method: 'HEAD', credentials:'omit', cache:'no-store', redirect:'error', signal: AbortSignal.timeout(15000) });
      if (!probe.ok || probe.headers.get('X-Nova-Public-Site') !== 'ready') throw new Error('האתר נשמר אך הקישור אינו זמין לקהל כרגע. נסו לבדוק שוב; לא מוצג קישור לשיתוף.');
      const issues = a11yCheck(html);
      await loadSites(); state.busy = false; state.done = slug;
      say((mine ? 'האתר עודכן באוויר! ' : 'האתר באוויר! אפשר לשלוח את הקישור לכל אחד. ') + (issues.length ? 'בדיקת נגישות: ' + issues.join(' · ') + '.' : 'בדיקת נגישות בסיסית עברה ✓'), issues.length ? 'info' : 'ok');
    } catch (e) { state.busy = false; state.done = ''; await loadSites(); say(e.message || 'לא הצלחנו לאמת את הקישור. נסו שוב.', 'error'); }
  }
  async function remove(slug) {
    if (!confirm('להסיר את האתר מהאינטרנט? הקישור יפסיק לעבוד.')) return;
    const { error } = await auth().getClient().from('published_sites').delete().eq('slug', slug);
    if (error) { say('ההסרה נכשלה. נסה שוב.', 'error'); return; }
    await loadSites(); state.done = ''; say('האתר הוסר.', 'info');
  }
  async function copy(text) { try { await navigator.clipboard.writeText(text); say('הקישור הועתק.', 'ok'); } catch (_) { say(text, 'info'); } }

  // Two short screens: who the business is, then the policies and the publish button.
  const STEP_FIELDS = [['legalName','registration','address','contact','jurisdiction'], ['recipients','retention','terms','access']];
  const uncheck = () => { state.reviewed = false; const check = document.getElementById('nb-legal-check'); if (check) check.checked = false; };
  // One tap fills every EMPTY field from the saved business profile: known facts (name, contact, jurisdiction,
  // recipients) plus conservative starter drafts for retention/terms/accessibility. It never overwrites text the
  // owner already wrote, and it clears the "I verified" check so the owner re-reads before publishing.
  async function fillFromProfile() {
    const profile = window.NovaBuildAuth?.isIndependentBuild?.() || document.getElementById('siteNoBusiness')?.checked ? null : await auth().getBusinessProfile?.().catch(() => null);
    const known = window.NovaSiteLegal?.prefill?.(profile?.legal_details, profile, document.getElementById('siteAddress')?.value, heUI()) || {};
    const drafts = window.NovaSiteLegal?.starters?.(profile, heUI()) || {};
    for (const key of Object.keys(window.NovaSiteLegal?.fields || {})) {
      if (!String(state.legal[key] || '').trim()) state.legal[key] = known[key] || drafts[key] || '';
    }
    uncheck();
    say('מילאתי טיוטה מפרטי העסק. עברו עליה וודאו שהיא נכונה לעסק לפני פרסום.', 'info');
  }
  const fillBtn = () => el('button', { class: 'secondary pub-fill', type: 'button', text: '✦ מלא מפרטי העסק', onclick: fillFromProfile });
  function legalSteps(input) {
    const labels = window.NovaSiteLegal?.labels?.[heUI() ? 'he' : 'en'] || {}, step = state.step === 1 ? 1 : 0;
    const go = to => { state.step = to; state.msg = ''; render(); panel.querySelector('h4')?.focus(); panel.scrollIntoView({ block: 'start' }); };
    const fields = STEP_FIELDS[step].map(key => {
      const field = el('textarea', { rows: step ? '3' : '1', maxlength: '4000', 'aria-label': labels[key], oninput: e => { state.legal[key] = e.target.value; uncheck(); } });
      field.value = state.legal[key] || ''; return el('label', {}, labels[key], field);
    });
    const head = el('h4', { tabindex: '-1', text: step ? 'שלב 2 מתוך 2 · מדיניות ופרסום' : 'שלב 1 מתוך 2 · פרטי העסק' });
    if (!step) return [el('div', { class: 'pub-legal' }, head, el('p', { class: 'muted', text: 'הפרטים יופיעו באתר ויישמרו לפעם הבאה.' }), fillBtn(), fields,
      el('button', { class: 'primary', type: 'button', text: 'המשך', onclick: () => {
        const missing = window.NovaSiteLegal.missing(state.legal).filter(key => STEP_FIELDS[0].includes(key));
        if (missing.length) { say('חסר: ' + missing.map(key => labels[key]).join(', ') + '.', 'error'); return; } go(1);
      } }))];
    return [el('div', { class: 'pub-legal' }, head, el('p', { class: 'muted', text: 'מלאו מידע אמיתי. אין כאן אישור משפטי או אישור נגישות.' }), fillBtn(), fields,
      el('label', {}, el('input', { type: 'checkbox', checked: state.analytics, onchange: e => { state.analytics = e.target.checked; uncheck(); } }), ' למדוד כניסות ויציאות, רק אצל מבקרים שיסכימו.'),
      el('label', {}, el('input', { id: 'nb-legal-check', type: 'checkbox', checked: state.reviewed, onchange: e => state.reviewed = e.target.checked }), ' בדקתי את הפרטים והמדיניות, והם נכונים לעסק. אפשר לפרסם.')),
      el('div', { class: 'pub-row' }, el('span', { class: 'pub-prefix', dir: 'ltr', text: location.host + '/s/' }), input,
        el('button', { class: 'primary', type: 'button', disabled: state.busy, onclick: confirmPublish, text: 'קבל קישור' })),
      el('button', { class: 'secondary', type: 'button', text: 'חזרה לפרטי העסק', onclick: () => go(0) })];
  }

  function render() {
    panel.replaceChildren();
    const input = el('input', { value: state.slug, maxlength: '40', dir: 'ltr', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'כתובת האתר', oninput: e => { state.slug = e.target.value; } });
    panel.append(...[el('h3', { text: 'קבל קישור לאתר' }),
      el('p', { class: 'muted', text: 'ניצור קישור ציבורי בכתובת NovaBlink ונבדוק אותו ללא התחברות. חיבור דומיין אישי – בקרוב.' }),
      ...legalSteps(input),
      state.msg ? el('p', { class: 'pub-msg ' + state.kind, role: 'status', text: state.msg }) : null,
      state.done ? el('div', { class: 'pub-done' }, el('a', { href: link(state.done), target: '_blank', rel: 'noopener', dir: 'ltr', text: link(state.done) }), el('button', { class: 'secondary', type: 'button', onclick: () => copy(link(state.done)), text: 'העתק' }), el('a', {class:'secondary', href:'https://wa.me/?text='+encodeURIComponent(link(state.done)), target:'_blank',rel:'noopener',text:'שתף בוואטסאפ'}), el('a',{class:'secondary',href:link(state.done),target:'_blank',rel:'noopener',text:'פתח'})) : null,
      state.sites.length ? el('div', { class: 'pub-list' }, el('h4', { text: 'האתרים שלי' }), state.sites.map(s => el('div', { class: 'pub-item' },
        el('span', { class: 'muted', text: s.title }),
        el('p',{class:'fine-print',text:state.stats===null?'המדידה עדיין אינה זמינה.':(()=>{const a=state.stats.find(x=>x.slug===s.slug);return a?'30 ימים · כניסות בהסכמה: '+a.entries+' · יציאות שנמדדו: '+a.exits+' · זמן ממוצע משוער (שניות): '+a.avg_seconds:'אין נתוני מדידה זמינים';})()}),
        el('button', { class: 'secondary', type: 'button', onclick: async () => {
          state.done=''; say('בודק קישור ללא התחברות…');
          try { const r=await fetch(link(s.slug),{method:'HEAD',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)}); if (!r.ok || r.headers.get('X-Nova-Public-Site')!=='ready') throw new Error(); state.done=s.slug; say('הקישור הציבורי נפתח בהצלחה.','ok'); } catch (_) { say('הקישור אינו זמין כרגע. נסו שוב.','error'); }
        }, text: 'בדוק קישור' }),
        el('button', { class: 'secondary', type: 'button', title: 'מחליף את האתר החי בגרסה שבעורך עכשיו', onclick: () => { if (confirm('לעדכן את /s/' + s.slug + ' לגרסה שבעורך עכשיו?')) { state.slug = s.slug; confirmPublish(); } }, text: 'עדכן מהעורך' }),
        el('button', { class: 'secondary', type: 'button', onclick: () => remove(s.slug), text: 'הסר' })))) : null].filter(Boolean));
  }
  btn.addEventListener('click', async () => { await publish(); render(); });
})();
