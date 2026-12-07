/* NovaBuild AI: owner admin screen. Appears in the menu only for accounts listed in public.app_admins.
   Data comes from public.admin_overview(); actions go through admin_* database functions and the admin-user
   Edge Function. Every one of them checks the admin list on the server — hiding the menu item is convenience,
   not security. Text is rendered with textContent only. Lead names/contacts are never shown here (counts only). */
(() => {
  const auth = () => window.NovaBuildAuth;
  const client = () => auth()?.getClient?.() || null;
  const user = () => auth()?.getCurrentUser?.() || null;
  let checkedFor = '', view = null, navBtn = null, data = null, tab = 'overview', query = '', flash = '';

  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const when = d => { if (!d) return '—'; const t = new Date(d); return t.toLocaleDateString('he-IL') + ' ' + t.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); };
  const day = d => d ? new Date(d).toLocaleDateString('he-IL') : '—';
  const table = (heads, rows) => el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, heads.map(h => el('th', { text: h })))),
    el('tbody', {}, rows.length ? rows.map(r => el('tr', {}, r.map(c => el('td', {}, c)))) : el('tr', {}, el('td', { colspan: String(heads.length), text: 'אין נתונים עדיין' })))));
  const badge = (text, kind) => el('span', { class: 'admin-badge' + (kind ? ' ' + kind : ''), text });
  const KIND = { text: 'AI', research: 'מחקר', site: 'אתרים', image: 'תמונות' };
  const PLAN = { pro: 'Pro', business_ai: 'Business AI' };
  const STATUS = { planned: 'מתוכנן', queued: 'בתור', running: 'רץ', paused: 'מושהה', completed: 'הושלם', failed: 'נכשל', cancelled: 'בוטל', active: 'פעיל', past_due: 'באיחור', expired: 'פג' };
  const ACTION = { user_block: 'חסימת משתמש', user_unblock: 'שחרור משתמש', quota_reset: 'איפוס מכסה', plan_grant: 'מתן מנוי', plan_remove: 'ביטול מנוי ידני', site_unpublish: 'הורדת אתר', site_publish: 'החזרת אתר' };

  // A button that needs a second tap to run (no browser dialogs).
  function confirmButton(label, confirmLabel, run, cls = 'secondary') {
    let armed = false, timer = 0;
    const b = el('button', { class: cls + ' admin-action', type: 'button', text: label });
    b.addEventListener('click', async () => {
      if (!armed) { armed = true; b.textContent = confirmLabel; b.classList.add('armed'); timer = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 4000); return; }
      clearTimeout(timer); b.disabled = true; b.textContent = '…';
      try { flash = await run() || 'בוצע.'; } catch (e) { flash = 'שגיאה: ' + (e?.message || 'הפעולה נכשלה'); }
      await load();
    });
    return b;
  }
  async function rpc(name, args) {
    const { data: r, error } = await client().rpc(name, args);
    if (error) throw new Error(error.message);
    return r;
  }
  async function blockUser(id, block) {
    const { data: r, error } = await client().functions.invoke('admin-user', { body: { user_id: id, action: block ? 'block' : 'unblock' } });
    if (error || !r?.ok) {
      let m = error?.message || 'הפעולה נכשלה';
      try { const b = await error?.context?.json?.(); if (b?.error) m = b.error; } catch (_) {}
      throw new Error(m);
    }
    return block ? 'המשתמש נחסם.' : 'החסימה הוסרה.';
  }

  // The system check panel (system-check.js) lives in the admin screen only.
  const sysPanel = document.getElementById('systemCheckPanel');
  sysPanel?.remove();
  function ensureView() {
    if (view) return;
    view = el('section', { class: 'view', id: 'view-admin' });
    document.getElementById('content')?.append(view);
    navBtn = el('button', { class: 'nav-item', type: 'button', 'data-view': 'admin', onclick: () => { if (typeof showView === 'function') showView('admin'); load(); } },
      el('span', { text: '⚙' }), ' ניהול המערכת');
    const nav = document.querySelector('.sidebar nav') || document.querySelector('.nav-more')?.parentElement;
    (document.querySelector('.nav-more') || nav)?.append(navBtn);
  }

  const heading = sub => el('div', { class: 'page-heading' }, el('div', { class: 'eyebrow', text: 'ADMIN' }), el('h1', { text: 'ניהול המערכת' }),
    el('p', { class: 'muted', text: sub }), el('button', { class: 'secondary', type: 'button', onclick: load, text: 'רענון' }));

  async function load() {
    if (!view) return;
    if (!data) view.replaceChildren(heading('טוען נתונים…'));
    try { data = await rpc('admin_overview'); } catch (e) { view.replaceChildren(heading('לא הצלחתי לטעון: ' + e.message)); return; }
    render();
  }

  function render() {
    const TABS = [['overview', 'סקירה'], ['users', 'משתמשים'], ['sites', 'אתרים ובוטים'], ['ai', 'שימוש ב-AI'], ['money', 'מנויים ולידים'], ['log', 'יומן ושגיאות'], ['system', 'בדיקת מערכת']];
    const tabs = el('div', { class: 'admin-tabs', role: 'tablist' }, TABS.map(([k, label]) =>
      el('button', { type: 'button', role: 'tab', class: 'admin-tab' + (tab === k ? ' active' : ''), 'aria-selected': String(tab === k), text: label, onclick: () => { tab = k; render(); } })));
    const note = flash ? el('div', { class: 'panel admin-flash', role: 'status', text: flash }) : null;
    flash = '';
    const body = { overview, users, sites, ai, money, log, system }[tab]();
    view.replaceChildren(...[heading('עודכן ' + when(data.generated_at) + ' · רק מנהלים רואים את הדף הזה.'), tabs, note, body].filter(Boolean));
  }

  function system() {
    if (!sysPanel) return el('div', { class: 'panel', text: 'בדיקת המערכת לא נטענה.' });
    sysPanel.hidden = false; sysPanel.classList.remove('hidden');
    return sysPanel;
  }

  function overview() {
    const T = data.totals || {};
    const kpi = (label, value, go) => el('button', { type: 'button', class: 'panel admin-kpi', onclick: go ? () => { tab = go; render(); } : null },
      el('small', { class: 'muted', text: label }), el('strong', { text: String(value ?? 0) }));
    return el('div', {},
      el('div', { class: 'admin-kpis' },
        kpi('משתמשים', T.users, 'users'), kpi('חדשים השבוע', T.users_7d, 'users'), kpi('חסומים', T.blocked, 'users'),
        kpi('אתרים באוויר', T.published_sites, 'sites'), kpi('בוטים', T.agents, 'sites'), kpi('בוטים פעילים עכשיו', T.agents_active, 'sites'),
        kpi('בקשות AI היום', T.ai_today, 'ai'), kpi('מנויים פעילים', T.subscriptions_active, 'money'),
        kpi('לידים', T.leads, 'money'), kpi('לידים השבוע', T.leads_7d, 'money'), kpi('שגיאות ב-24 שעות', T.errors_24h, 'log'), kpi('בדיקת מערכת', '▶', 'system')),
      el('div', { class: 'panel' }, el('h3', { text: 'שימוש ב-AI ב-30 הימים האחרונים' }), usageChart()));
  }

  function users() {
    const q = query.trim().toLowerCase();
    const list = (data.users || []).filter(u => !q || (u.email || '').toLowerCase().includes(q));
    const usage = u => Object.entries(u.usage_today || {}).map(([k, v]) => (KIND[k] || k) + ' ' + v).join(' · ') || '—';
    const search = el('input', { type: 'search', class: 'admin-search', placeholder: 'חיפוש לפי מייל…', value: query, 'aria-label': 'חיפוש משתמש לפי מייל' });
    search.addEventListener('input', () => { query = search.value; const pos = search.selectionStart; render(); const s = view.querySelector('.admin-search'); s?.focus(); s?.setSelectionRange(pos, pos); });
    const planPicker = u => {
      const sel = el('select', { 'aria-label': 'מנוי עבור ' + (u.email || '') },
        el('option', { value: 'pro', text: 'Pro ל-30 יום' }), el('option', { value: 'business_ai', text: 'Business AI ל-30 יום' }), el('option', { value: '', text: 'ביטול מנוי ידני' }));
      return el('span', { class: 'admin-inline' }, sel, confirmButton('החל', 'לאשר?', async () => {
        await rpc('admin_set_subscription', { p_user_id: u.id, p_plan_key: sel.value || null, p_days: 30 });
        return sel.value ? 'המנוי ניתן ל-' + u.email + ' ל-30 יום.' : 'המנוי הידני בוטל.';
      }));
    };
    const stat = (label, value) => el('span', { class: 'admin-stat' }, el('small', { class: 'muted', text: label }), el('b', { text: String(value ?? 0) }));
    const cards = list.map(u => el('div', { class: 'admin-user' },
      el('div', { class: 'admin-user-head' }, el('strong', { dir: 'ltr', text: u.email || '—' }),
        u.is_admin ? badge('מנהל', 'info') : null, u.blocked ? badge('חסום', 'bad') : null, u.plan ? badge(PLAN[u.plan] || u.plan, 'good') : null),
      el('p', { class: 'fine-print', text: 'נרשם ' + day(u.created_at) + ' · כניסה אחרונה ' + when(u.last_sign_in_at) }),
      el('div', { class: 'admin-stats' }, stat('אתרים', u.sites), stat('בוטים', u.agents), stat('לידים', u.leads), stat('AI 30 יום', u.usage_30d)),
      el('p', { class: 'fine-print', text: 'AI היום: ' + usage(u) }),
      el('div', { class: 'admin-actions' },
        u.is_admin ? null : u.blocked
          ? confirmButton('שחרור', 'לשחרר?', () => blockUser(u.id, false))
          : confirmButton('חסימה', 'לחסום?', () => blockUser(u.id, true), 'danger-button'),
        confirmButton('איפוס מכסה', 'לאפס?', async () => { await rpc('admin_reset_quota', { p_user_id: u.id }); return 'המכסה היומית של ' + u.email + ' אופסה.'; }),
        planPicker(u))));
    return el('div', { class: 'panel' }, el('h3', { text: 'משתמשים (' + list.length + ')' }), search,
      el('p', { class: 'fine-print', text: 'חסימה מונעת כניסה לחשבון (חיבור פתוח נסגר תוך כשעה). האתרים של המשתמש נשארים באוויר — אפשר להוריד אותם בלשונית "אתרים ובוטים".' }),
      el('div', { class: 'admin-users' }, cards.length ? cards : el('p', { class: 'muted', text: 'לא נמצאו משתמשים.' })));
  }

  function sites() {
    const siteRows = (data.sites || []).map(s => [
      el('a', { href: '/s/' + s.slug, target: '_blank', rel: 'noopener', dir: 'ltr', text: '/s/' + s.slug }), s.title || '', el('span', { dir: 'ltr', text: s.owner || '' }),
      s.published ? badge('באוויר', 'good') : badge('לא מפורסם', 'bad'), when(s.updated_at),
      s.published
        ? confirmButton('הורד מהאוויר', 'להוריד?', async () => { await rpc('admin_set_site_published', { p_site_id: s.id, p_published: false }); return 'האתר /s/' + s.slug + ' הורד מהאוויר.'; }, 'danger-button')
        : confirmButton('החזר לאוויר', 'להחזיר?', async () => { await rpc('admin_set_site_published', { p_site_id: s.id, p_published: true }); return 'האתר /s/' + s.slug + ' חזר לאוויר.'; })
    ]);
    const agentRows = (data.agents || []).map(a => [when(a.created_at), el('span', { dir: 'ltr', text: a.owner || '' }), a.goal || '', STATUS[a.status] || a.status]);
    return el('div', {},
      el('div', { class: 'panel' }, el('h3', { text: 'אתרים' }),
        el('p', { class: 'fine-print', text: 'בעל האתר יכול לפרסם אותו מחדש מהחשבון שלו. כדי למנוע את זה, חסום גם את המשתמש.' }),
        table(['אתר', 'כותרת', 'בעלים', 'מצב', 'עודכן', 'פעולה'], siteRows)),
      el('div', { class: 'panel' }, el('h3', { text: 'בוטים וסוכנים אחרונים' }), table(['נוצר', 'לקוח', 'משימה', 'מצב'], agentRows)));
  }

  function usageChart() {
    const days = data.usage_daily || [];
    if (!days.length) return el('p', { class: 'muted', text: 'אין עדיין שימוש ב-30 הימים האחרונים.' });
    const kinds = ['text', 'research', 'site', 'image'];
    const total = d => kinds.reduce((s, k) => s + Number(d.kinds?.[k] || 0), 0);
    const max = Math.max(1, ...days.map(total));
    return el('div', {},
      el('div', { class: 'admin-chart', role: 'img', 'aria-label': 'גרף שימוש יומי ב-AI' }, days.map(d =>
        el('div', { class: 'admin-bar', title: day(d.day) + ': ' + kinds.map(k => KIND[k] + ' ' + (d.kinds?.[k] || 0)).join(', ') },
          kinds.map(k => d.kinds?.[k] ? el('span', { class: 'seg k-' + k, style: 'height:' + (100 * d.kinds[k] / max).toFixed(1) + '%' }) : null)))),
      el('div', { class: 'admin-legend' }, kinds.map(k => el('span', {}, el('i', { class: 'k-' + k }), KIND[k]))));
  }

  function ai() {
    const P = data.providers_30d || {};
    const names = { gemini: 'Gemini (ראשי)', cloudflare: 'Cloudflare (גיבוי)', claude: 'Claude (גיבוי)' };
    const sum = Object.values(P).reduce((s, v) => s + Number(v), 0);
    const totals = {}; (data.usage_daily || []).forEach(d => Object.entries(d.kinds || {}).forEach(([k, v]) => { totals[k] = (totals[k] || 0) + Number(v); }));
    const top = [...(data.users || [])].sort((a, b) => b.usage_30d - a.usage_30d).filter(u => u.usage_30d > 0).slice(0, 10);
    return el('div', {},
      el('div', { class: 'panel' }, el('h3', { text: 'שימוש יומי (30 יום)' }), usageChart(),
        el('p', { class: 'muted', text: Object.keys(KIND).map(k => KIND[k] + ': ' + (totals[k] || 0)).join(' · ') })),
      el('div', { class: 'panel' }, el('h3', { text: 'איזה מנוע ענה (30 יום)' }),
        sum ? Object.keys(names).map(p => { const v = Number(P[p] || 0), pct = Math.round(100 * v / sum);
          return el('div', { class: 'admin-meter' }, el('span', { text: names[p] }), el('div', { class: 'track' }, el('i', { style: 'width:' + pct + '%' })), el('b', { text: v + ' (' + pct + '%)' })); })
          : el('p', { class: 'muted', text: 'עוד אין נתונים. הספירה מתחילה אחרי שהעדכון יעלה לשרת.' }),
        el('p', { class: 'fine-print', text: 'אם Cloudflare או Claude עונים הרבה, כנראה ש-Gemini נתקע במכסה או בתקלה.' })),
      el('div', { class: 'panel' }, el('h3', { text: 'המשתמשים הפעילים ביותר (30 יום)' }),
        table(['מייל', 'בקשות'], top.map(u => [el('span', { dir: 'ltr', text: u.email || '' }), String(u.usage_30d)]))));
  }

  function money() {
    const subs = (data.subscriptions || []).map(s => [el('span', { dir: 'ltr', text: s.email || '' }), PLAN[s.plan_key] || s.plan_key,
      s.status === 'active' && (!s.current_period_end || new Date(s.current_period_end) > new Date()) ? badge('פעיל', 'good') : badge(STATUS[s.status] || s.status),
      day(s.current_period_end), s.provider === 'manual' ? 'ידני' : (s.provider || '—'), day(s.created_at)]);
    const leads = (data.leads_by_business || []).map(l => [el('span', { dir: 'ltr', text: l.email || '' }), String(l.total), String(l.new), String(l.in_progress), String(l.won), String(l.lost), day(l.last_lead_at)]);
    return el('div', {},
      el('div', { class: 'panel' }, el('h3', { text: 'מנויים' }),
        el('p', { class: 'fine-print', text: 'עוד אין חברת סליקה מחוברת. אפשר לתת מנוי ידני (למשל ללקוחות פיילוט) מלשונית "משתמשים".' }),
        table(['לקוח', 'מסלול', 'מצב', 'בתוקף עד', 'מקור', 'נוצר'], subs)),
      el('div', { class: 'panel' }, el('h3', { text: 'לידים לפי עסק' }),
        el('p', { class: 'fine-print', text: 'מוצגות רק כמויות. שמות ופרטי קשר של הלידים שייכים לכל עסק ונשארים פרטיים.' }),
        table(['עסק', 'סה"כ', 'חדשים', 'בטיפול', 'נסגרו', 'אבדו', 'ליד אחרון'], leads)));
  }

  function log() {
    return el('div', {},
      el('div', { class: 'panel' }, el('h3', { text: 'פעולות ניהול אחרונות' }),
        table(['מתי', 'פעולה', 'על מי', 'מנהל'], (data.actions || []).map(a => [when(a.created_at), ACTION[a.action] || a.action, el('span', { dir: 'ltr', text: a.target || '' }), el('span', { dir: 'ltr', text: a.admin_email || '' })]))),
      el('div', { class: 'panel' }, el('h3', { text: 'שגיאות אחרונות באפליקציה' }),
        table(['מתי', 'סוג', 'הודעה', 'איפה', 'משתמש'], (data.errors || []).map(e => [when(e.created_at), e.kind, e.message, (e.page || '') + ' ' + (e.source || ''), e.user_email || 'אורח']))));
  }

  async function check() {
    const u = user(), c = client();
    if (!u || !c) { if (navBtn) navBtn.hidden = true; checkedFor = ''; return; }
    if (checkedFor === u.id) return;
    checkedFor = u.id;
    const { data: ok, error } = await c.rpc('is_app_admin');
    if (error || ok !== true) { if (navBtn) navBtn.hidden = true; return; }
    ensureView(); navBtn.hidden = false;
  }
  window.addEventListener('novabuild:subscription', check);
  window.addEventListener('novabuild:business-profile', check);
  setTimeout(check, 1500); setTimeout(check, 5000);
})();
