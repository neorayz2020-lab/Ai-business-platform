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
  // Open an existing connect panel (external site in the builder, external store in the store screen).
  const openExternal = (v, panelId) => { go(v); setTimeout(() => { const d = document.getElementById(panelId); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }, 160); };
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
  const state = { signedIn: false, leads: [], metrics: [], sites: [], siteStats: [], storeStats: [], profile: null, store: null, products: [], external: [], extStore: null, error: '', loading: false, updated: null };
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

  async function load() {
    const c = auth()?.getClient?.(), u = auth()?.getCurrentUser?.();
    state.signedIn = Boolean(c && u); state.error = '';
    if (!state.signedIn) { state.leads = []; state.metrics = []; state.external = []; render(); return; }
    state.loading = true; render();
    try {
      const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      const [l, m, ps, sm, st, bp, es] = await Promise.all([
        c.from('leads').select('id,name,contact,source,stage,value,created_at,updated_at').order('created_at', { ascending: false }).limit(1000),
        c.from('ad_metrics').select('spend,leads,metric_date').gte('metric_date', since).limit(500),
        c.from('published_sites').select('slug,title,updated_at').order('updated_at', { ascending: false }).limit(10),
        Promise.resolve(c.rpc('get_my_site_measurement')).catch(() => ({})),
        Promise.resolve(c.rpc('get_my_store_stats', { p_days: 30 })).catch(() => ({})),
        Promise.resolve(c.from('business_profiles').select('business_name,description,services,public_phone,whatsapp_phone,instagram_url,logo_url,image_urls,legal_details').eq('user_id', u.id).maybeSingle()).catch(() => ({})),
        Promise.resolve(c.from('ecommerce_stores').select('id,status,name,category,description').eq('owner_id', u.id).limit(1).maybeSingle()).catch(() => ({}))]);
      if (l.error || m.error) throw new Error((l.error || m.error).message);
      state.leads = l.data || []; state.metrics = m.data || []; state.sites = ps.error ? [] : (ps.data || []);
      state.siteStats = (sm && !sm.error && Array.isArray(sm.data)) ? sm.data : [];
      state.storeStats = (st && !st.error && Array.isArray(st.data?.stores)) ? st.data.stores : [];
      state.profile = bp && !bp.error ? (bp.data || null) : null;
      state.store = es && !es.error ? (es.data || null) : null;
      if (state.store?.id) {
        const pr = await Promise.resolve(c.from('ecommerce_products').select('id,image_url,images').eq('store_id', state.store.id).limit(300)).catch(() => ({}));
        state.products = pr && !pr.error ? (pr.data || []) : [];
      } else state.products = [];
      state.updated = new Date();
    } catch (_) { state.error = t('לא הצלחתי לטעון את הנתונים. נסה לרענן.', 'Could not load your data. Try refreshing.'); }
    state.loading = false; render();
    loadExternal();
  }

  // Progressive, non-blocking: external sites/stores (built elsewhere and connected via a tracking snippet,
  // e.g. an existing Shopify or custom store) come from the external-connections API. If it is unavailable
  // or fails, the dashboard is unaffected — we just show nothing extra.
  async function loadExternal() {
    if (!state.signedIn || typeof window.NovaExternalCall !== 'function') {
      if (state.external.length || state.extStore) { state.external = []; state.extStore = null; render(); }
      return;
    }
    try {
      const res = await window.NovaExternalCall({ action: 'list' });
      const sites = Array.isArray(res?.sites) ? res.sites : [];
      state.external = sites.map(s => {
        let host = ''; try { host = new URL(s.origin).host.replace(/^www\./, ''); } catch (_) { host = String(s.origin || ''); }
        const isStore = s.settings?.commerce === true;
        // "measuring" = snippet verified AND the owner turned measurement on. A store can be connected
        // (verified) but not measuring — then it collects nothing, which is the usual reason for all-zeros.
        return { host, isStore, verified: Boolean(s.verified_at), measuring: Boolean(s.verified_at && s.settings?.analytics && s.settings?.commerce) };
      });
      render();
      // Pull the real numbers from a measuring external store so its data flows into the dashboard.
      if (typeof window.NovaExternalStoreSummary === 'function' && state.external.some(x => x.isStore && x.measuring)) {
        try { const sum = await window.NovaExternalStoreSummary(); state.extStore = (sum && sum.measuring && sum.stats) ? { host: sum.host, stats: sum.stats } : null; render(); } catch (_) { }
      } else if (state.extStore) { state.extStore = null; render(); }
    } catch (_) { /* never block the dashboard on the external API */ }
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

  // ---- Today: what needs attention right now (real leads only) ----
  const phoneDigits = c => { const d = String(c || '').replace(/[\s().-]/g, '').replace(/^\+/, ''); return /^\d{9,15}$/.test(d) ? d.replace(/^0(?=5\d{8}$)/, '972') : ''; };
  function todayCard() {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const today = state.leads.filter(l => new Date(l.created_at) >= start);
    const waiting = state.leads.filter(l => l.stage === 'new' && Date.now() - new Date(l.created_at).getTime() > 24 * 3600000);
    const hour = new Date().getHours();
    const hello = hour < 12 ? t('בוקר טוב', 'Good morning') : hour < 18 ? t('צהריים טובים', 'Good afternoon') : t('ערב טוב', 'Good evening');
    const name = auth()?.getBusinessProfileCached?.()?.business_name || '';
    const item = (icon, label, value, view, warn) => el('button', { type: 'button', class: 'hd-today-item' + (warn ? ' warn' : ''), onclick: () => go(view) },
      el('span', { class: 'hd-ti-icon', text: icon }), el('div', {}, el('strong', { text: String(value) }), el('small', { text: label })));
    const urgent = waiting.slice(0, 3).map(l => {
      const wa = phoneDigits(l.contact);
      return el('li', {}, el('div', {}, el('b', { text: l.name }), el('small', { text: (h => h < 48 ? t('מחכה ' + h + ' שעות', 'Waiting ' + h + ' hours') : t('מחכה ' + Math.floor(h / 24) + ' ימים', 'Waiting ' + Math.floor(h / 24) + ' days'))(Math.floor((Date.now() - new Date(l.created_at)) / 3600000)) })),
        wa ? el('a', { class: 'hd-wa', href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(t('היי ' + l.name + ', ', 'Hi ' + l.name + ', ')), target: '_blank', rel: 'noopener', text: t('לענות', 'Reply') }) : null);
    });
    return el('div', { class: 'hd-today' },
      el('div', { class: 'hd-today-head' }, el('h3', { text: hello + (name ? ', ' + name : '') }),
        el('span', { class: 'hd-live' }, el('i'), t('מתעדכן חי', 'Live'), state.updated ? ' · ' + state.updated.toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'he-IL', { hour: '2-digit', minute: '2-digit' }) : '')),
      el('div', { class: 'hd-today-grid' },
        item('✦', t('לידים היום', 'Leads today'), today.length, 'crm'),
        item('⏳', t('מחכים לתשובה', 'Waiting for reply'), waiting.length, 'crm', waiting.length > 0),
        item('🌐', t('אתרים באוויר', 'Live websites'), state.sites.length, 'builder'),
        item('◈', t('קמפיינים', 'Campaigns'), state.metrics.length ? new Set(state.metrics.map(m => m.metric_date)).size + t(' ימי נתונים', ' days of data') : '—', 'promote')),
      urgent.length ? el('div', { class: 'hd-urgent' }, el('h4', { text: t('כדאי לחזור אליהם עכשיו', 'Get back to them now') }), el('ul', {}, urgent)) : null);
  }

  // ---- Live sales chart: value of won deals (real numbers the owner entered), last 30 days ----
  function salesChart() {
    const days = 30, now = new Date(); now.setHours(0, 0, 0, 0);
    const daily = Array.from({ length: days }, () => 0), leadsDaily = Array.from({ length: days }, () => 0);
    state.leads.forEach(l => {
      const idx = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return days - 1 - Math.round((now - x) / 86400000); };
      const li = idx(l.created_at); if (li >= 0 && li < days) leadsDaily[li]++;
      if (l.stage === 'won' && num(l.value) > 0) { const wi = idx(l.updated_at || l.created_at); if (wi >= 0 && wi < days) daily[wi] += num(l.value); }
    });
    let run = 0; const cum = daily.map(v => (run += v));
    const total = run, W = 360, H = 140, P = 6;
    const max = Math.max(1, ...cum), lmax = Math.max(1, ...leadsDaily);
    const x = i => P + i * (W - 2 * P) / (days - 1), y = v => H - 8 - v / max * (H - 26);
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + (H + 18), class: 'hd-svg hd-line', role: 'img', 'aria-label': t('מכירות ב-30 הימים האחרונים', 'Sales in the last 30 days') });
    const defs = sv('defs'); const g = sv('linearGradient', { id: 'hdArea', x1: 0, y1: 0, x2: 0, y2: 1 });
    g.append(sv('stop', { offset: '0', 'stop-color': '#d4af6a', 'stop-opacity': '.45' }), sv('stop', { offset: '1', 'stop-color': '#d4af6a', 'stop-opacity': '0' }));
    defs.append(g); svg.append(defs);
    [0.25, 0.5, 0.75].forEach(f => svg.append(sv('line', { x1: 0, x2: W, y1: y(max * f), y2: y(max * f), class: 'hd-grid' })));
    leadsDaily.forEach((n, i) => { if (n) svg.append(sv('rect', { x: x(i) - 3, y: H - 8 - n / lmax * 34, width: 6, height: n / lmax * 34, rx: 2, class: 'hd-leadbar' })); });
    const pts = cum.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1));
    svg.append(sv('path', { d: 'M' + pts.join(' L') + ' L' + x(days - 1) + ',' + (H - 8) + ' L' + x(0) + ',' + (H - 8) + ' Z', fill: 'url(#hdArea)' }));
    svg.append(sv('path', { d: 'M' + pts.join(' L'), class: 'hd-path' }));
    svg.append(sv('circle', { cx: x(days - 1), cy: y(cum[days - 1]), r: 4.5, class: 'hd-dot' }));
    [0, 10, 20, 29].forEach(i => { const d = new Date(now); d.setDate(d.getDate() - (days - 1 - i)); svg.append(sv('text', { x: x(i), y: H + 12, 'text-anchor': i === 0 ? 'start' : i === 29 ? 'end' : 'middle', class: 'hd-axis' }, d.getDate() + '/' + (d.getMonth() + 1))); });
    const week = daily.slice(-7).reduce((a, b) => a + b, 0), prevWeek = daily.slice(-14, -7).reduce((a, b) => a + b, 0);
    const change = prevWeek ? Math.round((week - prevWeek) / prevWeek * 100) : null;
    return el('div', { class: 'hd-card hd-sales' },
      el('div', { class: 'hd-sales-head' },
        el('div', {}, el('h4', { text: t('מכירות שנסגרו · 30 יום', 'Closed sales · 30 days') }),
          el('strong', { class: 'hd-big', text: '₪' + total.toLocaleString('he-IL') }),
          change !== null ? el('span', { class: 'hd-chg ' + (change >= 0 ? 'up' : 'down'), text: (change >= 0 ? '▲ ' : '▼ ') + Math.abs(change) + '% ' + t('מהשבוע שעבר', 'vs last week') }) : null),
        el('span', { class: 'hd-live' }, el('i'), 'LIVE')),
      svg,
      el('p', { class: 'hd-legend' }, el('span', { class: 'lg-line' }), t('מכירות מצטברות (₪)', 'Cumulative sales (₪)'), el('span', { class: 'lg-bar' }), t('לידים ביום', 'Leads per day')),
      el('p', { class: 'hd-src', text: total ? t('✓ נתונים אמיתיים: לידים שסימנת "נסגר" עם שווי.', '✓ Real data: leads you marked "Won" with a value.') : t('עדיין אין מכירות. סמן ליד כ"נסגר" והוסף שווי — הגרף יתעדכן מיד.', 'No sales yet. Mark a lead "Won" with a value and the chart updates right away.') }));
  }

  function sitesCard() {
    if (!state.sites.length) return el('div', { class: 'hd-card hd-sites' }, el('h4', { text: t('האתרים שלי', 'My websites') }),
      el('p', { class: 'muted', text: t('עוד אין אתר באוויר. בנה אתר תוך דקות — עם וואטסאפ, אינסטגרם וטופס לידים.', 'No live website yet. Build one in minutes — with WhatsApp, Instagram and a lead form.') }),
      el('button', { class: 'primary', type: 'button', onclick: () => go('builder'), text: t('בנה אתר', 'Build a website') }));
    return el('div', { class: 'hd-card hd-sites' }, el('h4', { text: t('האתרים שלי', 'My websites') }),
      el('ul', {}, state.sites.slice(0, 4).map(s => el('li', {}, el('a', { href: location.origin + '/s/' + s.slug, target: '_blank', rel: 'noopener', dir: 'ltr', text: '/s/' + s.slug }), el('small', { text: s.title || '' }),
        el('button', { type: 'button', class: 'secondary', text: t('העתק', 'Copy'), onclick: async e => { try { await navigator.clipboard.writeText(location.origin + '/s/' + s.slug); e.target.textContent = '✓'; } catch (_) {} } })))));
  }

  // ---- "What's missing" scanner: inspects the owner's real profile, site and store data and lists
  // concrete gaps with a one-tap fix. Deterministic — never invents a gap or a number. ----
  function findGaps() {
    const p = state.profile || {}, gaps = [];
    const has = v => Array.isArray(v) ? v.length > 0 : !!String(v || '').trim();
    if (!has(p.logo_url)) gaps.push({ t: t('אין לוגו לעסק', 'No business logo'), fix: 'account', cta: t('הוסף', 'Add') });
    if (!has(p.description)) gaps.push({ t: t('אין תיאור לעסק', 'No business description'), fix: 'account', cta: t('הוסף', 'Add') });
    if (!has(p.public_phone) && !has(p.whatsapp_phone)) gaps.push({ t: t('אין טלפון / וואטסאפ', 'No phone / WhatsApp'), fix: 'account', cta: t('הוסף', 'Add') });
    if (!has(p.image_urls)) gaps.push({ t: t('אין תמונות לעסק — אפשר ליצור עם AI', 'No business images — create with AI'), fix: 'account', cta: t('הוסף', 'Add') });
    if (!has(p.instagram_url)) gaps.push({ t: t('אינסטגרם לא מחובר', 'Instagram not connected'), fix: 'account', cta: t('חבר', 'Connect') });
    if (!state.sites.length) gaps.push({ t: t('עדיין אין אתר באוויר', 'No live website yet'), fix: 'builder', cta: t('בנה', 'Build') });
    else if (!(p.legal_details && Object.keys(p.legal_details).length)) gaps.push({ t: t('מדיניות האתר לא הושלמה', 'Site policy not completed'), fix: 'builder', cta: t('השלם', 'Finish') });
    if (!state.store) gaps.push({ t: t('עדיין אין חנות', 'No store yet'), fix: 'store', cta: t('בנה', 'Build') });
    else {
      if (state.store.status !== 'published') gaps.push({ t: t('החנות בטיוטה ולא מפורסמת', 'Store is a draft, not published'), fix: 'store', cta: t('פרסם', 'Publish') });
      if (!state.products.length) gaps.push({ t: t('אין מוצרים בחנות', 'No products in the store'), fix: 'store', cta: t('הוסף', 'Add') });
      else { const noImg = state.products.filter(pr => !has(pr.image_url) && !has(pr.images)).length; if (noImg) gaps.push({ t: noImg + ' ' + t('מוצרים בלי תמונה — אפשר ליצור עם AI', 'products without an image — create with AI'), fix: 'store', cta: t('תקן', 'Fix') }); }
    }
    return gaps;
  }
  function gapsCard() {
    const gaps = findGaps();
    const head = el('div', { class: 'hd-track-head' }, el('h4', { text: t('✅ מה כדאי להשלים', '✅ What to complete') }), el('span', { class: 'hd-gaps-count' + (gaps.length ? '' : ' ok'), text: gaps.length ? String(gaps.length) : '✓' }));
    if (!gaps.length) return el('div', { class: 'hd-card hd-gaps' }, head, el('p', { class: 'muted', text: t('מעולה — לא מצאתי דברים חסרים באתר ובחנות. 🎉', 'Great — nothing missing in your site and store. 🎉') }));
    return el('div', { class: 'hd-card hd-gaps' }, head,
      el('p', { class: 'muted', text: t('סריקה אוטומטית של הפרופיל, האתר והחנות. "תקן" לוקח אותך בדיוק למקום.', 'Automatic scan of your profile, site and store. "Fix" takes you straight there.') }),
      el('ul', { class: 'hd-gaps-list' }, gaps.map(g => el('li', {},
        el('span', { class: 'hd-gap-t', text: g.t }),
        el('button', { type: 'button', class: 'secondary', onclick: () => go(g.fix), text: g.cta })))));
  }

  // ---- Tracking card: REAL measurement only (consented visitors). Sites from get_my_site_measurement,
  // store from get_my_store_stats. No invented numbers; empty state explains how counting works. ----
  function trackingCard() {
    const dur = sec => { const n = Math.max(0, num(sec)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
    const siteEntries = state.siteStats.reduce((s, r) => s + num(r.entries), 0);
    const withTime = state.siteStats.filter(r => num(r.avg_seconds) > 0);
    const siteAvg = withTime.length ? Math.round(withTime.reduce((s, r) => s + num(r.avg_seconds), 0) / withTime.length) : 0;
    const store = state.storeStats[0] || null;
    const ext = state.extStore ? state.extStore.stats : null;
    const hasAny = state.siteStats.length || store || ext;
    const storeDraft = state.store && state.store.status !== 'published';
    // An external store that is connected (verified) but has measurement turned off collects nothing —
    // the most common reason the owner sees only zeros after connecting it.
    const extOff = state.external.some(x => x.isStore && x.verified && !x.measuring);
    const extTotal = ext ? (num(ext.entries) + num(ext.orders) + num(ext.carts)) : 0;
    const allZero = hasAny && siteEntries === 0 && (!store || (num(store.views) + num(store.orders) + num(store.visitors)) === 0) && extTotal === 0;
    const kp = (label, value, sub) => el('div', { class: 'hd-track-kpi' }, el('span', { text: label }), el('strong', { text: value }), sub ? el('small', { text: sub }) : null);
    const kpis = [kp(t('כניסות לאתרים · 30 יום', 'Website visits · 30d'), String(siteEntries), siteAvg ? t('זמן ממוצע ', 'avg ') + dur(siteAvg) : t('מבקרים שאישרו מדידה', 'consented visitors'))];
    if (store) {
      kpis.push(kp(t('כניסות לחנות · 30 יום', 'Store visits · 30d'), String(num(store.views)), num(store.visitors) + ' ' + t('מבקרים', 'visitors')));
      kpis.push(kp(t('הזמנות · 30 יום', 'Orders · 30d'), String(num(store.orders)), t('בחנות עכשיו: ', 'in store now: ') + num(store.live_now)));
    }
    if (ext) {
      kpis.push(kp(t('כניסות לחנות החיצונית · 30 יום', 'External store visits · 30d'), String(num(ext.entries)), state.extStore.host + ' · ' + t('עכשיו: ', 'now: ') + num(ext.now)));
      kpis.push(kp(t('סלים בחנות החיצונית · 30 יום', 'External store carts · 30d'), String(num(ext.carts)), t('לחצו לוואטסאפ: ', 'WhatsApp clicks: ') + num(ext.orders)));
    }
    return el('div', { class: 'hd-card hd-track' },
      el('div', { class: 'hd-track-head' }, el('h4', { text: t('📊 מעקב אתר וחנות', '📊 Website & store tracking') }), el('span', { class: 'hd-live' }, el('i'), 'LIVE')),
      hasAny ? el('div', { class: 'hd-track-kpis' }, kpis)
        : el('p', { class: 'muted', text: t('עדיין אין נתוני מעקב. הנתונים נספרים ממבקרים שאישרו מדידה, אחרי שהאתר או החנות מתפרסמים.', 'No tracking data yet. Numbers are counted from visitors who allowed measurement, once your site or store is published.') }),
      (allZero || extOff) ? el('p', { class: 'hd-zero-hint', text: '💡 ' + (extOff
        ? t('החנות החיצונית מחוברת, אבל המדידה כבויה — לכן אין נתונים. פתחו "פירוט חנות" והפעילו מדידה.', 'Your external store is connected but measurement is off — that is why there is no data. Open "Store details" and turn measurement on.')
        : storeDraft
        ? t('המספרים עדיין 0 כי החנות בטיוטה. פרסמו אותה — ואז כל מבקר שמאשר מדידה נספר כאן.', 'Still 0 because the store is a draft. Publish it — then every visitor who allows measurement is counted here.')
        : t('המספרים עדיין 0. הם מתחילים לעלות כשמבקרים שמאשרים מדידה נכנסים לאתר או לחנות שפורסמו.', 'Still 0. Numbers start rising when visitors who allow measurement reach your published site or store.')) }) : null,
      el('div', { class: 'hd-track-links' },
        el('button', { type: 'button', class: 'secondary', onclick: () => go('builder'), text: t('פירוט אתרים', 'Website details') }),
        el('button', { type: 'button', class: 'secondary', onclick: () => go('store'), text: t('פירוט חנות', 'Store details') })),
      el('div', { class: 'hd-connect' },
        // What is already inside the app is tracked automatically — show it as connected so the home
        // screen reflects what the owner actually built, instead of only offering to "connect".
        (state.store || state.sites.length || state.external.length) ? el('div', { class: 'hd-synced' },
          (state.store || state.sites.length) ? el('span', { class: 'hd-synced-h', text: t('מחובר אוטומטית', 'Connected automatically') }) : null,
          state.sites.length ? el('div', { class: 'hd-synced-row' },
            el('span', { text: '🌐 ' + (state.sites.length === 1 ? t('האתר שלי (באפליקציה)', 'My website (in-app)') : state.sites.length + ' ' + t('אתרים (באפליקציה)', 'websites (in-app)')) }),
            el('b', { class: 'hd-ok', text: '✓' })) : null,
          state.store ? el('div', { class: 'hd-synced-row' },
            el('span', { text: '🛍️ ' + t('החנות שלי (באפליקציה)', 'My store (in-app)') + ' · ' + (state.store.status === 'published' ? t('מפורסמת', 'published') : t('טיוטה', 'draft')) }),
            el('b', { class: 'hd-ok', text: '✓' })) : null,
          state.external.length ? el('span', { class: 'hd-synced-h hd-ext-h', text: t('חיבורים חיצוניים', 'External connections') }) : null,
          state.external.map(x => el('div', { class: 'hd-synced-row' },
            el('span', { class: 'hd-ext-host', dir: 'ltr', text: '🔗 ' + x.host }),
            (x.isStore && x.verified && !x.measuring)
              ? el('button', { type: 'button', class: 'hd-ext-badge pending hd-ext-enable', onclick: () => openExternal('store', 'externalStorePanel'), text: t('הפעל מדידה', 'Turn on measurement') })
              : el('span', { class: 'hd-ext-badge ' + ((x.isStore ? x.measuring : x.verified) ? 'ok' : 'pending'),
                  text: (x.isStore ? t('חנות', 'store') : t('אתר', 'site')) + ' · ' + (x.isStore
                    ? (x.measuring ? t('מודד', 'measuring') : t('לא אומת', 'not verified'))
                    : (x.verified ? t('מחובר', 'connected') : t('לא אומת', 'not verified'))) })))) : null,
        el('span', { class: 'muted', text: t('בנית אתר או חנות במקום אחר (לא באפליקציה)? חברו אותם למעקב:', 'Built a site or store elsewhere (outside the app)? Connect it to tracking:') }),
        el('div', { class: 'hd-track-links' },
          el('button', { type: 'button', class: 'secondary', onclick: () => openExternal('builder', 'externalSitePanel'), text: t('+ חבר אתר חיצוני', '+ Connect external site') }),
          el('button', { type: 'button', class: 'secondary', onclick: () => openExternal('store', 'externalStorePanel'), text: t('+ חבר חנות חיצונית', '+ Connect external store') }))),
      el('p', { class: 'hd-src', text: t('נתונים אמיתיים, רק ממבקרים שאישרו מדידה. ללא עוגיות או פרטים אישיים.', 'Real data, only from visitors who allowed measurement. No cookies or personal details.') }));
  }

  // One-time "what's new" box so owners find the new features after an update.
  const NEW_KEY = 'nb-whatsnew-20261208';
  function whatsNew() {
    try { if (localStorage.getItem(NEW_KEY)) return null; } catch (_) { return null; }
    const box = el('div', { class: 'hd-new' },
      el('div', { class: 'hd-new-head' }, el('b', { text: t('✨ חדש באפליקציה', '✨ New in the app') }),
        el('button', { type: 'button', class: 'hd-new-x', 'aria-label': t('סגור', 'Close'), text: '✕', onclick: () => { try { localStorage.setItem(NEW_KEY, '1'); } catch (_) {} box.remove(); } })),
      el('ul', {},
        el('li', {}, el('button', { type: 'button', onclick: () => go('account'), text: t('🔔 התראה עם צליל כשנכנס ליד + מסך הגדרות', '🔔 Sound alert for new leads + settings screen') })),
        el('li', {}, el('button', { type: 'button', onclick: () => go('crm'), text: t('🔎 עמוד לידים: חיפוש, סינון, וואטסאפ בלחיצה, ייצוא לאקסל', '🔎 Leads: search, filters, one-tap WhatsApp, Excel export') })),
        el('li', {}, el('button', { type: 'button', onclick: () => go('builder'), text: t('🌐 באתרים: וואטסאפ, אינסטגרם, טופס לידים, המלצות, שעות וכתובת', '🌐 Websites: WhatsApp, Instagram, lead form, reviews, hours, address') })),
        el('li', {}, el('span', { text: t('📈 למטה: גרף מכירות חי וסיכום היום', '📈 Below: live sales chart and today summary') }))));
    return box;
  }

  // "Give once", no typing: if the profile has no business name yet, derive one from what is already
  // connected (the in-app store's name/category/description, else a published site's title, else the
  // external host) and offer to fill the whole profile in one tap. Reads only — never touches the store.
  function connectedBusinessCandidate() {
    const clean = s => { const v = String(s || '').trim(); return v && v !== 'החנות שלי' && v !== 'My store' && v !== 'My Store' && v.length >= 2 ? v : ''; };
    const name = clean(state.store?.name) || clean(state.sites[0]?.title) || (state.external[0]?.host ? state.external[0].host.replace(/\.[a-z.]+$/i, '').replace(/[-_]+/g, ' ').trim() : '');
    if (!name || name.length < 2) return null;
    const candidate = { business_name: name };
    const cat = String(state.store?.category || '').trim(); if (cat) candidate.industry = cat;
    const desc = String(state.store?.description || '').trim(); if (desc) candidate.description = desc.slice(0, 1800);
    const src = clean(state.store?.name) ? t('מהחנות המחוברת', 'from your connected store') : state.sites.length ? t('מהאתר שפורסם', 'from your published site') : t('מהחיבור החיצוני', 'from your external connection');
    return { candidate, name, src };
  }
  function profilePromptCard() {
    if (!state.signedIn || String(state.profile?.business_name || '').trim()) return null;
    const found = connectedBusinessCandidate();
    if (!found) return null;
    const fill = async btn => {
      btn.disabled = true; btn.textContent = t('שומר…', 'Saving…');
      const ok = typeof window.NovaBackfillProfile === 'function' ? await window.NovaBackfillProfile(found.candidate) : false;
      // On success the novabuild:business-profile listener reloads and re-renders, so the card disappears.
      if (!ok) { btn.disabled = false; btn.textContent = t('לא נשמר — נסו שוב', 'Not saved — try again'); }
    };
    return el('div', { class: 'hd-profilfill' },
      el('div', { class: 'hd-profilfill-txt' },
        el('b', { text: '📋 ' + t('זיהינו את העסק שלך', 'We found your business') }),
        el('p', {}, t('מצאנו עסק בשם ', 'Found a business named '), el('b', { class: 'hd-pf-name', dir: 'auto', text: found.name }), ' ' + found.src + '. ',
          t('למלא את פרטי העסק פעם אחת? ואז הם יופיעו לבד בכל מסך ולא תישאלו שוב.', 'Fill your business details once? Then they appear on every screen automatically and you are not asked again.'))),
      el('div', { class: 'hd-profilfill-act' },
        el('button', { type: 'button', class: 'primary', onclick: e => fill(e.currentTarget), text: t('כן, מלא את הפרופיל', 'Yes, fill my profile') }),
        el('button', { type: 'button', class: 'secondary', onclick: () => go('account'), text: t('אמלא בעצמי', 'I will fill it myself') })));
  }

  function render() {
    mount.replaceChildren(); mount.hidden = false; // always visible; signed out it shows an empty preview + sign-in button
    const now = Date.now(), L = state.leads;
    const week = L.filter(l => now - new Date(l.created_at).getTime() <= 7 * 86400000).length;
    const won = L.filter(l => l.stage === 'won').length;
    const spend = state.metrics.reduce((s, m) => s + num(m.spend), 0);
    const conv = L.length ? Math.round(won / L.length * 100) + '%' : '—';
    const kp = (label, value) => el('div', { class: 'hd-kpi' }, el('span', { text: label }), el('strong', { text: value }));
    const net = networkChart();
    const parts = [
      whatsNew(),
      !state.signedIn ? el('div', { class: 'hd-signin' }, el('div', {}, el('b', { text: t('התחבר כדי לראות את הנתונים שלך', 'Sign in to see your data') }), el('small', { text: t('הלידים, המכירות והאתרים שלך יופיעו כאן בזמן אמת.', 'Your leads, sales and websites show up here live.') })), el('button', { class: 'primary', type: 'button', onclick: () => go('account'), text: t('התחברות', 'Sign in') })) : null,
      todayCard(),
      state.signedIn ? profilePromptCard() : null,
      state.signedIn ? gapsCard() : null,
      state.signedIn ? trackingCard() : null,
      el('div', { class: 'hd-head' }, el('div', {}, el('h3', { text: t('המדדים של העסק שלך', 'Your business at a glance') }), el('p', { class: 'muted', text: t('נתונים אמיתיים מהלידים שהוספת. שום דבר לא מומצא.', 'Real numbers from the leads you saved. Nothing is made up.') })),
        el('button', { class: 'secondary', type: 'button', onclick: () => go('crm'), text: t('+ הוסף ליד', '+ Add lead') })),
      el('div', { class: 'hd-kpis' }, kp(t('סה״כ לידים', 'Total leads'), String(L.length)), kp(t('השבוע', 'This week'), String(week)), kp(t('אחוז סגירה', 'Close rate'), conv), kp(t('הוצאת פרסום (30 יום)', 'Ad spend (30d)'), spend ? '₪' + spend.toLocaleString('he-IL') : '—')),
      el('div', { class: 'hd-charts hd-charts-top' }, salesChart(), sitesCard()),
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
  window.addEventListener('novabuild:new-leads', load); // a new website lead just popped up
  setInterval(() => { if (state.signedIn && !document.hidden) load(); }, 180000); // refresh every 3 minutes (and right away when a lead arrives)
  // Refresh the whole dashboard (tracking + "connected automatically") when a project is saved,
  // published or its store status changes — the same signal the rest of the home screen uses.
  ['novabuild:subscription', 'novabuild:business-profile', 'novabuild:projects-changed'].forEach(e => window.addEventListener(e, load));
  window.addEventListener('novabuild:language', render);
  let last = null; setInterval(() => { const id = auth()?.getCurrentUser?.()?.id || null; if (id !== last) { last = id; load(); } }, 1500);
  document.querySelector('.nav-item[data-view="overview"]')?.addEventListener('click', () => { if (state.signedIn) load(); });
})();
