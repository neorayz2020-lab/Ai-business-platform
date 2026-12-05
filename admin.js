/* NovaBuild AI: owner admin screen. Appears in the menu only for accounts listed in public.app_admins.
   All data comes from public.admin_overview(), which checks the admin list on the server — hiding the
   menu item is convenience, not security. Text is rendered with textContent only. */
(() => {
  const auth = () => window.NovaBuildAuth;
  const client = () => auth()?.getClient?.() || null;
  const user = () => auth()?.getCurrentUser?.() || null;
  let checkedFor = '', view = null, navBtn = null;

  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const when = d => { if (!d) return '—'; const t = new Date(d); return t.toLocaleDateString('he-IL') + ' ' + t.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); };
  const table = (heads, rows) => el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, heads.map(h => el('th', { text: h })))),
    el('tbody', {}, rows.length ? rows.map(r => el('tr', {}, r.map(c => el('td', {}, c)))) : el('tr', {}, el('td', { colspan: String(heads.length), text: 'אין נתונים עדיין' })))));

  function ensureView() {
    if (view) return;
    view = el('section', { class: 'view', id: 'view-admin' });
    document.getElementById('content')?.append(view);
    navBtn = el('button', { class: 'nav-item', type: 'button', 'data-view': 'admin', onclick: () => { if (typeof showView === 'function') showView('admin'); load(); } },
      el('span', { text: '⚙' }), ' ניהול המערכת');
    const nav = document.querySelector('.sidebar nav') || document.querySelector('.nav-more')?.parentElement;
    (document.querySelector('.nav-more') || nav)?.append(navBtn);
  }

  async function load() {
    view.replaceChildren(el('div', { class: 'page-heading' }, el('div', { class: 'eyebrow', text: 'ADMIN' }), el('h1', { text: 'ניהול המערכת' }), el('p', { class: 'muted', text: 'טוען נתונים…' })));
    const { data, error } = await client().rpc('admin_overview');
    if (error || !data) { view.querySelector('p').textContent = 'לא הצלחתי לטעון: ' + (error?.message || 'אין נתונים'); return; }
    const T = data.totals || {};
    const kpi = (label, value) => el('div', { class: 'panel admin-kpi' }, el('small', { class: 'muted', text: label }), el('strong', { text: String(value ?? 0) }));
    const usage = u => Object.entries(u.usage_today || {}).map(([k, v]) => ({ text: 'AI', research: 'מחקר', site: 'אתרים', image: 'תמונות' }[k] || k) + ' ' + v).join(' · ') || '—';
    view.replaceChildren(
      el('div', { class: 'page-heading' }, el('div', { class: 'eyebrow', text: 'ADMIN' }), el('h1', { text: 'ניהול המערכת' }),
        el('p', { class: 'muted', text: 'עודכן ' + when(data.generated_at) + ' · רק מנהלים רואים את הדף הזה.' }),
        el('button', { class: 'secondary', type: 'button', onclick: load, text: 'רענון' })),
      el('div', { class: 'admin-kpis' }, kpi('משתמשים', T.users), kpi('חדשים השבוע', T.users_7d), kpi('אתרים באוויר', T.published_sites), kpi('לידים', T.leads), kpi('לידים השבוע', T.leads_7d), kpi('שגיאות ב-24 שעות', T.errors_24h)),
      el('div', { class: 'panel' }, el('h3', { text: 'משתמשים' }),
        table(['מייל', 'נרשם', 'כניסה אחרונה', 'אתרים', 'לידים', 'שימוש היום', 'שימוש 30 יום'],
          (data.users || []).map(u => [u.email || '—', when(u.created_at), when(u.last_sign_in_at), String(u.sites), String(u.leads), usage(u), String(u.usage_30d)]))),
      el('div', { class: 'panel' }, el('h3', { text: 'אתרים שפורסמו' }),
        table(['אתר', 'כותרת', 'בעלים', 'עודכן'], (data.sites || []).map(s => [el('a', { href: '/s/' + s.slug, target: '_blank', rel: 'noopener', dir: 'ltr', text: '/s/' + s.slug }), s.title || '', s.owner || '', when(s.updated_at)]))),
      el('div', { class: 'panel' }, el('h3', { text: 'שגיאות אחרונות באפליקציה' }),
        table(['מתי', 'סוג', 'הודעה', 'איפה', 'משתמש'], (data.errors || []).map(e => [when(e.created_at), e.kind, e.message, (e.page || '') + ' ' + (e.source || ''), e.user_email || 'אורח'])))
    );
  }

  async function check() {
    const u = user(), c = client();
    if (!u || !c) { if (navBtn) navBtn.hidden = true; checkedFor = ''; return; }
    if (checkedFor === u.id) return;
    checkedFor = u.id;
    const { data, error } = await c.rpc('is_app_admin');
    if (error || data !== true) { if (navBtn) navBtn.hidden = true; return; }
    ensureView(); navBtn.hidden = false;
  }
  window.addEventListener('novabuild:subscription', check);
  window.addEventListener('novabuild:business-profile', check);
  setTimeout(check, 1500); setTimeout(check, 5000);
})();
