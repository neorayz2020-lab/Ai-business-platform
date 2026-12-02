/* NovaBuild AI: home dashboard. Shows REAL numbers from the signed-in user's own `leads` and `ad_metrics` tables only.
   Signed out or no data: empty charts with an explanation (never invented figures). Text via textContent only. */
(() => {
  const mount = document.getElementById('homeDash');
  if (!mount) return;
  const NS = 'http://www.w3.org/2000/svg';
  const lang = () => window.NovaBuildI18n?.getLanguage?.() || 'he';
  const t = (he, en) => (lang() === 'en' ? en : he);
  const auth = () => window.NovaBuildAuth;
  const go = v => document.querySelector('.nav-item[data-view="' + v + '"]')?.click();
  const NETWORKS = [
    ['instagram', 'Instagram', '#c9a45c'], ['facebook', 'Facebook', '#4f6fb5'], ['tiktok', 'TikTok', '#2b3a55'], ['x', 'X', '#6b7686'],
    ['snapchat', 'Snapchat', '#d9bf6a'], ['whatsapp', 'WhatsApp', '#3f9b7a'], ['linkedin', 'LinkedIn', '#2f6aa3'], ['youtube', 'YouTube', '#b5524a'],
    ['google', 'Google', '#7f8fb0'], ['website', t('האתר', 'Website'), '#8a6f2f']
  ];
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach(c => c != null && c !== false && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  };
  const sv = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v); if (text != null) n.textContent = text; return n; };
  const state = { signedIn: false, leads: [], metrics: [], error: '', loading: false };
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

  async function load() {
    const c = auth()?.getClient?.(), u = auth()?.getCurrentUser?.();
    state.signedIn = Boolean(c && u); state.error = '';
    if (!state.signedIn) { state.leads = []; state.metrics = []; render(); return; }
    state.loading = true; render();
    try {
      const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      const [l, m] = await Promise.all([
        c.from('leads').select('source,stage,value,created_at').order('created_at', { ascending: false }).limit(1000),
        c.from('ad_metrics').select('spend,leads,metric_date').gte('metric_date', since).limit(500)]);
      if (l.error || m.error) throw new Error((l.error || m.error).message);
      state.leads = l.data || []; state.metrics = m.data || [];
    } catch (_) { state.error = t('לא הצלחתי לטעון את הנתונים. נסה לרענן.', 'Could not load your data. Try refreshing.'); }
    state.loading = false; render();
  }

  function dayChart() {
    const days = 14, now = new Date(); now.setHours(0, 0, 0, 0);
    const counts = Array.from({ length: days }, () => 0);
    state.leads.forEach(l => { const d = new Date(l.created_at); d.setHours(0, 0, 0, 0); const i = days - 1 - Math.round((now - d) / 86400000); if (i >= 0 && i < days) counts[i]++; });
    const max = Math.max(1, ...counts), W = 360, H = 150, bw = W / days;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + (H + 22), class: 'hd-svg', role: 'img', 'aria-label': t('לידים ב-14 הימים האחרונים', 'Leads in the last 14 days') });
    [0.5, 1].forEach(f => svg.append(sv('line', { x1: 0, x2: W, y1: H - H * f * 0.9, y2: H - H * f * 0.9, class: 'hd-grid' })));
    counts.forEach((n, i) => {
      const h = n ? Math.max(5, n / max * H * 0.9) : 2;
      svg.append(sv('rect', { x: i * bw + 3, y: H - h, width: bw - 6, height: h, rx: 4, class: n ? 'hd-bar' : 'hd-bar zero' }));
      if (n) svg.append(sv('text', { x: i * bw + bw / 2, y: H - h - 4, 'text-anchor': 'middle', class: 'hd-val' }, String(n)));
      if (i % 3 === 0 || i === days - 1) { const d = new Date(now); d.setDate(d.getDate() - (days - 1 - i)); svg.append(sv('text', { x: i * bw + bw / 2, y: H + 15, 'text-anchor': 'middle', class: 'hd-axis' }, d.getDate() + '/' + (d.getMonth() + 1))); }
    });
    return svg;
  }

  function networkChart() {
    const counts = {}; state.leads.forEach(l => { const k = String(l.source || 'other').toLowerCase(); counts[k] = (counts[k] || 0) + 1; });
    const rows = NETWORKS.map(([k, label, color]) => ({ k, label, color, n: counts[k] || 0 }));
    const known = new Set(NETWORKS.map(n => n[0]));
    const other = Object.entries(counts).filter(([k]) => !known.has(k)).reduce((s, [, n]) => s + n, 0);
    if (other) rows.push({ k: 'other', label: t('אחר / המלצה', 'Other / referral'), color: '#9aa4b5', n: other });
    rows.sort((a, b) => b.n - a.n);
    const max = Math.max(1, rows[0].n);
    const box = el('div', { class: 'hd-nets' });
    rows.forEach((r, i) => box.append(el('div', { class: 'hd-net' + (i === 0 && r.n ? ' top' : '') },
      el('span', { class: 'hd-net-name', text: r.label }),
      el('div', { class: 'hd-net-track' }, el('i', { style: 'width:' + (r.n ? Math.max(5, r.n / max * 100) : 0) + '%;background:' + r.color })),
      el('b', { text: String(r.n) }))));
    return { box, top: rows[0].n ? rows[0] : null };
  }

  function render() {
    mount.replaceChildren(); mount.hidden = !state.signedIn;
    const now = Date.now(), L = state.leads;
    const week = L.filter(l => now - new Date(l.created_at).getTime() <= 7 * 86400000).length;
    const won = L.filter(l => l.stage === 'won').length;
    const spend = state.metrics.reduce((s, m) => s + num(m.spend), 0);
    const conv = L.length ? Math.round(won / L.length * 100) + '%' : '—';
    const kp = (label, value) => el('div', { class: 'hd-kpi' }, el('span', { text: label }), el('strong', { text: value }));
    const net = networkChart();
    const parts = [
      el('div', { class: 'hd-head' }, el('div', {}, el('h3', { text: t('המדדים של העסק שלך', 'Your business at a glance') }), el('p', { class: 'muted', text: t('נתונים אמיתיים מהלידים שהוספת. שום דבר לא מומצא.', 'Real numbers from the leads you saved. Nothing is made up.') })),
        el('button', { class: 'secondary', type: 'button', onclick: () => go('crm'), text: t('+ הוסף ליד', '+ Add lead') })),
      el('div', { class: 'hd-kpis' }, kp(t('סה״כ לידים', 'Total leads'), String(L.length)), kp(t('השבוע', 'This week'), String(week)), kp(t('אחוז סגירה', 'Close rate'), conv), kp(t('הוצאת פרסום (30 יום)', 'Ad spend (30d)'), spend ? '₪' + spend.toLocaleString('he-IL') : '—')),
      el('div', { class: 'hd-charts' },
        el('div', { class: 'hd-card' }, el('h4', { text: t('לידים ב-14 הימים האחרונים', 'Leads, last 14 days') }), dayChart()),
        el('div', { class: 'hd-card' }, el('h4', { text: t('מאיפה מגיעים הלידים? (כל הרשתות)', 'Where do leads come from? (all networks)') }), net.box,
          net.top ? el('p', { class: 'hd-top', text: t('הרשת המובילה: ', 'Top network: ') + net.top.label + ' (' + net.top.n + ')' }) : null)),
      state.error ? el('p', { class: 'hd-note error', text: state.error }) : null,
      !state.signedIn ? el('p', { class: 'hd-note', text: t('התחבר כדי לראות את הנתונים האמיתיים של העסק שלך.', 'Sign in to see your real business data.') })
        : (!L.length && !state.loading ? el('p', { class: 'hd-note', text: t('עדיין אין לידים. הוסף ליד ראשון (ובחר מאיפה הגיע) והגרפים יתמלאו.', 'No leads yet. Add your first lead (and where it came from) and the charts will fill in.') }) : null)];
    mount.append(...parts.filter(Boolean));
  }

  render(); load();
  ['novabuild:subscription', 'novabuild:business-profile'].forEach(e => window.addEventListener(e, load));
  window.addEventListener('novabuild:language', render);
  let last = null; setInterval(() => { const id = auth()?.getCurrentUser?.()?.id || null; if (id !== last) { last = id; load(); } }, 1500);
  document.querySelector('.nav-item[data-view="overview"]')?.addEventListener('click', () => { if (state.signedIn) load(); });
})();
